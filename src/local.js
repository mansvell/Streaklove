// Persist only ciphertext and random ids. The authenticated server manifest governs
// which entries are visible, even when a device has been offline for a while.
function records(pairId, userId, messages) {
  return new Promise((ok, no) => {
    const dbReq = indexedDB.open('streaklove-chat', 1);
    dbReq.onupgradeneeded = () => dbReq.result.createObjectStore('sealed');
    dbReq.onerror = () => no(dbReq.error);
    dbReq.onblocked = () => no(Error('Base locale occupée'));
    dbReq.onsuccess = () => {
      const db = dbReq.result;
      const prefix = userId + '/' + pairId + '/';
      const tx = db.transaction('sealed', 'readwrite'),
        store = tx.objectStore('sealed');
      const map = new Map(messages.map((m) => [prefix + m.id, m]));
      const result = new Map();
      const cursor = store.openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (c) {
          const m = map.get(c.key);
          if (!m) c.delete();
          else {
            if (!m.payload) result.set(m.id, c.value);
            else if (c.value !== m.payload) c.update(m.payload);
            map.delete(c.key);
          }
          c.continue();
        } else for (const [key, m] of map) if (m.payload) store.put(m.payload, key);
      };
      tx.oncomplete = () => {
        db.close();
        ok(result);
      };
      tx.onabort = () => {
        db.close();
        no(tx.error);
      };
    };
  });
}
export function purgeHistory(pair, user) {
  return records(pair, user, []).catch(() => {});
}
export function context(id, by, replyTo) {
  return ['chat', id, by, replyTo || ''].join('|');
}
export async function readSocial(pair, me, old, read) {
  const previous = pair.id === old?.id ? old : null;
  if (!pair.messages) {
    pair.messages = previous?.messages || [];
    pair.local = previous?.local;
  } else {
    pair.local = true;
    const archive = await records(pair.id, me.id, pair.messages).catch(() => {
      pair.local = false;
      return new Map();
    });
    for (const m of pair.messages) if (!m.payload) m.payload = archive.get(m.id);
  }
  await Promise.all([
    ...pair.plans.map(async (p) => {
      const match = previous?.plans?.find((x) => x.rev === p.rev);
      if (match) {
        p.value = match.value;
        return;
      }
      const v = await read(p.payload, 'plan');
      if (
        typeof v?.title === 'string' &&
        typeof v.date === 'string' &&
        typeof v.time === 'string' &&
        typeof v.note === 'string'
      )
        p.value = v;
    }),
    ...Object.entries(pair.story).map(async ([field, data]) => {
      if (previous?.story[field]?.rev === data.rev) {
        data.value = previous.story[field].value;
        return;
      }
      const obj = await read(data.payload, 'story|' + field);
      if (obj && typeof obj === 'object')
        data.value = Object.fromEntries(Object.entries(obj).filter(([, v]) => typeof v === 'string'));
    }),
  ]);
}
