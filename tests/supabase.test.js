import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../scripts/migrate-supabase.mjs';
import { supabaseStore, serverClient, topicFor, realtimeConfig, bucketName } from '../lib/supabase.js';
import { action } from '../lib/core.js';

const sql = new PGlite();
const a = '1'.repeat(32),
  b = '2'.repeat(32),
  c = '3'.repeat(32);
const session = '9'.repeat(64),
  owner = createHash('sha256').update(session).digest('hex');
const photo = 'a'.repeat(48),
  video = 'b'.repeat(48);
const fixture = {
  users: [a, b, c].map((id, i) => ({
    id,
    handle: 'test' + i,
    name: 'Test ' + i,
    pub: 'pub',
    box: 'encrypted',
    pass: 'hash',
    salt: 'salt',
    prefs: {},
    subs: [],
    sessions: i ? [] : [{ hash: owner, end: Date.now() + 86400000 }],
  })),
  pairs: [
    {
      id: '4'.repeat(32),
      members: [a, b],
      events: [],
      zone: 'Europe/Berlin',
      messages: [{ by: a, id: '5'.repeat(32), payload: 'encrypted' }],
      items: [
        {
          id: '6'.repeat(32),
          file: photo,
          by: a,
          kind: 'calendar',
          at: Date.now() + 86400000,
          stream: { key: video, count: 2 },
        },
      ],
    },
  ],
  keys: { publicKey: 'testpublic', privateKey: 'testprivate' },
  staff: { owner: a, log: [] },
  cleanup: [],
};
const source = {
  version: async () => 'etag',
  load: async (path) =>
    path === 'v1/state.json'
      ? JSON.stringify(fixture)
      : Buffer.from('encrypted-test-file-' + path).toString('base64'),
};
const objects = new Map();
const target = supabaseStore({
  storage: {
    getBucket: async () => ({ data: { id: bucketName, public: false } }),
    from: () => ({
      download: async (key) => ({ data: new Blob([objects.get(key)]) }),
      upload: async (key, bytes, options) => {
        assert.equal(options.upsert, false);
        assert.equal(objects.has(key), false);
        objects.set(key, bytes);
        return { data: {} };
      },
      exists: async (key) => ({ data: objects.has(key) }),
    }),
  },
  rpc: async (name, args) => {
    const rows =
      name === 'sl_read'
        ? await sql.query('select public.sl_read($1,$2) as result', [
            args.session_hash,
            args.presence_only,
          ])
        : await sql.query('select public.sl_commit($1,$2,$3) as result', [
            args.expected_revision,
            JSON.stringify(args.snapshot),
            args.wake_topic,
          ]);
    return { data: rows.rows[0].result };
  },
});

