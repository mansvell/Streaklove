import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { credentials, encrypt, decrypt, shared } from '../src/crypto.js';
import { fresh, action, removeEntry, partNames } from '../lib/core.js';
import { sealPart, unsealPart } from '../src/video.js';
const t = Date.parse('2026-03-28T15:00:00Z');
const minute = 60000;
let db, a, b, c, pair, code, keyA, keyB, keyC, payload;
const tx = (db, token, op, body = {}, at = t) => action(db, { op, pair, ...body }, token, at);
const register = async (name) => {
  const { body, unlock } = await credentials(name, 'long-passphrase-for-tests-' + name, true);
  const { out } = await tx(db, null, 'register', { name, zone: 'Europe/Berlin', ...body });
  return { token: out.secret, pub: body.pub, key: await unlock(out.box) };
};
before(async () => {
  db = fresh();
  const [alice, bob, charlie] = await Promise.all(['alice', 'bob', 'charlie'].map(register));
  a = alice.token;
  b = bob.token;
  c = charlie.token;
  code = (await tx(db, a, 'code')).out.code;
  await tx(db, b, 'join', { code });
  pair = db.pairs[0].id;
  keyA = await shared(alice.key, bob.pub, pair);
  keyB = await shared(bob.key, alice.pub, pair);
  keyC = await shared(charlie.key, bob.pub, pair);
  payload = await encrypt(keyA, { photo: 'test', msg: 'secret' }, pair + '|calendar');
});
const cal = (d, body = {}, user = a) =>
  tx(d, user, 'save', { kind: 'calendar', payload, at: t + minute, ttl: 10, ...body });
