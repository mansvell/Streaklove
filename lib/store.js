import { head, get, put, del, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { createHash } from 'node:crypto';
import { sendNotification } from 'web-push';
import { QueueClient } from '@vercel/queue';
import { getCache } from '@vercel/functions';
import { isSchool, realtimeConfig, supabaseStore, unavailable } from './supabase.js';
import { action, expired, removeEntry, partNames } from './core.js';
const queue = new QueueClient({ region: 'fra1' });
const rules = { access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream' };
const origin = { access: 'private', useCache: false, headers: { 'accept-encoding': 'identity' } };
const dbPath = 'v1/state.json';
const file = (k) => 'v1/sealed/' + k + '.bin';
const cache = getCache();
let last, sql;
// Switch all reads, writes, queue consumers and attachments together. Never
// silently fail over to a stale copy after the first PostgreSQL write.
function database() {
  switch (process.env.STREAKLOVE_STORAGE || 'blob') {
    case 'blob':
      return null;
    case 'supabase':
      return (sql ??= supabaseStore());
    default:
      throw unavailable();
  }
}
async function removeFiles(paths) {
  const store = database();
  if (store) return store.remove(paths);
  if (paths.length) return del(paths);
}
async function saveFile(path, data, options = rules) {
  const store = database();
  return store ? store.save(path, data) : put(path, data, options);
}
async function loadFile(path) {
  const store = database();
  if (store) return store.load(path);
  const r = await get(path, origin);
  if (!r?.stream) throw Object.assign(new Error('Contenu indisponible.'), { status: 404 });
  return new Response(r.stream).text();
}
export async function read(quick = false, writing = false, token = null) {
  const store = database();
  if (store) return store.read(token, quick);
  if (quick && last && Date.now() - last.t < 3500) return last;
  // The write API expects the storage ETag, which may differ from the
  // HTTP ETag of a compressed JSON response. Take it BEFORE loading
  // mutable state so a concurrent commit invalidates our conditional PUT.
  const before = writing
    ? await head(dbPath).catch((e) => {
        if (!(e instanceof BlobNotFoundError)) throw e;
      })
    : null;
  const r = await get(dbPath, origin);
  if (!r) throw unavailable();
  if (r.statusCode !== 200 || !r.blob.etag) throw new Error('READ');
  last = {
    db: await new Response(r.stream).json(),
    version: before?.etag || r.blob.etag,
    t: Date.now(),
  };
  return last;
}
async function commit(db, version, pairId) {
  const store = database();
  if (store) {
    if (!version) throw unavailable();
    return store.commit(db, version, pairId);
  }
  if (!version) throw new Error('VERSION');
  try {
    await put(dbPath, JSON.stringify(db), { ...rules, allowOverwrite: true, ifMatch: version });
    last = null;
    return true;
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) return false;
    throw e;
  }
}
async function schedule(e) {
  if (isSchool()) throw new Error('Vercel Queues indisponible en local.');
  await queue.send('only-moments', e, {
    delaySeconds: Math.max(1, Math.min(432000, Math.ceil((e.at - Date.now()) / 1000))),
    retentionSeconds: 604800,
  });
}
async function push(db, e) {
  if (isSchool()) return;
  const u = db.users.find((v) => v.id === e.user);
  if (
    !u ||
    u.prefs[e.type] === false ||
    !db.pairs.some((p) => p.id === e.pair && p.members.includes(u.id))
  )
    return;
  const text = {
    calendar: 'Une surprise est disponible.',
    chat: 'Un message vous attend.',
    radio: 'Invitation au talkie-walkie.',
    invite: 'Une invitation à un moment à deux.',
    signal: 'Un mot doux vous attend.',
    wish: 'Du nouveau dans vos envies à deux.',
  };
  const result = await Promise.allSettled(
    u.subs
      .filter((s) => u.sessions.some((se) => s.sid === se.hash && se.end > Date.now()))
      .map((s) =>
        sendNotification(
          { endpoint: s.endpoint, keys: s.keys },
          JSON.stringify({ body: text[e.type], type: e.type, ref: e.ref }),
          {
            vapidDetails: {
              subject:
                'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'streaklove.vercel.app'),
              ...db.keys,
            },
            TTL: e.type === 'signal' ? 600 : 3600,
            timeout: 6000,
          },
        ),
      ),
  );
  if (result.some((r) => r.status === 'rejected' && ![404, 410].includes(r.reason.statusCode)))
    throw new Error('PUSH');
}
// The access revocation and cleanup job commit together. One job can be retried
// even if a function terminates before the last blob is removed.
async function purge(job) {
  for (let i = 0; i < 5; i++) {
    const { db, version } = await read(false, true);
    const entry = db.cleanup?.find((e) => e.job === job);
    if (!entry) return;
    if (i === 0) await removeFiles([entry.file, ...partNames(entry.stream)].map(file));
    db.cleanup = db.cleanup.filter((e) => e.job !== job);
    if (await commit(db, version)) return;
  }
  throw new Error('CONFLICT');
}
export const callback = queue.handleNodeCallback(async (e) => {
  if (e.op === 'purge') return purge(e.job);
  for (let retry = 0; retry < 5; retry++) {
    const { db, version } = await read(false, true);
    const p = db.pairs.find((p) => p.id === e.pair),
      g = p?.items.find((i) => i.id === e.gift && i.rev === e.rev);
    if (e.orphan) {
      if (Date.now() < e.at) {
        await schedule(e);
        return;
      }
      if (!p?.items.some((i) => i.stream?.key === e.orphan.key))
        await removeFiles(partNames(e.orphan).map(file));
      return;
    }
    if (!g) return;
    if (Date.now() < e.at) {
      await schedule(e);
      return;
    }
    if (e.erase) {
      if (!expired(g, Date.now())) return;
      await removeFiles([g.file, ...partNames(g.stream)].map(file));
      removeEntry(p, g, Date.now());
      if (!(await commit(db, version))) continue;
    } else if (
      !g.revoked &&
      !expired(g, Date.now()) &&
      !g.opened &&
      (!g.intimate || db.users.filter((u) => p.members.includes(u.id)).every((u) => u.adult))
    ) {
      await push(db, {
        type: 'calendar',
        user: p.members.find((m) => m !== g.by),
        pair: p.id,
        ref: g.id,
      });
    }
    return;
  }
  throw new Error('CONFLICT');
});
async function pulse({ mine, other, pair }, b) {
  const key = 'ou:' + pair + ':',
    now = Date.now();
  const msg = {
    at: now,
    space: ['touch', 'chat', 'radio', 'nous', 'calendar'].includes(b.space) ? b.space : 'home',
  };
  if (msg.space === 'touch') {
    if (
      Array.isArray(b.point) &&
      b.point.length === 2 &&
      b.point.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
    )
      msg.point = b.point;
    if (typeof b.rtc === 'string' && b.rtc.length < 12000) msg.rtc = b.rtc;
  }
  if (msg.space === 'radio' && typeof b.rtc === 'string' && b.rtc.length <= 24000) msg.rtc = b.rtc;
  if (msg.space === 'radio' && Array.isArray(b.frames)) {
    msg.after = Number.isSafeInteger(b.after) ? b.after : 0;
    msg.frames = b.frames
      .slice(-6)
      .filter(
        (f) =>
          Number.isSafeInteger(f?.n) &&
          f.n > 0 &&
          typeof f.payload === 'string' &&
          f.payload.length <= 22000 &&
          /^[a-zA-Z0-9+/]+=*$/.test(f.payload),
      )
      .map(({ n, payload }) => ({ n, payload }));
  }
  const [cached] = await Promise.all([
    cache.get(key + other),
    cache.set(key + mine, msg, { ttl: msg.frames ? 6 : 32 }),
  ]);
  const peer = cached?.frames
    ? {
        ...cached,
        frames:
          msg.frames && now - cached.at < 5000
            ? cached.frames.filter((f) => f.n > (Number(b.after) || 0))
            : [],
      }
    : cached;
  return { other: peer && now - peer.at < 25000 ? peer : null, now };
}
export async function run(b, token) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const snapshot = await read(
      b.op === 'pulse',
      !['pulse', 'state', 'videoPart', 'readPart'].includes(b.op),
      ['state', 'pulse', 'videoPart', 'readPart'].includes(b.op) ? token : null,
    );
    const db = b.op === 'pulse' ? snapshot.db : structuredClone(snapshot.db);
    const sessionHash =
      token && typeof b.pair === 'string' ? createHash('sha256').update(token).digest('hex') : null;
    const viewer = sessionHash && db.users.find((u) => u.sessions.some((s) => s.hash === sessionHash));
    const notifyPair =
      viewer && db.pairs.find((p) => p.id === b.pair && p.members.includes(viewer.id))?.id;
    const { out, write, effects } = await action(db, b, token);
    if (write && ['state', 'pulse', 'videoPart', 'readPart'].includes(b.op))
      throw new Error('Cannot commit a partial snapshot');
    if (out.pulse) return pulse(out.pulse, b);
    const part = effects.find((e) => e.op === 'storePart');
    if (part) {
      await saveFile(file(part.file), part.data);
      return out;
    }
    const upload = effects.find((e) => e.op === 'store');
    if (upload) {
      const g = db.pairs.find((p) => p.id === b.pair)?.items.find((i) => i.file === upload.file);
      // Fallback storage lifecycle for expiring media if a queued job is delayed.
      const ttl = g?.until ? Math.max(1, Math.ceil((g.until - Date.now()) / 86400000) + 1) : 0;
      await saveFile(
        file(upload.file),
        upload.data,
        ttl && ttl <= 365 ? { ...rules, ttlDays: ttl } : rules,
      );
    }
    if (write && !(await commit(db, snapshot.version, notifyPair))) {
      if (upload) await removeFiles([file(upload.file)]).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 80 + Math.random() * 160));
      continue;
    }
    if (out.fetchFile) {
      const data = await loadFile(file(out.fetchFile));
      const latest = await read(false, false, token),
        p = latest.db.pairs.find((p) => p.id === b.pair);
      if (
        !p?.items.some(
          (i) =>
            i.file === out.parent &&
            (i.by === out.reader || !i.revoked) &&
            !expired(i, Date.now()) &&
            (!i.intimate ||
              latest.db.users.filter((u) => p.members.includes(u.id)).every((u) => u.adult)),
        )
      )
        throw Object.assign(new Error('Accès retiré.'), { status: 403 });
      return { payload: data, playback: out.playback };
    }
    if (b.op === 'state') {
      out.pushKey = db.keys.publicKey;
      if (database()) out.live = realtimeConfig(db, out.pair?.id);
    }
    await Promise.all(
      effects.map(async (e) => {
        try {
          if (e.op === 'purge') await purge(e.job);
          if (e.op === 'push') await push(db, e);
          if (e.op === 'schedule') await schedule(e);
          if (e.op === 'remove') await removeFiles([e.file, ...partNames(e.stream)].map(file));
        } catch (err) {
          console.error('operation', e.op, err.name, err.statusCode);
          if (e.op === 'purge') {
            out.warning =
              'Accès retiré. Suppression du fichier en attente. Relancez-la dans l’administration.';
            await schedule({ ...e, at: Date.now() + 60000 }).catch(() => {});
            return;
          }
          out.warning =
            e.op === 'remove'
              ? 'Accès retiré, suppression du fichier chiffré à vérifier.'
              : 'Enregistré. Notification ou suppression programmée non confirmée.';
        }
      }),
    );
    return out;
  }
  throw Object.assign(new Error('Réessayez, une autre modification a eu lieu.'), { status: 409 });
}
