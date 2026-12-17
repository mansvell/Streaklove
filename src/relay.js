import { b64 } from './crypto';
// Sessions use fresh nonces. Delayed cache frames from an earlier connection cannot play.
export async function makeRelay(s, pack, unpack, active, receiving, error, blocked) {
  const ctx = s.audio;
  if (!ctx?.audioWorklet) throw Error('Relais audio indisponible sur ce navigateur.');
  await ctx.audioWorklet.addModule('/voice.js');
  if (!active()) return;
  const mic = ctx.createMediaStreamSource(new MediaStream([s.track]));
  const processor = new AudioWorkletNode(ctx, 'radio-input', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
  });
  mic.connect(processor);
  processor.connect(ctx.destination);
  let out = [],
    number = 0,
    after = 0,
    playAt = 0,
    pending = Promise.resolve(),
    timer;
  processor.port.onmessage = ({ data }) => {
    if (!active() || !data.length) return;
    const n = ++number;
    pending = pending
      .then(async () => {
        if (!active()) return;
        const payload = await pack(
          { rate: 12000, pcm: b64(data.buffer) },
          ['air', s.id, s.remote, n].join('|'),
        );
        if (!active()) return;
        out.push({ n, payload, at: Date.now() });
        out = out.slice(-6);
      })
      .catch(error);
  };
  if (ctx.state !== 'running') blocked(true);
  return {
    gate(on) {
      processor.port.postMessage(on);
    },
    send() {
      out = out.filter((f) => Date.now() - f.at < 3000);
      return out.map(({ n, payload }) => ({ n, payload }));
    },
    get after() {
      return after;
    },
    async receive(items, ack) {
      if (ack > 0) out = out.filter((f) => f.n > ack);
      for (const f of items || []) {
        if (f.n <= after || !active()) continue;
        const frame = await unpack(f.payload, ['air', s.remote, s.id, f.n].join('|'));
        if (!active()) return;
        if (ctx.state !== 'running') {
          blocked(true);
          return;
        }
        const bytes = Uint8Array.from(atob(frame.pcm), (c) => c.charCodeAt(0));
        if (
          bytes.length > 12000 ||
          bytes.length % 2 ||
          !bytes.length ||
          !Number.isInteger(frame.rate) ||
          frame.rate < 8000 ||
          frame.rate > 96000
        )
          continue;
        const samples = new Int16Array(bytes.buffer);
        const buffer = ctx.createBuffer(1, samples.length, frame.rate);
        const channel = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        playAt = Math.max(ctx.currentTime + 0.04, playAt);
        if (playAt < ctx.currentTime + 3) {
          src.start(playAt);
          playAt += buffer.duration;
          receiving(true);
          clearTimeout(timer);
          timer = setTimeout(
            () => {
              if (active()) receiving(false);
            },
            (playAt - ctx.currentTime) * 1000 + 180,
          );
        }
        after = f.n;
      }
    },
  };
}
