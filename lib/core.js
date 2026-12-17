import { socialState, socialAction } from './social.js';
import { dashboard, moderate, flagItem } from './moderation.js';
import {
  createHmac,
  ECDH,
  randomBytes,
  createHash,
  timingSafeEqual,
  scrypt as derive,
} from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(derive);
const id = (n = 16) => randomBytes(n).toString('hex');
const digest = (v) => createHash('sha256').update(v).digest('hex');
const seal = async (v, salt) => (await scrypt(v, salt, 32)).toString('hex');
const equal = (a, b) => a?.length === b?.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const minute = 60000,
  day = 1440 * minute;
export const fresh = () => ({ users: [], pairs: [] });
function check(ok, msg = 'Demande invalide.', status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
const str = (v, max = 150, min = 1) => typeof v === 'string' && v.length >= min && v.length <= max;
const cipher = (v, max = 3000) => str(v, max, 38) && /^[A-Za-z0-9+/]+=*$/.test(v);
const preferences = (u) => ({
  chat: u.prefs.chat ?? true,
  radio: u.prefs.radio ?? true,
  invite: u.prefs.invite ?? true,
  calendar: u.prefs.calendar ?? true,
  signal: u.prefs.signal ?? true,
  wish: u.prefs.wish ?? true,
});
function displayName(value) {
  check(str(value, 80), 'Saisissez un nom.');
  const name = value.normalize('NFC').trim();
  check(
    str(name, 24) &&
      !/[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(name) &&
      /[^\p{Cf}\s]/u.test(name),
    'Nom invalide. Choisissez entre 1 et 24 caractères visibles.',
  );
  return name;
}
export const expired = (g, t) => g.until && g.until <= t;
function localDay(pair, at) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: pair.zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}
export function removeEntry(pair, g, t) {
  pair.items = pair.items.filter((i) => i !== g);
  if (g.kind === 'calendar' && g.at <= t && localDay(pair, g.at) === localDay(pair, t)) {
    const day = localDay(pair, t);
    if (pair.used?.day !== day) pair.used = { day, counts: {} };
    pair.used.counts[g.by] = (pair.used.counts[g.by] || 0) + 1;
  }
}
// A signed receipt is returned only after the private upload succeeds.
const chunk = 2_000_000;
const maxVideo = 25_000_000;
export const partNames = (v) => (v ? Array.from({ length: v.count }, (_, i) => v.key + '-' + i) : []);
const signed = (secret, ...fields) =>
  createHmac('sha256', secret).update(JSON.stringify(fields)).digest('hex');
const validSignature = (sig, expected) =>
  typeof sig === 'string' && /^[a-f0-9]{64}$/.test(sig) && equal(sig, expected);

export async function action(db, b, token, t = Date.now()) {
  const { op } = b;
  const effects = [];
  const done = (out = {}, write = false) => ({ out, write, effects });
  const error = (message, status = 403) => done({ error: message, status }, true);
  if (op === 'register' || op === 'login') {
    check(str(b.handle, 26, 3) && /^[a-z0-9._-]{3,26}$/.test(b.handle), 'Identifiant invalide.');
    check(str(b.proof, 64, 64) && /^[a-f0-9]+$/.test(b.proof));
    let u = db.users.find((v) => v.handle === b.handle);
    if (op === 'register') {
      check(!u, 'Cet identifiant est déjà pris.', 409);
      check(str(b.name, 24) && str(b.pub, 160, 80) && cipher(b.box, 900) && str(b.salt, 50, 12));
      try {
        ECDH.convertKey(Buffer.from(b.pub, 'base64'), 'prime256v1');
      } catch {
        check(false, 'Clé invalide.');
      }
      check(db.users.length < 500, 'Capacité de cette instance personnelle atteinte.');
      let zone = 'Europe/Berlin';
      try {
        if (str(b.zone, 60)) {
          new Intl.DateTimeFormat('fr', { timeZone: b.zone });
          zone = b.zone;
        }
      } catch {}
      u = {
        id: id(),
        zone,
        handle: b.handle,
        name: displayName(b.name),
        created: t,
        salt: b.salt,
        pub: b.pub,
        box: b.box,
        pass: await seal(b.proof, b.salt),
        sessions: [],
        prefs: { invite: true, calendar: true, signal: true, wish: true },
        subs: [],
      };
      db.users.push(u);
    } else {
      check(u, 'Identifiant ou mot de passe incorrect.', 401);
      check(!u.freeze || u.freeze < t, 'Trop d’essais. Réessayez dans dix minutes.', 429);
      if (!equal(await seal(b.proof, u.salt), u.pass)) {
        u.tries = (u.tries || 0) + 1;
        if (u.tries >= 7) {
          u.freeze = t + 10 * minute;
          u.tries = 0;
        }
        return error('Identifiant ou mot de passe incorrect.', 401);
      }
      u.tries = 0;
    }
    const secret = id(32);
    u.sessions = [
      ...u.sessions.filter((s) => s.end > t).slice(-3),
      { hash: digest(secret), end: t + 30 * day },
    ];
    return done({ secret, box: u.box, userId: u.id }, true);
  }
  const hash = digest(token || '');
  const me = db.users.find((u) => u.sessions.some((s) => s.hash === hash && s.end > t));
  check(me, 'Reconnectez-vous pour continuer.', 401);
  const pair = db.pairs.find((p) => p.members.includes(me.id));
  const peer = pair && db.users.find((u) => u.id !== me.id && pair.members.includes(u.id));
  const notify = (type, ref) => effects.push({ op: 'push', pair: pair.id, user: peer.id, type, ref });
  function event(type, data) {
    const e = { id: id(), type, at: t, by: me.id, ...data };
    pair.events = [e, ...pair.events].slice(0, 40);
    return e;
  }
  function pinCheck(enroll) {
    check(
      me.pin && (enroll || (me.adult && peer?.adult)),
      'Les deux partenaires doivent activer le mode intime.',
    );
    check(
      !me.pinUntil || me.pinUntil <= t,
      'Code temporairement bloqué. Réessayez dans 15 minutes.',
      429,
    );
    check(str(b.pin, 6, 6) && /^\d{6}$/.test(b.pin), 'Entrez les six chiffres du code.');
  }
  async function verify(enroll = false) {
    pinCheck(enroll);
    if (equal(await seal(b.pin, me.ps), me.pin)) {
      me.bad = 0;
      return true;
    }
    me.bad = (me.bad || 0) + 1;
    if (me.bad >= 5) {
      me.bad = 0;
      me.pinUntil = t + 15 * minute;
    }
    return false;
  }
  const config = process.env.STREAKLOVE_ACTIVATION_SHA256;
  const configured = typeof config === 'string' && /^[a-f0-9]{64}$/.test(config);
  const epoch = configured ? digest(config) : null;
  const isAdmin = !!(configured && db.staff?.owner === me.id && db.staff.epoch === epoch);
  const canActivate = !!(configured && !db.staff?.owner && db.staff?.epoch !== epoch);
  if (op === 'rename') {
    me.name = displayName(b.name);
    return done({}, true);
  }
  if (op === 'eraseAccount' || op === 'adminStart') {
    if (op === 'adminStart') check(isAdmin || canActivate, 'Accès réservé à l’administrateur.', 403);
    else check(!pair, 'Dissociez votre espace commun avant de supprimer votre compte.');
    check(str(b.proof, 64, 64) && /^[a-f0-9]+$/.test(b.proof));
    check(!me.freeze || me.freeze < t, 'Trop d’essais. Réessayez dans dix minutes.', 429);
    const passwordOK = equal(await seal(b.proof, me.salt), me.pass);
    const activationOK =
      op !== 'adminStart' ||
      isAdmin ||
      (canActivate && str(b.code, 40, 40) && equal(digest(b.code), config));
    if (!passwordOK || !activationOK) {
      me.tries = (me.tries || 0) + 1;
      if (me.tries >= 7) {
        me.freeze = t + 10 * minute;
        me.tries = 0;
      }
      return error(
        op === 'adminStart' && canActivate
          ? 'Code d’activation ou mot de passe incorrect.'
          : 'Mot de passe incorrect.',
      );
    }
    me.tries = 0;
    if (op === 'adminStart') {
      if (!isAdmin) db.staff = { owner: me.id, epoch, log: [] };
      const grant = id(32),
        until = t + 15 * minute;
      const session = me.sessions.find((s) => s.hash === hash);
      session.mod = { hash: digest(grant), until };
      return done({ grant, until }, true);
    }
    if (db.staff?.owner === me.id) db.staff = { epoch: db.staff.epoch };
    db.users = db.users.filter((u) => u !== me);
    return done({}, true);
  }
  if (typeof op === 'string' && op.startsWith('admin')) {
    const session = me.sessions.find((s) => s.hash === hash);
    check(
      isAdmin &&
        session.mod?.until > t &&
        str(b.grant, 64, 64) &&
        equal(digest(b.grant), session.mod.hash),
      'Administration verrouillée. Identifiez-vous à nouveau.',
      403,
    );
    if (op === 'adminLock') {
      delete session.mod;
      return done({}, true);
    }
    if (op === 'adminList') return done(dashboard(db, b, check));
    moderate(db, b, t, { check, effects, removeEntry, id });
    return done({}, op !== 'adminRetry');
  }
  if (op === 'logout') {
    if (me.loc?.sid === hash) delete me.loc;
    me.sessions = me.sessions.filter((s) => s.hash !== hash);
    me.subs = me.subs.filter((s) => s.sid !== hash);
    return done({}, true);
  }
  if (op === 'code') {
    check(!pair);
    me.code = id(6).toUpperCase();
    me.valid = t + 30 * minute;
    return done({ code: me.code, valid: me.valid }, true);
  }
  if (op === 'join') {
    check(!pair && str(b.code, 12, 12), 'Vérifiez les 12 caractères du code.');
    const user = db.users.find((u) => u.id !== me.id && u.code === b.code && u.valid > t);
    check(
      user && !db.pairs.some((p) => p.members.includes(user.id)),
      'Code incorrect, utilisé ou expiré.',
    );
    for (let u of [me, user]) {
      delete u.code;
      delete u.valid;
      u.adult = false;
    }
    db.pairs.push({
      id: id(),
      members: [user.id, me.id],
      since: t,
      events: [],
      items: [],
      zone: user.zone || 'Europe/Berlin',
    });
    return done({}, true);
  }
  if (op === 'zone') {
    check(str(b.zone, 60));
    try {
      new Intl.DateTimeFormat('fr', { timeZone: b.zone });
    } catch {
      check(false);
    }
    me.zone = b.zone;
    return done({}, true);
  }
  if (op === 'consent') {
    check(pair);
    me.consentRevision = id();
    if (!b.enable) {
      me.adult = false;
      return done({}, true);
    }
    check(
      b.enable === true && str(b.pin, 6, 6) && /^\d{6}$/.test(b.pin),
      'Le code doit contenir six chiffres.',
    );
    if (me.pin) {
      if (!(await verify(true))) return error('Code incorrect.');
    } else {
      me.ps = id();
      me.pin = await seal(b.pin, me.ps);
    }
    me.adult = true;
    return done({}, true);
  }
  if (op === 'prefs') {
    me.prefs = preferences(me);
    for (const key of Object.keys(me.prefs))
      if (typeof b.prefs?.[key] === 'boolean') me.prefs[key] = b.prefs[key];
    return done({}, true);
  }
  if (op === 'subscription') {
    const sub = b.subscription;
    if (sub) {
      check(
        str(sub.endpoint, 1200) &&
          /^https:\/\/(web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//i.test(
            sub.endpoint,
          ),
        'Ce fournisseur de notifications n’est pas pris en charge.',
      );
      check(str(sub.keys?.auth, 100) && str(sub.keys?.p256dh, 160));
      for (const u of db.users) u.subs = u.subs.filter((v) => v.endpoint !== sub.endpoint);
    }
    me.subs = me.subs.filter((s) => s.sid !== hash);
    if (sub)
      me.subs = [
        ...me.subs.slice(-2),
        { endpoint: sub.endpoint, keys: { auth: sub.keys.auth, p256dh: sub.keys.p256dh }, sid: hash },
      ];
    return done({}, true);
  }
  if (op === 'state') {
    const pub = (u) => ({ id: u.id, name: u.name, pub: u.pub, adult: !!u.adult });
    const visible = pair?.items
      .filter((g) => !expired(g, t))
      .map((g) => {
        const { file, stream, point, radius, ...meta } = g;
        return meta;
      });
    return done({
      me: {
        ...pub(me),
        handle: me.handle,
        isAdmin,
        canActivate,
        prefs: preferences(me),
        hasPin: !!me.pin,
        subscribed: me.subs.some((s) => s.sid === hash),
        ...(me.valid > t && { code: me.code, valid: me.valid }),
      },
      pair: pair
        ? {
            id: pair.id,
            since: pair.since,
            ...socialState(pair, me, b.knownPair === pair.id && b.viewer === me.id ? b.chatRev : null),
            members: pair.members,
            zone: pair.zone,
            used: pair.used,
            coins: Object.fromEntries(pair.members.map((uid) => [uid, pair.coins?.[uid] || 0])),
            wishes: pair.wishes || [],
            favorites: pair.favorites?.[me.id] || [],
            events: pair.events.filter((e) =>
              ['radio', 'invite', 'meet', 'opened', 'calendar', 'signal', 'wish', 'reply'].includes(
                e.type,
              ),
            ),
            items: visible,
          }
        : null,
      peer: peer ? pub(peer) : null,
      now: t,
    });
  }
  check(pair && peer && b.pair === pair.id, 'L’espace partagé n’est plus disponible.', 409);
  if (['plan', 'removePlan', 'story', 'chat', 'removeChat'].includes(op)) {
    socialAction(pair, me, b, t, { id, cipher, check, notify });
    return done({}, true);
  }
  if (op === 'report') {
    flagItem(pair, b, me, t, check);
    return done({}, true);
  }
  if (op === 'leave') {
    for (const g of pair.items) effects.push({ op: 'remove', file: g.file, stream: g.stream });
    db.pairs = db.pairs.filter((p) => p.id !== pair.id);
    for (const u of [me, peer]) {
      u.adult = false;
      delete u.loc;
    }
    return done({}, true);
  }
  if (op === 'pulse') return done({ pulse: { mine: me.id, other: peer.id, pair: pair.id } });
  if (['signal', 'wish', 'reply'].includes(op)) {
    const isSignal = op === 'signal';
    check(cipher(b.payload, isSignal ? 800 : 2300), 'Ce message est invalide ou trop long.');
    check(
      !pair.events.some((e) => e.by === me.id && e.type === op && t - e.at < 1500),
      'Patientez un instant avant de renvoyer.',
      429,
    );
    if (isSignal) {
      const e = event(op, { payload: b.payload });
      if (b.favorite === true) {
        pair.favorites ??= {};
        const list = (pair.favorites[me.id] ??= []);
        pair.favorites[me.id] = [{ id: e.id, payload: b.payload }, ...list].slice(0, 4);
      }
      notify('signal', e.id);
      return done({ id: e.id }, true);
    }
    const wishes = (pair.wishes ??= []);
    if (op === 'wish') {
      const entry = { id: id(), by: me.id, at: t, payload: b.payload };
      pair.wishes = [entry, ...wishes].slice(0, 60);
      event('wish', { ref: entry.id });
      notify('wish', entry.id);
      return done({ id: entry.id }, true);
    }
    const note = wishes.find((x) => x.id === b.id);
    check(note, 'Cette envie n’est plus disponible.', 404);
    check(note.by === peer.id, 'Seul votre partenaire peut répondre à votre envie.', 403);
    check(
      (note.reply?.rev || null) === (b.rev ?? null),
      'La réponse a changé. Consultez la dernière version.',
      409,
    );
    note.reply = { at: t, payload: b.payload, rev: id() };
    pair.wishes = [note, ...wishes.filter((x) => x !== note)];
    event('reply', { ref: note.id });
    notify('wish', note.id);
    return done({ id: note.id }, true);
  }
  if (op === 'unpin') {
    const list = pair.favorites?.[me.id] || [];
    check(
      list.some((f) => f.id === b.id),
      'Raccourci inconnu.',
      404,
    );
    pair.favorites[me.id] = list.filter((f) => f.id !== b.id);
    return done({}, true);
  }
  if (op === 'invite' || op === 'radio') {
    check(
      !pair.events.some((e) => e.type === op && e.by === me.id && t - e.at < 15000),
      'Attendez un instant avant de renvoyer.',
      429,
    );
    notify(op, event(op).id);
    return done({}, true);
  }
  if (op === 'meet') {
    if (!pair.last || pair.last < t - 15000) {
      pair.last = t;
      event('meet');
      return done({}, true);
    }
    return done();
  }
  const g = pair.items.find((i) => i.id === b.id);
  const proofForPart = (v, i) => signed(me.pass, 'store-v1', hash, pair.id, v.key, v.size, i);
  const proofForRead = (item, deadline) =>
    signed(
      me.pass,
      'read-v1',
      hash,
      pair.id,
      item.id,
      item.rev,
      deadline,
      item.intimate ? [me.consentRevision, peer.consentRevision] : null,
    );
  function validSlot(at, except) {
    check(
      Number.isSafeInteger(at) && at > t && at <= t + 730 * day,
      'Choisissez une date et une heure futures dans les deux prochaines années.',
    );
    const date = localDay(pair, at);
    const consumed = pair.used?.day === date ? pair.used.counts[me.id] || 0 : 0;
    check(
      consumed +
        pair.items.filter(
          (i) =>
            i !== except && i.by === me.id && i.kind === 'calendar' && localDay(pair, i.at) === date,
        ).length <
        5,
      'Cinq surprises maximum pour cette date.',
    );
  }
  function scheduleGift(item) {
    const job = { op: 'schedule', pair: pair.id, gift: item.id, rev: item.rev };
    effects.push({ ...job, at: item.at });
    if (item.until) effects.push({ ...job, at: item.until, erase: true });
  }
  if (op === 'beginVideo') {
    validSlot(b.at);
    check(
      Number.isSafeInteger(b.size) && b.size > 0 && b.size <= maxVideo,
      'La vidéo doit faire 25 Mo maximum.',
    );
    check(
      !me.uploadAt || me.uploadAt + 4000 <= t,
      'Patientez quelques secondes avant de recommencer.',
      429,
    );
    me.uploadAt = t;
    const pending = (me.upload = {
      key: id(24),
      pair: pair.id,
      size: b.size,
      count: Math.ceil(b.size / chunk),
      expires: t + 30 * minute,
    });
    effects.push({
      op: 'schedule',
      pair: pair.id,
      orphan: { key: pending.key, count: pending.count },
      at: pending.expires + 15 * minute,
    });
    return done({ upload: pending.key, count: pending.count, chunk }, true);
  }
  function upload() {
    const v = me.upload;
    check(
      v && v.key === b.upload && v.pair === pair.id && v.expires > t,
      'Envoi expiré ou remplacé. Recommencez.',
      409,
    );
    return v;
  }
  if (op === 'videoPart') {
    const v = upload();
    check(Number.isInteger(b.index) && b.index >= 0 && b.index < v.count);
    const bytes = Math.min(chunk, v.size - b.index * chunk);
    const chars = Math.ceil((bytes + 28) / 3) * 4;
    check(
      b.payload?.length === chars &&
        cipher(b.payload, chars) &&
        Buffer.byteLength(b.payload, 'base64') === bytes + 28,
      'Fragment vidéo incomplet.',
    );
    effects.push({ op: 'storePart', file: partNames(v)[b.index], data: b.payload });
    return done({ receipt: proofForPart(v, b.index) });
  }
  if (op === 'reschedule') {
    check(
      g && g.by === me.id && g.kind === 'calendar' && !g.opened && g.at > t && !g.revoked && !g.until,
      'Le créneau ne peut plus être modifié.',
      403,
    );
    validSlot(b.at, g);
    if (g.intimate && !(await verify())) return error('Code incorrect.');
    g.at = b.at;
    g.rev = id(10);
    scheduleGift(g);
    return done({ id: g.id }, true);
  }
  if (op === 'save') {
    check(
      b.id === undefined || b.id === null,
      'Modification impossible. Le média publié est définitif.',
      403,
    );
    check(b.kind === 'calendar');
    check(!b.hint || cipher(b.hint, 1100));
    const o = { id: id(), by: me.id, created: t, kind: b.kind, hint: b.hint || '', rev: id(10) };
    if (o.kind === 'calendar') {
      validSlot(b.at);
      o.at = b.at;
      o.intimate = !!b.intimate;
      if (o.intimate && !(await verify())) return error('Code incorrect.');
      check([0, 1, 10, 60, 1440, 10080].includes(b.ttl));
      o.until = b.ttl ? o.at + b.ttl * minute : 0;
      if (b.upload) {
        const v = upload();
        check(
          Array.isArray(b.receipts) &&
            b.receipts.length === v.count &&
            partNames(v).every((_, i) => validSignature(b.receipts[i], proofForPart(v, i))),
          'La vidéo n’est pas entièrement envoyée.',
        );
        o.stream = { key: v.key, count: v.count };
        o.video = true;
        delete me.upload;
      }
      scheduleGift(o);
    }
    check(pair.items.length < 240, 'Limite de 240 contenus atteinte pour cet espace.');
    check(cipher(b.payload, 3100000), 'Média trop lourd. Réduisez la durée ou la taille.');
    o.file = id(24);
    effects.unshift({ op: 'store', file: o.file, data: b.payload });
    pair.items.unshift(o);
    event(o.kind, { ref: o.id });
    return done({ id: o.id }, true);
  }
  check(g, 'Cette surprise n’est plus accessible.', 404);
  if (op === 'award') {
    check(
      g.kind === 'calendar' &&
        g.by === peer.id &&
        g.opened &&
        t >= g.at &&
        !expired(g, t) &&
        !g.revoked &&
        (!g.intimate || (me.adult && peer.adult)),
      'Seul le destinataire peut noter une surprise ouverte et disponible.',
      403,
    );
    check(
      Number.isInteger(b.amount) && b.amount >= 0 && b.amount <= 10,
      'Choisissez entre 0 et 10 pièces.',
    );
    check(g.award === undefined, 'Vous avez déjà noté cette surprise.', 409);
    g.award = b.amount;
    pair.coins ??= {};
    pair.coins[g.by] = (pair.coins[g.by] || 0) + g.award;
    return done({ amount: g.award }, true);
  }
  if (op === 'releaseMemory') {
    check(g.kind === 'gps' && g.by === me.id, 'Seul le créateur peut déverrouiller ce souvenir.', 403);
    g.released = true;
    return done({}, true);
  }
  if (op === 'withdraw') {
    check(
      g.by === me.id && g.kind === 'calendar' && g.intimate,
      'Seul l’auteur peut retirer ce partage intime.',
      403,
    );
    g.revoked = true;
    return done({}, true);
  }
  if (op === 'delete') {
    check(
      g.kind !== 'calendar',
      'Impossible de supprimer une surprise publiée dans le calendrier.',
      403,
    );
    check(g.by === me.id, 'Seul l’auteur peut révoquer cet accès.', 403);
    removeEntry(pair, g, t);
    effects.push({ op: 'remove', file: g.file });
    return done({}, true);
  }
  check((op === 'open' || op === 'readPart') && !expired(g, t), 'Cette surprise a expiré.', 410);
  if (g.by !== me.id) {
    check(!g.revoked, 'Accès retiré.', 403);
    check(!g.at || t >= g.at, 'Encore verrouillée.', 403);
    if (g.kind === 'gps' && !g.opened)
      check(g.released, 'Le créateur doit d’abord déverrouiller ce souvenir.', 403);
  }
  if (op === 'readPart') {
    check(
      g.stream && Number.isInteger(b.index) && b.index >= 0 && b.index < g.stream.count,
      'Fragment inconnu.',
    );
    check(!g.intimate || (me.adult && peer.adult), 'Accès suspendu.', 403);
    check(
      Number.isSafeInteger(b.deadline) &&
        b.deadline > t &&
        validSignature(b.ticket, proofForRead(g, b.deadline)),
      'Relancez la lecture depuis la surprise.',
      403,
    );
    return done({ fetchFile: partNames(g.stream)[b.index], parent: g.file, reader: me.id });
  }
  if (g.intimate && !(await verify())) return error('Code incorrect.');
  let changed = !!g.intimate;
  if (g.by !== me.id && !g.opened) {
    g.opened = t;
    changed = true;
    event('opened', { ref: g.id });
  }
  const deadline = t + 5 * minute;
  const playback = g.stream
    ? { deadline, ticket: proofForRead(g, deadline), count: g.stream.count }
    : undefined;
  return done({ fetchFile: g.file, parent: g.file, reader: me.id, playback }, changed);
}
