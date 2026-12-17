import { createHash, createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const bucketName = 'streaklove-sealed';
export const unavailable = () =>
  Object.assign(
    new Error('Données temporairement indisponibles. Conservez les données de cette application.'),
    { status: 503, storageUnavailable: true },
  );

export const isSchool = (env = process.env) => !env.VERCEL && env.STREAKLOVE_SCHOOL === 'local';
export const schoolUrl = 'http://127.0.0.1:55421';

export function serverClient(env = process.env) {
  const url = env.SUPABASE_URL;
  const secret = env.SUPABASE_SECRET_KEY;
  const valid = isSchool(env)
    ? url === schoolUrl && (secret?.startsWith('sb_secret_') || secret?.startsWith('eyJ'))
    : /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && secret?.startsWith('sb_secret_');
  if (!valid) throw new Error('Vérifier SUPABASE_URL et SUPABASE_SECRET_KEY sur le serveur.');
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function check(result, operation) {
  if (result.error) {
    // Don't expose request headers, account fields or file paths in logs.
    const code = String(result.error.code || result.error.statusCode || 'unknown');
    throw Object.assign(new Error('Supabase ' + operation + ' (' + code + ')'), { code });
  }
  return result.data;
}

export function topicFor(db, pairId) {
  if (!pairId) return null;
  return (
    'sl_' +
    createHmac('sha256', db.keys.privateKey)
      .update('notify:' + pairId)
      .digest('hex')
  );
}

export function realtimeConfig(db, pairId, env = process.env) {
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  if (!pairId || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return null;
  return { url: env.SUPABASE_URL, key, topic: topicFor(db, pairId) };
}

export function supabaseStore(client = serverClient()) {
  const bucket = client.storage.from(bucketName);
  return {
    async checkBucket() {
      const info = check(await client.storage.getBucket(bucketName), 'bucket');
      if (info?.public !== false || info.id !== bucketName)
        throw new Error('Stockage privé StreakLove requis.');
    },
    async snapshot(token, presence = false) {
      const session_hash = token == null ? null : createHash('sha256').update(token).digest('hex');
      return check(await client.rpc('sl_read', { session_hash, presence_only: presence }), 'read');
    },
    async read(token, presence = false) {
      const data = await this.snapshot(token, presence);
      if (!(data?.version > 0) || !data.db) throw unavailable();
      return data;
    },
    async commit(db, version, pairId = null) {
      if (!Number.isSafeInteger(version) || version < 0) throw unavailable();
      return (
        check(
          await client.rpc('sl_commit', {
            expected_revision: version,
            snapshot: db,
            wake_topic: topicFor(db, pairId),
          }),
          'commit',
        ) === true
      );
    },
    async exists(path) {
      const result = await bucket.exists(path);
      // A missing object is reported as false. Other errors throw in storage-js.
      return result.data;
    },
    async save(path, payload) {
      check(
        await bucket.upload(path, Buffer.from(payload), {
          contentType: 'application/octet-stream',
          upsert: false,
          cacheControl: '0',
        }),
        'upload',
      );
    },
    async load(path) {
      const blob = check(await bucket.download(path), 'download');
      return blob.text();
    },
    async remove(paths) {
      if (paths.length) check(await bucket.remove(paths), 'delete');
    },
  };
}
