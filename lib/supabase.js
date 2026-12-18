import { createHash, createHmac, createPrivateKey, sign } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import { execute } from '../supabase/functions/streaklove-store/backend.js';
export { bucketName } from '../supabase/functions/streaklove-store/backend.js';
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

export function signedTransport(env, send = fetch) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SUPABASE_URL)) throw unavailable();
  const url = env.SUPABASE_URL + '/functions/v1/streaklove-store';
  const key = createPrivateKey({
    key: Buffer.from(env.STREAKLOVE_SIGNING_KEY, 'base64'), format: 'der', type: 'pkcs8',
  });
  return async (op, args = {}) => {
    const body = JSON.stringify({ op, args, time: Date.now() });
    const signature = sign(null, Buffer.from(body), key).toString('base64');
    const response = await send(url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
      headers: { 'content-type': 'application/json', 'x-streaklove-signature': signature },
      body,
    });
    if (!response.ok)
      throw Object.assign(unavailable(), { code: 'storage-' + response.status });
    return (await response.json()).data;
  };
}

export function supabaseStore(client) {
  if (!client && process.env.STREAKLOVE_SIGNING_KEY && !isSchool())
    return storageAdapter(signedTransport(process.env));
  const local = client || serverClient();
  return storageAdapter((op, args) => execute(local, op, args));
}

export function storageAdapter(invoke) {
  return {
    checkBucket: () => invoke('check'),
    async snapshot(token, presence = false) {
      const session_hash = token == null ? null : createHash('sha256').update(token).digest('hex');
      return invoke('read', { session_hash, presence_only: presence });
    },
    async read(token, presence = false) {
      const data = await this.snapshot(token, presence);
      if (!(data?.version > 0) || !data.db) throw unavailable();
      return data;
    },
    async commit(db, version, pairId = null) {
      if (!Number.isSafeInteger(version) || version < 0) throw unavailable();
      return (await invoke('commit', {
        expected_revision: version, snapshot: db, wake_topic: topicFor(db, pairId),
      })) === true;
    },
    exists: (path) => invoke('exists', { path }),
    save: (path, payload) => invoke('save', { path, payload }),
    load: (path) => invoke('load', { path }),
    async remove(paths) {
      if (paths.length) await invoke('remove', { paths });
    },
  };
}