test('Les deux clés du couple déchiffrent un contenu, une autre clé et un autre contexte échouent', async () => {
  assert.deepEqual(await decrypt(keyB, payload, pair + '|calendar'), { photo: 'test', msg: 'secret' });
  await assert.rejects(decrypt(keyC, payload, pair + '|calendar'));
  await assert.rejects(decrypt(keyB, payload, pair + '|gps'));
});
test('Code consommé, troisième personne, session manquante ou périmée', async () => {
  const d = structuredClone(db);
  await assert.rejects(tx(d, c, 'join', { code }), /utilisé/);
  await assert.rejects(tx(d, c, 'pulse'), { status: 409 });
  await assert.rejects(tx(d, null, 'state'), { status: 401 });
  await assert.rejects(tx(d, a, 'state', {}, t + 31 * 86400000), { status: 401 });
  assert.equal((await tx(d, c, 'state')).out.pair, null);
});
test('Le code de liaison expire après trente minutes', async () => {
  const d = structuredClone(db);
  await tx(d, a, 'leave');
  const fresh = (await tx(d, a, 'code')).out.code;
  await assert.rejects(tx(d, b, 'join', { code: fresh }, t + 30 * minute), /expiré/);
});
test('Le calendrier ne révèle ni le fichier ni le contenu avant la bonne heure', async () => {
  const d = structuredClone(db),
    {
      out: { id },
      effects,
    } = await cal(d);
  assert.equal(effects.filter((e) => e.op === 'schedule').length, 2);
  const s = (await tx(d, b, 'state')).out;
  assert(!JSON.stringify(s).includes(payload));
  assert(!('file' in s.pair.items[0]));
  await assert.rejects(tx(d, b, 'open', { id, preview: true, now: t + minute }, t + minute - 1), {
    status: 403,
  });
  assert.equal((await tx(d, b, 'open', { id }, t + minute)).out.fetchFile, effects[0].file);
  await assert.rejects(cal(d, { id }), /Modification/);
  await assert.rejects(tx(d, b, 'open', { id }, t + 11 * minute), { status: 410 });
  assert.equal((await tx(d, b, 'state', {}, t + 11 * minute)).out.pair.items.length, 0);
});
test('Calendrier verrouillé contre la suppression et le remplacement, date modifiable', async () => {
  const d = structuredClone(db),
    first = await cal(d, { ttl: 0 }),
    id = first.out.id;
  for (const u of [a, b]) {
    await assert.rejects(cal(d, { id }, u), { status: 403 });
    await assert.rejects(tx(d, u, 'delete', { id }), { status: 403 });
  }
  await assert.rejects(tx(d, b, 'reschedule', { id, at: t + 2 * minute }), { status: 403 });
  const change = await tx(d, a, 'reschedule', { id, at: t + 2 * minute, ttl: 1 });
  assert.notEqual(change.effects[0].rev, first.effects[1].rev);
  assert.equal(d.pairs[0].items[0].until, 0);
  await assert.rejects(tx(d, b, 'open', { id }, t + minute), { status: 403 });
  assert.equal((await tx(d, b, 'open', { id }, t + 2 * minute)).out.fetchFile, first.effects[0].file);
  await assert.rejects(tx(d, a, 'delete', { id }, t + 2 * minute), { status: 403 });
  await assert.rejects(tx(d, a, 'reschedule', { id, at: t + 5 * minute }, t + 2 * minute), {
    status: 403,
  });
});
test('Quota de cinq par partenaire et par jour dans le fuseau du couple', async () => {
  const d = structuredClone(db);
  for (let i = 0; i < 5; i++) {
    await cal(d);
    await cal(d, {}, b);
  }
  await assert.rejects(cal(d), /Cinq/);
  await assert.rejects(cal(d, {}, b), /Cinq/);
  await cal(d, { at: Date.parse('2026-03-28T23:00:00Z') });
});
test('Deux accords et deux codes distincts, verrouillage des essais, retrait du consentement', async () => {
  const d = structuredClone(db),
    enroll = (token, pin) => tx(d, token, 'consent', { enable: true, pin });
  await enroll(a, '100001');
  await assert.rejects(cal(d, { intimate: true, pin: '100001' }), /partenaires/);
  await enroll(b, '900009');
  const {
    out: { id },
  } = await cal(d, { intimate: true, pin: '100001', ttl: 60 });
  for (let i = 0; i < 5; i++)
    assert.equal((await tx(d, b, 'open', { id, pin: '100001' }, t + minute)).out.status, 403);
  await assert.rejects(tx(d, b, 'open', { id, pin: '900009' }, t + minute), { status: 429 });
  assert((await tx(d, b, 'open', { id, pin: '900009' }, t + 17 * minute)).out.fetchFile);
  await tx(d, a, 'consent', { enable: false }, t + 18 * minute);
  await assert.rejects(tx(d, b, 'open', { id, pin: '900009' }, t + 19 * minute), /partenaires/);
});
test('Les anciens souvenirs bloqués restent privés jusqu’à l’accord du créateur, sans GPS', async () => {
  const d = structuredClone(db),
    point = { lat: 50.58, lng: 8.68 };
  await assert.rejects(tx(d, a, 'save', { kind: 'gps', payload, point, radius: 100 }));
  const id = 'old';
  d.pairs[0].items.push({
    id,
    by: d.pairs[0].members[0],
    file: 'previous',
    kind: 'gps',
    point,
    radius: 100,
  });
  for (const position of [null, { lat: 51, lng: 8.68, accuracy: 10 }, { ...point, accuracy: 200 }])
    await assert.rejects(tx(d, b, 'open', { id, position }), { status: 403 });
  await assert.rejects(tx(d, b, 'open', { id, position: { ...point, accuracy: 10 } }), { status: 403 });
  assert.equal((await tx(d, b, 'state')).out.pair.items[0].point, undefined);
  await assert.rejects(tx(d, b, 'releaseMemory', { id }), { status: 403 });
  await tx(d, a, 'releaseMemory', { id });
  assert((await tx(d, b, 'open', { id })).out.fetchFile);
  assert(!JSON.stringify(d).includes('accuracy'));
});
test('Ancien décor désactivé et dissociation des deux comptes', async () => {
  const d = structuredClone(db),
    item = { shape: 2, room: 1, x: 50, y: 80 };
  await assert.rejects(tx(d, b, 'decorate', item));
  await assert.rejects(tx(d, b, 'signal', { payload: 'message en clair' }));
  await tx(d, a, 'invite');
  const {
    out: { id },
  } = await cal(d);
  await assert.rejects(tx(d, b, 'decorate', item));
  await assert.rejects(tx(d, a, 'save', { kind: 'memory', room: 0, payload }));
  assert(!('deco' in (await tx(d, b, 'state')).out.pair));
  assert((await tx(d, a, 'leave')).effects.some((e) => e.op === 'remove'));
  for (const u of [a, b]) assert.equal((await tx(d, u, 'state')).out.pair, null);
  await assert.rejects(tx(d, b, 'open', { id }, t + minute), { status: 409 });
  await tx(d, a, 'logout');
  await assert.rejects(tx(d, a, 'state'), { status: 401 });
});

