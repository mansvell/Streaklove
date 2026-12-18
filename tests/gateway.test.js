import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { signedTransport, storageAdapter } from '../lib/supabase.js';
import { endpoint } from '../supabase/functions/streaklove-store/backend.js';

const url = 'https://streaklove-test.supabase.co';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const env = {
  SUPABASE_URL: url,
  STREAKLOVE_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
};
const create = (client) => endpoint(client, publicKey.export({ format: 'jwk' }).x);
function storeFor(client) {
  const handle = create(client);
  return storageAdapter(signedTransport(env, (name, opts) => {
    assert.equal(name, url + '/functions/v1/streaklove-store');
    return handle(new Request(name, opts));
  }));
}

test('Stockage · refus des appels anonymes, altérés, expirés et de la révision zéro', async () => {
  const handle = create({});
  async function send(time, alteration = '', auth = true, op = 'read') {
    const message = JSON.stringify({ op, args: { expected_revision: 0 }, time });
    const signature = sign(null, Buffer.from(message), privateKey).toString('base64');
    const req = new Request(url, { method: 'POST', body: message + alteration,
      headers: auth ? { 'x-streaklove-signature': signature } : {} });
    return (await handle(req)).status;
  }
  assert.equal(await send(Date.now(), '', false), 401);
  assert.equal(await send(Date.now(), ' '), 401);
  assert.equal(await send(Date.now() - 61000), 401);
  assert.equal(await send(Date.now(), '', true, 'commit'), 403);
  assert.throws(() => signedTransport({ ...env, SUPABASE_URL: url + '.example.org' }));
});

test('Stockage · requêtes signées, vérification du bucket et contrôle de session', async () => {
  const calls = [];
  const db = storeFor({
    storage: { from: () => ({}), getBucket: async (id) => ({ data: { public: false, id } }) },
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: name === 'sl_read' ? { version: 1, db: { users: [], pairs: [] } } : true };
    },
  });
  assert.equal(await db.checkBucket(), true);
  const state = await db.read('test', true);
  assert.equal(await db.commit(state.db, state.version), true);
  assert.deepEqual(calls, [
    ['sl_read', { session_hash: createHash('sha256').update('test').digest('hex'), presence_only: true }],
    ['sl_commit', { expected_revision: 1, snapshot: state.db, wake_topic: null }],
  ]);
});

test('Stockage · médias chiffrés limités au dossier privé et aux noms générés', async () => {
  const files = new Map();
  const db = storeFor({ storage: { from: (id) => {
    assert.equal(id, 'streaklove-sealed');
    return {
      async upload(path, bytes, opts) {
        assert.equal(opts.upsert, false);
        files.set(path, new Blob([bytes]));
        return {};
      },
      async download(path) { return { data: files.get(path) }; },
      async remove(paths) { paths.forEach(p => files.delete(p)); return {}; },
    };
  } } });
  const path = 'v1/sealed/' + '1'.repeat(48) + '-12.bin';
  const content = 'x'.repeat(2700000);
  await db.save(path, content);
  assert.equal(await db.load(path), content);
  await assert.rejects(db.save('../other', content));
  await assert.rejects(db.remove(['v1/state.json', path]));
  assert.equal(files.size, 1);
  await db.remove([path]);
  assert.equal(files.size, 0);
});
