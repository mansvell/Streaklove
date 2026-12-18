// Fixed dispatch shared by the local server and the authenticated Edge Function.
export const bucketName = 'streaklove-sealed';
const pathOK = (p) => typeof p === 'string' && /^v1\/sealed\/[a-f0-9]{48}(?:-(?:[0-9]|1[0-2]))?\.bin$/.test(p);
const hashOK = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
function checked({ data, error }) {
  if (error) {
    const code = String(error.code || error.statusCode || 'unknown');
    throw Object.assign(new Error('Supabase (' + code + ')'), { code });
  }
  return data;
}

export async function execute(client, op, args) {
  const bucket = client.storage.from(bucketName);
  switch (op) {
    case 'check': {
      const info = checked(await client.storage.getBucket(bucketName));
      if (info?.public !== false || info.id !== bucketName)
        throw new Error('Stockage privé StreakLove requis.');
      return true;
    }
    case 'read': {
      const { session_hash, presence_only } = args;
      if ((session_hash === null || hashOK(session_hash)) && typeof presence_only === 'boolean')
        return checked(await client.rpc('sl_read', { session_hash, presence_only }));
      break;
    }
    case 'commit': {
      const { expected_revision, snapshot, wake_topic } = args;
      if (Number.isSafeInteger(expected_revision) && expected_revision >= 0 &&
          (wake_topic === null || (typeof wake_topic === 'string' && /^sl_[a-f0-9]{64}$/.test(wake_topic))))
        return checked(await client.rpc('sl_commit', { expected_revision, snapshot, wake_topic }));
      break;
    }
    case 'exists':
      if (pathOK(args.path)) return (await bucket.exists(args.path)).data;
      break;
    case 'save': {
      const { path, payload } = args;
      if (!pathOK(path) || typeof payload !== 'string' || payload.length > 3100000 ||
          !/^[a-zA-Z0-9+/]+=*$/.test(payload)) break;
      checked(await bucket.upload(path, new TextEncoder().encode(payload), {
        contentType: 'application/octet-stream', upsert: false, cacheControl: '0',
      }));
      return true;
    }
    case 'load':
      if (pathOK(args.path)) return checked(await bucket.download(args.path)).text();
      break;
    case 'remove':
      if (Array.isArray(args.paths) && args.paths.length <= 14 && args.paths.every(pathOK)) {
        if (args.paths.length) checked(await bucket.remove(args.paths));
        return true;
      }
  }
  throw new Error('Opération invalide.');
}

export function endpoint(client, publicKey) {
  const decoder = new TextDecoder();
  const key = crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: publicKey },
    'Ed25519', false, ['verify']);
  const reject = (status) => new Response(null, { status });
  return async (request) => {
    if (request.method !== 'POST') return reject(405);
    const signature = request.headers.get('x-streaklove-signature') || '';
    const size = Number(request.headers.get('content-length'));
    if (!/^[A-Za-z0-9+/]{86}==$/.test(signature)) return reject(401);
    if (!Number.isSafeInteger(size) || size < 0 || size > 12000000 || !request.body) return reject(413);
    try {
      let length = 0;
      const limited = request.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          length += chunk.byteLength;
          if (length > 12000000) throw new Error('size');
          controller.enqueue(chunk);
        },
      }));
      const bytes = await new Response(limited).arrayBuffer();
      const sig = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
      if (!await crypto.subtle.verify('Ed25519', await key, sig, bytes))
        return reject(401);
      const { time, op, args } = JSON.parse(decoder.decode(bytes));
      if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 60000) return reject(401);
      // The import of revision zero is reserved for the offline migration tool.
      if (op === 'commit' && !(args.expected_revision > 0)) return reject(403);
      const data = await execute(client, op, args);
      return Response.json({ data }, { headers: { 'cache-control': 'private, no-store' } });
    } catch {
      return reject(503);
    }
  };
}
