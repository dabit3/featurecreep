// Three slightly detuned strings, stiff-string partials and a short felt attack.
// Render each note once, so rapid voicing changes need only one source per key.
const pitches = [48, 52, 55, 57];

// Each partial is a damped oscillator. Advance its phase without doing
// three trigonometric calls per sample on the first strike of a note.
function addString(a, w, amp, damp) {
  const step = 2 * Math.cos(w);
  let last = -Math.sin(w), current = 0;
  for (let i = 0; i < a.length && amp > .00002; i++, amp *= damp) {
    a[i] += amp * current;
    const next = step * current - last;
    last = current;
    current = next;
  }
}

export class Piano {
  enabled = true;
  samples = new Map();
  voices = new Map();

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.bus = ctx.createGain();
      this.bus.gain.value = .57;
      const room = ctx.createConvolver();
      const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.4, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const a = impulse.getChannelData(c);
        for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 4;
      }
      room.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = .24;
      this.bus.connect(room).connect(wet).connect(ctx.destination);
      this.bus.connect(ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  sample(midi) {
    if (this.samples.has(midi)) return this.samples.get(midi);
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const rate = 24000;
    const buffer = this.ctx.createBuffer(1, rate * 4, rate);
    const a = buffer.getChannelData(0);
    const spectrum = [.34, .25, .135, .08, .056, .018, .031, .012, .018, .009, .005];
    spectrum.forEach((amp, j) => {
      const h = j + 1;
      const w = Math.PI * 2 * hz * h * Math.sqrt(1 + .00021 * h * h) / rate;
      const damp = Math.exp(-(1.3 + .18 * j + .085 * j * j) / rate);
      addString(a, w, amp * .54, damp);
      addString(a, w * 1.0017, amp * .23, damp);
      addString(a, w * .9986, amp * .23, damp);
    });
    let felt = 0;
    for (let i = 0; i < a.length; i++) {
      if (i < 2200) {
        felt = felt * .71 + (Math.random() - .5) * .1;
        a[i] += felt * Math.exp(-i / 340);
      }
      a[i] *= Math.min(1, i / 84, (a.length - i) / 2000);
    }
    this.samples.set(midi, buffer);
    return buffer;
  }

  play(midi, level, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.sample(midi);
    const volume = this.ctx.createGain();
    volume.gain.value = level;
    source.connect(volume).connect(this.bus);
    source.start(this.ctx.currentTime + delay);
    return volume.gain;
  }

  strike(i) {
    this.release(i);
    const voice = this.play(pitches[i] + 12, .65);
    if (voice) this.voices.set(i, voice);
  }

  release(i) {
    this.voices.get(i)?.setTargetAtTime(0, this.ctx.currentTime, .085);
    this.voices.delete(i);
  }

  chord(down) {
    [...down].sort().forEach((i, j) => this.play(pitches[i] + (j === 0 ? 0 : 12), .52, .075 * j));
  }

  flourish() {
    [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => this.play(m, .42, i * .095));
    [48, 55, 64, 72, 79].forEach((m, i) => this.play(m, .54, 1.02 + .027 * i));
  }

  splash() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * .65, ctx.sampleRate);
    const samples = buf.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / ctx.sampleRate;
      samples[i] = (Math.random() - .5) * Math.exp(-t * 9) * Math.min(1, t * 40);
    }
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.frequency.setValueAtTime(5200, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(360, ctx.currentTime + .45);
    noise.buffer = buf;
    noise.connect(filter).connect(this.bus);
    noise.start();
    this.play(45, .4, .05);
    this.play(40, .36, .18);
  }

  quiet() {
    this.voices.clear();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
