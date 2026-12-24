const chord = [261.63, 329.63, 392, 523.25, 659.26];

export class Radio {
  enabled = false;
  paused = false;
  sources = new Set();

  toggle() {
    if (!this.context) {
      if (!window.AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.context.resume().catch(() => {});
    this.silence(this.paused);
    if (this.enabled) this.tone(659, 980, .14, .17);
  }

  silence(paused) {
    this.paused = paused;
    if (!this.context) return;
    this.master.gain.value = this.enabled && !this.paused ? .42 : 0;
    if (!this.master.gain.value) this.stop();
  }

  stop() {
    for (const source of this.sources) source.stop();
    this.sources.clear();
  }

  envelope(source, input, duration, volume, delay) {
    const gain = this.context.createGain();
    const start = this.context.currentTime + delay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    input.connect(gain).connect(this.master);
    source.onended = () => this.sources.delete(source);
    this.sources.add(source);
    source.start(start);
    source.stop(start + duration);
  }

  tone(from, to, duration, volume, delay = 0) {
    if (!this.enabled || this.paused) return;
    const start = this.context.currentTime + delay;
    const source = this.context.createOscillator();
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + duration * .5);
    this.envelope(source, source, duration, volume, delay);
  }

  launch() {
    if (!this.enabled || this.paused) return;
    const ctx = this.context;
    const noise = ctx.createBufferSource();
    noise.buffer = ctx.createBuffer(1, ctx.sampleRate * .55, ctx.sampleRate);
    const data = noise.buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3300, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + .5);
    noise.connect(filter);
    this.envelope(noise, filter, .55, .85, 0);
    this.tone(94, 38, .48, .42);
  }

  lock(hop) {
    this.tone(950, 1690, .11, .12);
    const note = chord[hop];
    this.tone(note, note, .88, .31, .05);
    this.tone(note * 2, note * 2, .54, .09, .08);
  }

  rescue() {
    [392, 523.25, 659.26, 784, 1046.5].forEach((f, i) => this.tone(f, f, 1.6, .27, .135 * i));
  }
}