test('La disparition automatique ne permet pas de dépasser le quota du jour', async () => {
  const d = structuredClone(db),
    first = await cal(d);
  for (let i = 1; i < 5; i++) await cal(d);
  removeEntry(
    d.pairs[0],
    d.pairs[0].items.find((g) => g.id === first.out.id),
    t + 11 * minute,
  );
  await assert.rejects(
    tx(d, a, 'save', { kind: 'calendar', at: t + 13 * minute, payload, ttl: 1 }, t + 12 * minute),
    /Cinq/,
  );
});
test('Suppression personnelle protégée par le mot de passe et la dissociation', async () => {
  const d = structuredClone(db),
    {
      body: { proof },
    } = await credentials('alice', 'long-passphrase-for-tests-alice', false);
  await assert.rejects(tx(d, a, 'eraseAccount', { proof }), /Dissociez/);
  await tx(d, a, 'leave');
  assert.equal((await tx(d, a, 'eraseAccount', { proof: '9'.repeat(64) })).out.status, 403);
  await tx(d, a, 'eraseAccount', { proof });
  assert.equal(d.users.length, 2);
  await assert.rejects(tx(d, a, 'state'), { status: 401 });
  assert.equal((await tx(d, b, 'state')).out.me.handle, 'bob');
});
test('Un média intime reste publié après le retrait du partage individuel', async () => {
  const d = structuredClone(db);
  await tx(d, a, 'consent', { enable: true, pin: '100001' });
  await tx(d, b, 'consent', { enable: true, pin: '900009' });
  const {
    out: { id },
  } = await cal(d, { ttl: 0, intimate: true, pin: '100001' });
  await assert.rejects(tx(d, b, 'withdraw', { id }), { status: 403 });
  await tx(d, a, 'withdraw', { id });
  await assert.rejects(tx(d, b, 'open', { id, pin: '900009' }, t + minute), { status: 403 });
  assert.equal(d.pairs[0].items.length, 1);
  assert((await tx(d, a, 'open', { id, pin: '100001' }, t + minute)).out.fetchFile);
});
test('Vidéo en plusieurs parties, contrôle du transfert, de la date, de la session et des octets', async () => {
  const d = structuredClone(db),
    at = t + minute;
  await assert.rejects(tx(d, a, 'beginVideo', { at, size: 25000001 }), /25 Mo/);
  const {
    out: { upload, count, chunk },
  } = await tx(d, a, 'beginVideo', { at, size: 2000003 });
  assert.equal(count, 2);
  const receipts = [],
    sealed = [];
  for (let index = 0; index < count; index++) {
    const data = new Uint8Array(index === 0 ? chunk : 3).fill(42 + index);
    const bytes = await sealPart(keyA, data, pair, upload, index);
    await assert.rejects(tx(d, b, 'videoPart', { upload, index, payload: bytes }));
    const r = await tx(d, a, 'videoPart', { upload, index, payload: bytes });
    receipts.push(r.out.receipt);
    sealed.push(r.effects[0].data);
  }
  await assert.rejects(cal(d, { upload, receipts: receipts.slice(0, 1) }), /entièrement/);
  const {
    out: { id },
  } = await cal(d, { upload, receipts, ttl: 0 });
  assert.equal((await tx(d, b, 'state')).out.pair.items[0].stream, undefined);
  await assert.rejects(tx(d, b, 'readPart', { id, index: 0 }, at - 1), { status: 403 });
  const {
    out: { playback },
  } = await tx(d, b, 'open', { id }, at);
  await assert.rejects(tx(d, a, 'readPart', { id, index: 0, ...playback }, at), { status: 403 });
  await assert.rejects(tx(d, b, 'readPart', { id, index: 0, ...playback }, at + 6 * minute), {
    status: 403,
  });
  for (const index of [0, 1]) {
    const r = await tx(d, b, 'readPart', { id, index, ...playback }, at + 1);
    assert.equal(r.out.fetchFile, partNames(d.pairs[0].items[0].stream)[index]);
    const data = await unsealPart(keyB, sealed[index], pair, upload, index);
    assert(new Uint8Array(data).every((v) => v === 42 + index));
    await assert.rejects(unsealPart(keyB, sealed[index], pair, upload, 1 - index));
  }
  await assert.rejects(tx(d, a, 'delete', { id }, at + 1), { status: 403 });
  assert.equal((await tx(d, a, 'leave')).effects[0].stream.count, 2);
});

