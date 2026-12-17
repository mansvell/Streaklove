import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { get, head } from '@vercel/blob';
import { expired, removeEntry, partNames } from '../lib/core.js';
import { supabaseStore } from '../lib/supabase.js';

const state = 'v1/state.json';
const digest = (value) => createHash('sha256').update(value).digest('hex');
const check = (ok, message) => {
  if (!ok) throw Object.assign(new Error(message), { safe: true });
};

export function blobSource() {
  const options = { access: 'private', useCache: false, headers: { 'accept-encoding': 'identity' } };
  return {
    version: async () => (await head(state)).etag,
    async load(path) {
      const result = await get(path, options);
      check(result?.statusCode === 200 && result.stream, 'Objet source manquant.');
      return new Response(result.stream).text();
    },
  };
}

export function backupSource(root) {
  const load = (path) => readFile(join(root, path), 'utf8');
  return { load, version: async () => digest(await load(state)) };
}

function prepare(db, now) {
  check(
    Array.isArray(db?.users) &&
      db.users.length &&
      Array.isArray(db.pairs) &&
      db.keys?.privateKey &&
      db.keys.publicKey,
    'Archive vide ou incomplète.',
  );
  const ids = new Set(db.users.map((u) => u.id));
  const members = new Set();
  check(
    ids.size === db.users.length &&
      db.users.every(
        (u) =>
          /^[a-f0-9]{32}$/.test(u.id) &&
          u.handle &&
          u.pass &&
          u.salt &&
          u.box &&
          u.pub &&
          Array.isArray(u.sessions),
      ),
    'Comptes incomplets.',
  );
  const paths = new Set();
  for (const pair of db.pairs) {
    check(
      /^[a-f0-9]{32}$/.test(pair.id) && pair.members?.length === 2 && Array.isArray(pair.items),
      'Espace incomplet.',
    );
    for (const uid of pair.members) {
      check(ids.has(uid) && !members.has(uid), 'Association incohérente.');
      members.add(uid);
    }
    for (const item of [...pair.items]) {
      if (expired(item, now)) {
        removeEntry(pair, item, now);
        continue;
      }
      check(/^[a-f0-9]{48}$/.test(item.file), 'Identifiant de fichier invalide.');
      if (item.stream)
        check(
          /^[a-f0-9]{48}$/.test(item.stream.key) &&
            Number.isSafeInteger(item.stream.count) &&
            item.stream.count >= 1 &&
            item.stream.count <= 13,
          'Vidéo invalide.',
        );
      for (const key of [item.file, ...partNames(item.stream)]) paths.add('v1/sealed/' + key + '.bin');
    }
  }
  // An unfinished video must be uploaded again. Its partial fragments have no published parent.
  for (const user of db.users) delete user.upload;
  return paths;
}

// A read-only preflight makes sure every referenced file can be recovered
// before we write anything. Never create an empty account store on error.
export async function migrate({ source, target, apply = false, now = Date.now() }) {
  const tag = await source.version();
  check(tag, 'Version source absente.');
  const raw = await source.load(state);
  const db = JSON.parse(raw);
  const paths = prepare(db, now);
  const hashes = new Map();
  for (const path of paths) {
    const data = await source.load(path);
    check(
      data.length >= 38 && data.length <= 3100000 && /^[a-zA-Z0-9+/]+=*$/.test(data),
      'Média absent ou endommagé.',
    );
    hashes.set(path, digest(data));
  }
  const unchanged = async () =>
    check(
      tag === (await source.version()) && digest(await source.load(state)) === digest(raw),
      'Source modifiée pendant le transfert.',
    );
  await unchanged();
  const report = { users: db.users.length, pairs: db.pairs.length, files: paths.size, verified: false };
  if (!apply) return report;
  await target.checkBucket();
  const existing = await target.snapshot();
  check(
    existing?.version === 0 && existing.db?.users?.length === 0 && existing.db?.pairs?.length === 0,
    'Destination déjà utilisée. Aucune donnée remplacée.',
  );
  for (const [path, hash] of hashes) {
    if (!(await target.exists(path))) {
      const data = await source.load(path);
      check(digest(data) === hash, 'Média source modifié.');
      await target.save(path, data);
    }
    check(digest(await target.load(path)) === hash, 'Échec de vérification du média copié.');
  }
  await unchanged();
  check(await target.commit(db, 0), 'Conflit de révision. Bascule annulée.');
  const copy = await target.snapshot();
  check(
    copy.version === 1 && isDeepStrictEqual(db, copy.db),
    'Contrôle final en échec. Conserver le mode maintenance.',
  );
  await unchanged();
  return { ...report, verified: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const apply = process.argv.includes('--apply');
    check(
      !apply || process.env.STREAKLOVE_STORAGE === 'maintenance',
      'Geler les écritures et confirmer STREAKLOVE_STORAGE=maintenance avant import.',
    );
    const source = process.env.STREAKLOVE_BACKUP_DIR
      ? backupSource(process.env.STREAKLOVE_BACKUP_DIR)
      : blobSource();
    const result = await migrate({ source, target: apply ? supabaseStore() : null, apply });
    console.log(JSON.stringify(result));
  } catch (e) {
    console.error(
      e.safe ? e.message : 'Transfert suspendu. Vérifier la source et les accès serveur.',
      e.name,
    );
    process.exitCode = 1;
  }
}
