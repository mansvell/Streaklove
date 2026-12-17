// Silence on the output. Only send mono samples captured while the button is down.
class RadioInput extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sending = false;
    this.sum = 0;
    this.phase = 0;
    this.count = 0;
    this.frame = new Int16Array(6000);
    this.n = 0;
    this.port.onmessage = ({ data }) => {
      this.sending = data === true;
      if (!this.sending) {
        this.flush();
        this.sum = this.phase = this.count = 0;
      }
    };
  }
  flush() {
    if (!this.n) return;
    const samples = this.frame.slice(0, this.n);
    this.port.postMessage(samples, [samples.buffer]);
    this.n = 0;
  }
  process(inputs) {
    const values = inputs[0]?.[0];
    if (this.sending && values)
      for (const value of values) {
        this.phase += 12000;
        this.sum += value;
        this.count++;
        if (this.phase < sampleRate) continue;
        this.phase -= sampleRate;
        this.frame[this.n++] = Math.max(
          -32767,
          Math.min(32767, Math.round((this.sum / this.count) * 32767)),
        );
        this.sum = this.count = 0;
        if (this.n === this.frame.length) this.flush();
      }
    return true;
  }
}
registerProcessor('radio-input', RadioInput);
