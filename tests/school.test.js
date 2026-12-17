import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { serverClient, schoolUrl } from '../lib/supabase.js';
import { localConfig, initialize } from '../scripts/school.mjs';

test('École · les identifiants locaux sont refusés sur Vercel et les cibles distantes en local', () => {
  const local = {
    API_URL: schoolUrl,
    DB_URL: 'postgresql://postgres:example@127.0.0.1:55422/postgres',
    SECRET_KEY: 'sb_secret_test',
  };
  assert.equal(localConfig(local).secret, local.SECRET_KEY);
  assert.throws(() => localConfig({ ...local, API_URL: 'https://test.supabase.co' }));
  for (const url of [
    local.DB_URL.replace('127.0.0.1', 'example.org'),
    local.DB_URL.replace('55422', '54322'),
    local.DB_URL + '?host=example.org',
  ])
    assert.throws(() => localConfig({ ...local, DB_URL: url }));
  const env = {
    STREAKLOVE_SCHOOL: 'local',
    SUPABASE_URL: schoolUrl,
    SUPABASE_SECRET_KEY: local.SECRET_KEY,
  };
  assert.doesNotThrow(() => serverClient(env));
  assert.throws(() => serverClient({ ...env, VERCEL: '1' }));
  assert.throws(() => serverClient({ ...env, SUPABASE_URL: 'https://test.supabase.co' }));
  assert.throws(() => serverClient({ ...env, STREAKLOVE_SCHOOL: undefined }));
});

test('École · seul un premier lancement sur une base vierge initialise les clés', async () => {
  const sql = new PGlite();
  try {
    await sql.exec(`create schema streaklove;
      create table streaklove.app (singleton boolean, revision bigint, body jsonb);
      insert into streaklove.app values (true,0,'{}');
      create table streaklove.accounts(id text);
      create table streaklove.couples(id text);
      insert into streaklove.accounts values ('existing');`);
    const first = JSON.stringify({ keys: { publicKey: 'test' } });
    assert.equal((await sql.query(initialize, [first])).affectedRows, 0);
    await sql.exec('delete from streaklove.accounts');
    assert.equal((await sql.query(initialize, [first])).affectedRows, 1);
    assert.equal((await sql.query(initialize, ['{}'])).affectedRows, 0);
    assert.deepEqual(
      (await sql.query('select body from streaklove.app')).rows[0].body,
      JSON.parse(first),
    );
  } finally {
    await sql.close();
  }
});