before(async () => {
  await sql.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage;create table storage.buckets(id text primary key,name text,public boolean,
        file_size_limit bigint,allowed_mime_types text[]);
    create schema realtime; create table realtime.events(payload jsonb, event text, topic text, private boolean);
    create function realtime.send(jsonb,text,text,boolean) returns void language sql
        as 'insert into realtime.events values($1,$2,$3,$4)';`);
  await sql.exec(
    await readFile(
      new URL('../supabase/migrations/20261217222920_streaklove.sql', import.meta.url),
      'utf8',
    ),
  );
});
after(async () => sql.close());

test('Supabase · aucune table privée ou fonction de transfert accessible au navigateur', async () => {
  for (const role of ['anon', 'authenticated']) {
    await sql.exec('set role ' + role);
    try {
      await assert.rejects(sql.query('select * from streaklove.accounts'), /permission denied/);
      await assert.rejects(sql.query('select public.sl_read()'), /permission denied/);
      await assert.rejects(sql.query("select public.sl_commit(0,'{}')"), /permission denied/);
    } finally {
      await sql.exec('reset role');
    }
  }
  assert.equal((await sql.query('select public from storage.buckets')).rows[0].public, false);
  await sql.exec(
    'grant usage on schema realtime to service_role; grant select, insert on realtime.events to service_role; set role service_role',
  );
  await assert.rejects(target.read(), { status: 503 });
  assert.throws(() =>
    serverClient({
      SUPABASE_URL: 'https://test.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_publishable_wrong',
    }),
  );
  assert.equal(realtimeConfig(fixture, 'p', { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_wrong' }), null);
});

test('Migration · une suspension, un transfert incomplet et une source modifiée ne basculent jamais', async () => {
  const broken = {
    ...source,
    load: async (path) => {
      if (path.endsWith('-1.bin')) throw Error('missing');
      return source.load(path);
    },
  };
  await assert.rejects(
    migrate({
      source: {
        ...source,
        version: async () => {
          throw Error('suspended');
        },
      },
      target,
      apply: true,
    }),
    /suspended/,
  );
  await assert.rejects(migrate({ source: broken, target, apply: true }), /missing/);
  let t = 0;
  await assert.rejects(
    migrate({ source: { ...source, version: async () => String(++t) }, target, apply: true }),
    /modifiée/,
  );
  await assert.rejects(
    migrate({ source: { ...source, load: async () => '{}' }, target, apply: true }),
    /incomplète/,
  );
  assert.equal((await target.snapshot()).version, 0);
  assert.equal(objects.size, 0);
});

test('Migration · vérification des octets, reprise et import unique avec les identifiants d’origine', async () => {
  assert.equal((await migrate({ source })).verified, false);
  assert.equal(objects.size, 0);
  await assert.rejects(
    migrate({ source, target: { ...target, load: async () => 'corrompu' }, apply: true }),
    /vérification/,
  );
  assert.equal((await target.snapshot()).version, 0);
  assert.equal(objects.size, 1);
  assert.deepEqual(await migrate({ source, target, apply: true }), {
    users: 3,
    pairs: 1,
    files: 3,
    verified: true,
  });
  assert.deepEqual((await target.read()).db, fixture);
  assert.equal(objects.size, 3);
  await assert.rejects(migrate({ source, target, apply: true }), /déjà utilisée/);
});

test('Supabase · session conservée, accès limité au couple et présence sans historique', async () => {
  const { db } = await target.read(session);
  assert.deepEqual(
    db.users.map((u) => u.id),
    [a, b],
  );
  assert.equal((await action(db, { op: 'state' }, session)).out.peer.id, b);
  const pulse = (await target.read(session, true)).db;
  assert.equal(pulse.pairs[0].messages, undefined);
  assert.equal(pulse.keys, undefined);
  assert.equal(
    (await action(pulse, { op: 'pulse', pair: fixture.pairs[0].id }, session)).out.pulse.mine,
    a,
  );
  const stranger = (await target.read('invalid')).db;
  assert.deepEqual(stranger.users, []);
  assert.deepEqual(stranger.pairs, []);
  await assert.rejects(action(stranger, { op: 'state' }, 'invalid'), { status: 401 });
});

test('Supabase · deux modifications simultanées ne peuvent pas écraser la même révision', async () => {
  const { db, version } = await target.read();
  db.users[0].name = 'Nouveau';
  const topic = topicFor(db, db.pairs[0].id);
  assert.match(topic, /^sl_[a-f0-9]{64}$/);
  assert.equal(await target.commit(db, version, db.pairs[0].id), true);
  assert.equal(await target.commit(fixture, version), false);
  assert.equal((await target.read()).db.users[0].name, 'Nouveau');
  assert.deepEqual((await sql.query('select payload,event,topic from realtime.events')).rows, [
    { payload: {}, event: 'refresh', topic },
  ]);
  const invalid = structuredClone(db);
  invalid.users[1].handle = invalid.users[0].handle;
  await assert.rejects(target.commit(invalid, 2), /duplicate key/);
  assert.equal((await target.read()).version, 2);
});
