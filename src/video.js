import { req } from './util.js';
import { b64 } from './crypto.js';

export const MAX_BYTES = 25_000_000;
const types = ['video/mp4', 'video/quicktime', 'video/webm'];
export function mediaType(file) {
  const type = file.type.split(';')[0].toLowerCase();
  if (types.includes(type)) return type;
  return { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/mp4' }[
    file.name.split('.').pop().toLowerCase()
  ];
}
export function checkVideo(file) {
  if (!file?.size || file.size > MAX_BYTES) throw new Error('Choisissez une vidéo de 25 Mo maximum.');
  if (!mediaType(file)) throw new Error('Formats acceptés : MP4, MOV ou WebM.');
}
function aad(pair, key, index) {
  return new TextEncoder().encode([pair, 'video-v1', key, index].join('|'));
}
export async function sealPart(secret, buffer, pair, key, index) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(pair, key, index) },
    secret,
    buffer,
  );
  const result = new Uint8Array(iv.length + cipher.byteLength);
  result.set(iv);
  result.set(new Uint8Array(cipher), 12);
  return b64(result);
}
export function unsealPart(secret, payload, pair, key, index) {
  const raw = atob(payload);
  const buffer = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buffer[i] = raw.charCodeAt(i);
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buffer.subarray(0, 12), additionalData: aad(pair, key, index) },
    secret,
    buffer.subarray(12),
  );
}
async function chunks(count, operation, update, signal) {
  let next = 0,
    done = 0;
  const parts = new Array(count);
  async function send() {
    while (next < count) {
      if (signal.aborted) throw new Error('Transfert interrompu.');
      const i = next++;
      parts[i] = await operation(i);
      update(Math.round((++done / count) * 100));
    }
  }
  await Promise.all([send(), send()]);
  if (signal.aborted) throw new Error('Transfert interrompu.');
  return parts;
}
export async function uploadVideo(file, secret, pair, at, update, signal) {
  checkVideo(file);
  const { upload, chunk, count, warning } = await req(
    'beginVideo',
    { pair, at, size: file.size },
    signal,
  );
  if (warning) throw new Error('Le transfert est indisponible. Réessayez dans quelques instants.');
  const receipts = await chunks(
    count,
    async (index) => {
      const data = await file.slice(index * chunk, (index + 1) * chunk).arrayBuffer();
      const payload = await sealPart(secret, data, pair, upload, index);
      const p = await req('videoPart', { pair, upload, index, payload }, signal);
      return p.receipt;
    },
    update,
    signal,
  );
  return { upload, receipts, video: { type: mediaType(file), size: file.size, key: upload } };
}
export async function downloadVideo(video, pass, id, secret, pair, update, signal) {
  if (!types.includes(video?.type) || !pass?.ticket || pass.count < 1 || pass.count > 13)
    throw new Error('Vidéo indisponible.');
  const parts = await chunks(
    pass.count,
    async (index) => {
      const { payload } = await req(
        'readPart',
        { pair, id, index, ticket: pass.ticket, deadline: pass.deadline },
        signal,
      );
      return unsealPart(secret, payload, pair, video.key, index);
    },
    update,
    signal,
  );
  const blob = new Blob(parts, { type: video.type });
  if (blob.size !== video.size) throw new Error('Vidéo incomplète. Réessayez.');
  return blob;
}