test('Pièces après ouverture, attribuées une fois au créateur, y compris si le média expire', async () => {
  const d = structuredClone(db),
    item = (await cal(d)).out.id,
    at = t + minute;
  const award = (user, amount, id = item, time = at) => tx(d, user, 'award', { amount, id }, time);
  await assert.rejects(award(b, 8), { status: 403 });
  await tx(d, a, 'open', { id: item });
  await assert.rejects(award(b, 3), { status: 403 });
  await tx(d, b, 'open', { id: item }, at);
  await assert.rejects(award(a, 8), { status: 403 });
  await assert.rejects(award(c, 8), { status: 409 });
  for (const n of [11, 3.5, -1, '5', null]) await assert.rejects(award(b, n), { status: 400 });
  await award(b, 10);
  await assert.rejects(award(b, 4), { status: 409 });
  const second = (await cal(d, {}, b)).out.id;
  await tx(d, a, 'open', { id: second }, at);
  await award(a, 0, second);
  await assert.rejects(award(a, 1, second), { status: 409 });
  const third = (await cal(d, {}, b)).out.id;
  await tx(d, a, 'open', { id: third }, at);
  await award(a, 7, third);
  const stale = (await cal(d)).out.id;
  await tx(d, b, 'open', { id: stale }, at);
  await assert.rejects(award(b, 5, stale, t + 12 * minute), { status: 403 });
  for (const u of [a, b]) {
    const { pair: p } = (await tx(d, u, 'state', {}, t + 12 * minute)).out;
    assert.equal(p.items.length, 0);
    assert.deepEqual(
      p.members.map((x) => p.coins[x]),
      [10, 7],
    );
  }
});
test('Carte et collecte de position désactivées, y compris pour les comptes existants', async () => {
  const d = structuredClone(db);
  d.pairs[0].visits = [{ point: payload }];
  for (const op of ['beginShare', 'location', 'visit', 'nameVisit'])
    await assert.rejects(tx(d, a, op, { payload }));
  const state = (await tx(d, a, 'state')).out;
  assert(!('visits' in state.pair));
  assert(!('gps' in state.me.prefs));
});
test('Envie et réponse chiffrées, seul le partenaire peut voter ou modifier son choix', async () => {
  const d = structuredClone(db),
    [one, two] = d.pairs[0].members;
  const note = await encrypt(keyA, 'On regarde un film ?', pair + '|wish');
  await assert.rejects(tx(d, c, 'wish', { payload: note }), { status: 409 });
  await assert.rejects(tx(d, a, 'wish', { payload: 'Un film ?' }));
  const first = await tx(d, a, 'wish', { payload: note }),
    id = first.out.id;
  assert.deepEqual(first.effects, [{ op: 'push', type: 'wish', pair, user: two, ref: id }]);
  await assert.rejects(tx(d, a, 'wish', { payload: note }), { status: 429 });
  const read = async () => (await tx(d, b, 'state')).out.pair.wishes[0];
  assert.equal(await decrypt(keyB, (await read()).payload, pair + '|wish'), 'On regarde un film ?');
  const response = await encrypt(keyB, { vote: 'yes', text: 'Ce soir' }, pair + '|reply|' + id);
  for (const u of [a, c]) await assert.rejects(tx(d, u, 'reply', { id, payload: response }));
  const result = await tx(d, b, 'reply', { id, payload: response });
  assert.deepEqual(result.effects, [{ op: 'push', user: one, pair, type: 'wish', ref: id }]);
  const reply = (await read()).reply;
  assert.equal((await decrypt(keyA, reply.payload, pair + '|reply|' + id)).vote, 'yes');
  await assert.rejects(decrypt(keyA, reply.payload, pair + '|reply|wrong'));
  const changed = await encrypt(keyB, { vote: 'no', text: 'Pas ce soir' }, pair + '|reply|' + id);
  await assert.rejects(tx(d, b, 'reply', { id, payload: changed }, t + 4000), { status: 409 });
  await tx(d, b, 'reply', { id, payload: changed, rev: reply.rev }, t + 4000);
  assert.equal((await decrypt(keyA, (await read()).reply.payload, pair + '|reply|' + id)).vote, 'no');
  assert(!JSON.stringify(d).includes('Ce soir'));
  assert(!JSON.stringify(d).includes('On regarde'));
});
test('Mots doux et raccourcis personnels, préférences des anciens comptes', async () => {
  const d = structuredClone(db);
  for (const u of d.users) u.prefs = { invite: true, gps: true, calendar: true };
  const msg = await encrypt(keyB, { text: 'Mon cœur' }, pair + '|signal');
  const r = await tx(d, b, 'signal', { payload: msg, favorite: true });
  assert.equal(r.effects[0].type, 'signal');
  const x = (await tx(d, a, 'state')).out,
    y = (await tx(d, b, 'state')).out;
  assert.equal(x.me.prefs.wish, true);
  assert.equal(x.me.prefs.signal, true);
  await tx(d, a, 'prefs', { prefs: { signal: false, wish: false } });
  assert.equal((await tx(d, a, 'state')).out.me.prefs.wish, false);
  assert.equal(x.pair.favorites.length, 0);
  assert.equal(y.pair.favorites.length, 1);
  assert.equal((await decrypt(keyA, x.pair.events[0].payload, pair + '|signal')).text, 'Mon cœur');
  await assert.rejects(tx(d, a, 'unpin', { id: r.out.id }));
  await tx(d, b, 'unpin', { id: r.out.id });
  assert.equal((await tx(d, b, 'state')).out.pair.favorites.length, 0);
  assert(!JSON.stringify(d).includes('Mon cœur'));
});
import middleware from '../middleware.js';
test('Deux adresses précédentes retirées, nouveau domaine actif', () => {
  for (const host of ['only-us-mn.vercel.app', 'only-uss.vercel.app']) {
    for (const path of ['/', '/api/us', '/sw.js'])
      assert.equal(middleware(new Request('https://' + host + path)).status, 410);
  }
  assert.equal(
    middleware(new Request('https://streaklove.vercel.app/')).headers.get('x-middleware-next'),
    '1',
  );
});
import { createHash, randomBytes } from 'node:crypto';
const first = randomBytes(20).toString('hex');
const ownerDigest = createHash('sha256').update(first).digest('hex');
let ownerProof;
before(async () => {
  process.env.STREAKLOVE_ACTIVATION_SHA256 = ownerDigest;
  ownerProof = (await credentials('charlie', 'long-passphrase-for-tests-charlie', false)).body.proof;
});
async function admin(d) {
  return (await tx(d, c, 'adminStart', { proof: ownerProof, code: first })).out.grant;
}
test('Un nom modifié change pour le couple sans modifier la clé ni le compte du partenaire', async () => {
  const d = structuredClone(db),
    before = (await tx(d, a, 'state')).out;
  await tx(d, a, 'rename', { name: '  Étoile  ', id: before.peer.id, handle: 'bob' });
  const after = (await tx(d, b, 'state')).out;
  assert.equal(after.peer.name, 'Étoile');
  assert.equal(after.me.name, 'bob');
  assert.equal(after.peer.pub, before.me.pub);
  assert.equal((await tx(d, a, 'state')).out.me.handle, 'alice');
  for (const name of ['  ', '\u200b', 'a'.repeat(25), 'A\u202eB', null])
    await assert.rejects(tx(d, a, 'rename', { name }), { status: 400 });
});
test('Activation unique avec code et mot de passe, accès limité au compte, à la session et à quinze minutes', async () => {
  const d = structuredClone(db);
  await assert.rejects(tx(d, null, 'adminList'), { status: 401 });
  await assert.rejects(tx(d, a, 'adminList'), { status: 403 });
  assert.equal(
    (await tx(d, c, 'adminStart', { proof: ownerProof, code: 'incorrect' })).out.status,
    403,
  );
  assert.equal((await tx(d, c, 'adminStart', { proof: '0'.repeat(64), code: first })).out.status, 403);
  assert.equal(d.staff, undefined);
  const grant = await admin(d);
  assert.ok(grant);
  assert.equal((await tx(d, c, 'state')).out.me.isAdmin, true);
  assert.equal((await tx(d, a, 'state')).out.me.canActivate, false);
  await assert.rejects(tx(d, a, 'adminStart', { code: first, proof: ownerProof }), { status: 403 });
  await assert.rejects(tx(d, a, 'adminList', { grant }), { status: 403 });
  await assert.rejects(tx(d, c, 'adminList', { grant }, t + 15 * minute), { status: 403 });
  const token = (await tx(d, null, 'login', { handle: 'charlie', proof: ownerProof })).out.secret;
  await assert.rejects(tx(d, token, 'adminList', { grant }), { status: 403 });
  await tx(d, c, 'adminLock', { grant });
  await assert.rejects(tx(d, c, 'adminList', { grant }), { status: 403 });
  assert.ok((await tx(d, token, 'adminStart', { proof: ownerProof })).out.grant);
  assert.ok(!JSON.stringify(d).includes(grant));
});
test('Sans configuration, aucun privilège. Effacer le compte ne réactive pas le code', async () => {
  const d = structuredClone(db);
  try {
    delete process.env.STREAKLOVE_ACTIVATION_SHA256;
    assert.equal((await tx(d, c, 'state')).out.me.canActivate, false);
    await assert.rejects(admin(d), { status: 403 });
  } finally {
    process.env.STREAKLOVE_ACTIVATION_SHA256 = ownerDigest;
  }
  await admin(d);
  await tx(d, c, 'eraseAccount', { proof: ownerProof });
  assert.equal((await tx(d, a, 'state')).out.me.canActivate, false);
  await assert.rejects(tx(d, a, 'adminStart', { code: first, proof: ownerProof }), { status: 403 });
});
test('La liste de modération ne livre aucune clé, fichier ou donnée chiffrée et gère les signalements', async () => {
  const d = structuredClone(db),
    grant = await admin(d);
  const {
    out: { id },
  } = await tx(d, a, 'signal', { payload, favorite: true });
  await tx(d, b, 'wish', { payload });
  await cal(d);
  const report = { kind: 'signal', id, reason: 'spam' };
  await assert.rejects(tx(d, a, 'report', report), { status: 404 });
  await assert.rejects(tx(d, c, 'report', report), { status: 409 });
  await tx(d, b, 'report', report);
  const list = (await tx(d, c, 'adminList', { grant })).out;
  assert.deepEqual(list.stats, { users: 3, pairs: 1, messages: 2, files: 1, reports: 1 });
  for (const value of [
    payload,
    first,
    grant,
    d.users[0].pass,
    d.users[0].box,
    d.users[0].pub,
    d.pairs[0].items[0].file,
  ])
    assert(!JSON.stringify(list).includes(value));
  assert(!JSON.stringify((await tx(d, a, 'state')).out).includes('spam'));
  assert.equal(
    (await tx(d, c, 'adminList', { grant, query: '@bob', filter: 'messages' })).out.count,
    1,
  );
  assert.equal((await tx(d, c, 'adminList', { grant, date: t + 1, end: t + 86400000 })).out.count, 0);
  const flags = (await tx(d, c, 'adminList', { grant, filter: 'reports' })).out;
  assert.equal(flags.count, 1);
  const item = flags.items[0];
  await tx(d, c, 'adminDismiss', { ...item, reportAt: item.report.at, grant });
  assert.equal((await tx(d, c, 'adminList', { grant, filter: 'reports' })).out.count, 0);
  await assert.rejects(tx(d, a, 'adminRemove', { ...item, grant }), { status: 403 });
  await tx(d, c, 'adminRemove', { ...item, grant });
  const p = (await tx(d, a, 'state')).out.pair;
  assert.equal(p.favorites.length, 0);
  assert.equal(
    p.events.some((e) => e.id === id),
    false,
  );
  assert.equal(p.wishes.length, 1);
  assert.equal(p.items.length, 1);
});
test('Une réponse modifiée est protégée contre une suppression périmée et se retire indépendamment', async () => {
  const d = structuredClone(db),
    grant = await admin(d);
  const {
    out: { id },
  } = await tx(d, a, 'wish', { payload });
  await tx(d, b, 'reply', { id, payload });
  const list = async () => (await tx(d, c, 'adminList', { grant })).out.items;
  const rows = await list();
  const old = rows.find((r) => r.kind === 'reply');
  await tx(d, a, 'report', { kind: 'reply', id, reason: 'abuse', rev: old.rev });
  await tx(d, b, 'reply', { id, payload, rev: old.rev }, t + 2000);
  for (const r of rows) await assert.rejects(tx(d, c, 'adminRemove', { ...r, grant }), { status: 409 });
  const reply = (await list()).find((r) => r.kind === 'reply');
  assert(!reply.report);
  await tx(d, c, 'adminRemove', { ...reply, grant });
  assert.equal((await list()).length, 1);
  assert.equal(d.pairs[0].wishes[0].reply, undefined);
  await tx(d, b, 'reply', { id, payload }, t + 4000);
  await tx(d, c, 'adminRemove', { ...(await list()).find((r) => r.kind === 'wish'), grant });
  assert.equal((await list()).length, 0);
  assert.equal(d.pairs[0].events.length, 0);
});
test('Un retrait de vidéo bloque la lecture et ne planifie que les fragments du fichier choisi', async () => {
  const d = structuredClone(db),
    grant = await admin(d);
  const {
    out: { id },
  } = await cal(d, { ttl: 0 });
  const g = d.pairs[0].items[0];
  g.video = true;
  g.stream = { key: 'mock', count: 3 };
  await cal(d, { ttl: 0 });
  const row = (await tx(d, c, 'adminList', { filter: 'video', grant })).out.items[0];
  await assert.rejects(tx(d, c, 'open', { id, grant }), { status: 409 });
  const { effects } = await tx(d, c, 'adminRemove', { ...row, grant, file: 'not-the-real-file' });
  assert.equal(d.pairs[0].items.length, 1);
  assert.equal(d.cleanup.length, 1);
  assert.equal(d.cleanup[0].file, g.file);
  assert.deepEqual(partNames(d.cleanup[0].stream), ['mock-0', 'mock-1', 'mock-2']);
  assert.deepEqual(effects, [{ op: 'purge', job: d.cleanup[0].job }]);
  assert.deepEqual((await tx(d, c, 'adminRetry', { grant })).effects, effects);
  await assert.rejects(tx(d, a, 'open', { id }), { status: 404 });
  await assert.rejects(tx(d, c, 'adminRemove', { ...row, grant }), { status: 404 });
});
test('Chat limité au couple, réponse par référence, masquage et suppression sans reçu', async () => {
  const d = structuredClone(db),
    pairState = async (u) => (await tx(d, u, 'state')).out.pair;
  const info = await pairState(a),
    id = '1'.repeat(32),
    second = '2'.repeat(32);
  const text = await encrypt(
    keyA,
    { text: 'Un secret pour deux' },
    pair + '|chat|' + id + '|' + info.members[0] + '|',
  );
  await assert.rejects(tx(d, c, 'chat', { id, payload: text }), { status: 409 });
  await assert.rejects(tx(d, a, 'chat', { id, payload: 'texte' }), { status: 400 });
  const one = await tx(d, a, 'chat', { id, payload: text });
  assert.equal(one.effects[0].type, 'chat');
  assert.equal((await tx(d, a, 'chat', { id, payload: text })).effects.length, 0);
  const state = await pairState(b);
  assert(!JSON.stringify(state).includes('Un secret pour deux'));
  assert.equal(
    (await decrypt(keyB, state.messages[0].payload, pair + '|chat|' + id + '|' + info.members[0] + '|'))
      .text,
    'Un secret pour deux',
  );
  assert(!('read' in state.messages[0]));
  assert(
    !(
      'messages' in
      (await tx(d, b, 'state', { chatRev: state.chatRev, knownPair: pair, viewer: info.members[1] }))
        .out.pair
    ),
  );
  await assert.rejects(tx(d, b, 'chat', { id: second, payload, replyTo: 'missing' }), { status: 409 });
  await tx(d, b, 'chat', { id: second, payload, replyTo: id });
  await assert.rejects(tx(d, b, 'removeChat', { id }), { status: 403 });
  await tx(d, b, 'removeChat', { id, mineOnly: true });
  assert.equal((await pairState(b)).messages.length, 1);
  assert.equal((await pairState(a)).messages.length, 2);
  await tx(d, a, 'removeChat', { id });
  assert.deepEqual(
    (await pairState(a)).messages.map((m) => m.id),
    [second],
  );
});
test('Chat local, seuls les 150 derniers contenus chiffrés restent sur le serveur', async () => {
  const d = structuredClone(db);
  for (let i = 0; i < 155; i++)
    await tx(d, a, 'chat', { id: i.toString(16).padStart(32, '0'), payload }, t + i * 500);
  const items = (await tx(d, b, 'state')).out.pair.messages;
  assert.equal(items.length, 155);
  assert.equal(items.filter((m) => m.payload).length, 150);
  assert(!items[0].payload);
  assert.equal(items.at(-1).payload, payload);
});
test('Signalement du chat et retrait administratif sans exposer de message', async () => {
  const d = structuredClone(db),
    id = 'c'.repeat(32),
    grant = await admin(d);
  await tx(d, a, 'chat', { id, payload });
  const flag = { kind: 'chat', id, reason: 'abuse' };
  await assert.rejects(tx(d, a, 'report', flag), { status: 404 });
  await tx(d, b, 'report', flag);
  const { items } = (await tx(d, c, 'adminList', { filter: 'reports', grant })).out;
  assert.equal(items[0].kind, 'chat');
  assert(!JSON.stringify(items).includes(payload));
  const before = d.pairs[0].chatRev;
  await tx(d, c, 'adminRemove', { ...items[0], grant });
  assert.notEqual(d.pairs[0].chatRev, before);
  assert.equal(d.pairs[0].messages.length, 0);
});
test('Dates et profils du couple protégés, conflits de modification refusés', async () => {
  const d = structuredClone(db);
  await assert.rejects(tx(d, c, 'story', { field: 'story', payload }), { status: 409 });
  await assert.rejects(tx(d, a, 'story', { field: '__proto__', payload }), { status: 400 });
  await tx(d, a, 'story', { field: 'dates', payload });
  const info = (await tx(d, b, 'state')).out.pair;
  await tx(d, b, 'story', { field: info.members[1], payload });
  await assert.rejects(tx(d, b, 'story', { field: 'dates', payload }), { status: 409 });
  await tx(d, b, 'story', { field: 'dates', payload, rev: info.story.dates.rev });
  assert.equal(Object.keys(d.pairs[0].story).length, 2);
  assert.equal((await tx(d, c, 'state')).out.pair, null);
});
test('Événements partagés, contrôle des versions, suppression et invitations radio', async () => {
  const d = structuredClone(db);
  await tx(d, a, 'plan', { payload });
  const plan = structuredClone((await tx(d, b, 'state')).out.pair.plans[0]);
  await assert.rejects(tx(d, c, 'removePlan', plan), { status: 409 });
  await tx(d, b, 'plan', plan);
  await assert.rejects(tx(d, a, 'removePlan', plan), { status: 409 });
  await tx(d, a, 'removePlan', (await tx(d, a, 'state')).out.pair.plans[0]);
  assert(!d.pairs[0].plans.length);
  const { effects } = await tx(d, a, 'radio');
  assert.equal(effects[0].type, 'radio');
  await assert.rejects(tx(d, a, 'radio'), { status: 429 });
  await assert.rejects(tx(d, c, 'pulse', { space: 'radio' }), { status: 409 });
});
