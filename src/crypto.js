const encoder = new TextEncoder();
const aes = { name: 'AES-GCM', length: 256 },
  ecd = { name: 'ECDH', namedCurve: 'P-256' };
export function b64(data) {
  const b = new Uint8Array(data);
  let str = '';
  for (let i = 0; i < b.length; i += 16000) str += String.fromCharCode(...b.subarray(i, i + 16000));
  return btoa(str);
}
const bytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
export async function encrypt(key, value, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    data = encoder.encode(JSON.stringify(value));
  const ct = await crypto.subtle.encrypt(
    { name: aes.name, iv, additionalData: encoder.encode(context) },
    key,
    data,
  );
  const result = new Uint8Array(12 + ct.byteLength);
  result.set(iv);
  result.set(new Uint8Array(ct), 12);
  return b64(result);
}
export async function decrypt(key, data, context) {
  const raw = bytes(data);
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: aes.name, iv: raw.slice(0, 12), additionalData: encoder.encode(context) },
        key,
        raw.slice(12),
      ),
    ),
  );
}
export async function credentials(handle, password, create) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const keys = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: encoder.encode('only-us-v1|' + handle),
        iterations: 600000,
      },
      base,
      512,
    ),
  );
  const proof = Array.from(keys.slice(0, 32), (n) => n.toString(16).padStart(2, '0')).join('');
  const wrap = await crypto.subtle.importKey('raw', keys.slice(32), aes, false, ['encrypt', 'decrypt']);
  const body = { handle, proof };
  if (create) {
    const pair = await crypto.subtle.generateKey(ecd, true, ['deriveKey', 'deriveBits']);
    body.pub = b64(await crypto.subtle.exportKey('raw', pair.publicKey));
    body.box = await encrypt(
      wrap,
      await crypto.subtle.exportKey('jwk', pair.privateKey),
      'keys|' + handle,
    );
    body.salt = b64(crypto.getRandomValues(new Uint8Array(18)));
  }
  return {
    body,
    unlock: async (box) =>
      crypto.subtle.importKey('jwk', await decrypt(wrap, box, 'keys|' + handle), ecd, false, [
        'deriveBits',
      ]),
  };
}
export async function shared(privateKey, peer, pair, verify) {
  const publicKey = await crypto.subtle.importKey('raw', bytes(peer), ecd, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const root = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey', 'deriveBits']);
  if (verify) {
    const check = await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        info: encoder.encode('Only Us, verification v1'),
        salt: encoder.encode(pair),
      },
      root,
      96,
    );
    verify(
      [...new Uint8Array(check)]
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')
        .match(/.{4}/g)
        .join(' ')
        .toUpperCase(),
    );
  }
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      info: encoder.encode('Only Us, contenus v1'),
      salt: encoder.encode(pair),
    },
    root,
    aes,
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function keyStore(id, key) {
  return new Promise((ok, no) => {
    const req = indexedDB.open('only-device', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onerror = () => no(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('keys', key === undefined ? 'readonly' : 'readwrite'),
        st = tx.objectStore('keys');
      const r = key === undefined ? st.get(id) : key === null ? st.delete(id) : st.put(key, id);
      tx.oncomplete = () => {
        db.close();
        ok(r.result);
      };
      tx.onabort = () => no(tx.error);
    };
  });
}
