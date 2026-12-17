export const tabs = ['home', 'chat', 'calendar', 'nous'];
export const labels = ['Accueil', 'Chat', 'Calendrier', 'Nous'];
export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const dateKey = (t, z = zone) =>
  new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: z,
  }).format(new Date(t));
export const when = (t, full = false) =>
  new Date(t).toLocaleString('fr-FR', {
    day: 'numeric',
    month: full ? 'long' : 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export const clock = (n) => String(n).padStart(2, '0');
export function countdown(ms) {
  if (ms <= 0) return 'Disponible';
  const s = Math.ceil(ms / 1000);
  return (
    (s >= 86400 ? Math.floor(s / 86400) + ' j ' : '') +
    [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(clock).join(':')
  );
}
export async function req(op, fields = {}, cancel) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (cancel?.aborted) throw new Error('Transfert interrompu.');
  cancel?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, cancel ? 90000 : 30000);
  try {
    const r = await fetch('/api/us', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ op, ...fields }),
      signal: controller.signal,
    });
    const body = await r.json().catch(() => ({ error: 'Connexion indisponible. Réessayez.' }));
    if (!r.ok || body.error)
      throw Object.assign(new Error(body.error || 'Erreur du service.'), { status: r.status });
    return body;
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', abort);
  }
}
export async function picture(file) {
  if (!file) return;
  if (file.size > 30000000) throw new Error('Choisissez une image de moins de 30 Mo.');
  const url = URL.createObjectURL(file),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas'),
      s = Math.min(1, 1480 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.84, 0.72, 0.56, 0.4]) {
      const src = c.toDataURL('image/jpeg', q);
      if (src.length < 1660000 && src.startsWith('data:image/jpeg;')) return src;
    }
    throw Error();
  } catch {
    throw new Error('Photo illisible. Essayez un JPEG plus petit.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
export const tones = [392, 494, 587, 659, 784, 880];
let audio;
export function ready() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}
export function chime(i = 0) {
  if (localStorage.silent === 'true') return;
  try {
    if (audio?.state === 'running')
      for (const [k, f] of [1, 1.5].entries()) {
        const osc = audio.createOscillator(),
          gain = audio.createGain(),
          t = audio.currentTime + k * 0.12;
        osc.type = 'sine';
        osc.frequency.value = tones[i % 6] * f;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(t);
        osc.stop(t + 0.8);
      }
    navigator.vibrate?.(
      [[80], [65, 75, 65], [180], [40, 50, 40, 50, 40], [100, 50, 140], [80, 40, 50]][i % 6],
    );
  } catch {}
}
export const eventLabels = {
  radio: 'Invitation au talkie-walkie',
  invite: 'Invitation Live Touch',
  meet: 'Un cœur à deux',
  calendar: 'Surprise programmée',
  memory: 'Souvenir ajouté',
  wish: 'Envie partagée',
  reply: 'Réponse à une envie',
  signal: 'Mot doux',
  opened: 'Surprise ouverte',
};
