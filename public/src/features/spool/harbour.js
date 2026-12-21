// A shared noise buffer gives the spindle, sea and footfalls different
// textures by changing the band of frequencies that rings after a strike.
export class Harbour {
  constructor() {
    this.enabled = false;
    try { this.enabled = localStorage.getItem('spool-sound') === 'yes'; } catch {}
  }

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = .68;
      this.master.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('spool-sound', this.enabled ? 'yes' : 'no'); } catch {}
    if (this.enabled) {
      this.unlock();
      this.bell(660);
    } else this.quiet();
  }

  quiet() {
    if (!this.ctx) return;
    const previous = this.master;
    previous.gain.setTargetAtTime(0, this.ctx.currentTime, .015);
    setTimeout(() => previous.disconnect(), 120);
    this.master = this.ctx.createGain();
    this.master.gain.value = .68;
    this.master.connect(this.ctx.destination);
  }

  note(type, from, to, level, duration, delay = 0, attack = .006) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + delay;
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(.0001, t);
    volume.gain.exponentialRampToValueAtTime(level, t + attack);
    volume.gain.exponentialRampToValueAtTime(.0001, t + duration);
    volume.connect(this.master);
    let source, filter;
    if (type === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.8;
      source.connect(filter).connect(volume);
    } else {
      source = ctx.createOscillator();
      source.type = type;
      source.connect(volume);
      filter = source;
    }
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    source.start(t);
    source.stop(t + duration);
  }

  bell(f, delay = 0) {
    for (const harmonic of [1, 2.01, 2.72, 4.12]) {
      this.note('sine', f * harmonic, f * harmonic * .998, .13 / harmonic, 1.6 / harmonic, delay);
    }
  }

  horn() {
    for (const f of [92, 137, 183.4]) this.note('sine', f, f * .97, .09, 2.8, 0, .42);
    this.note('noise', 170, 57, .37, 3.4, 0, .5);
  }

  pick() {
    this.note('triangle', 670, 980, .12, .16);
    this.note('sine', 2780, 2470, .038, .43);
  }

  puncture() {
    this.note('noise', 4500, 900, .36, .083);
    this.note('triangle', 410, 114, .19, .095);
    this.note('sine', 2540, 1780, .044, .14, .017);
  }

  sew() {
    this.note('noise', 520, 2900, .17, 1.1, 0, .36);
    this.note('triangle', 132, 492, .037, 1.05, 0, .34);
    for (let i = 0; i < 22; i++) {
      const t = Math.sqrt(i / 22) * 1.04;
      this.note('triangle', 310 + 50 * (i % 2), 140, .065, .036, t);
    }
  }

  cinch() {
    this.note('noise', 2600, 130, .52, .27);
    this.note('sine', 190, 54, .28, .35);
    this.note('triangle', 370, 620, .08, .23);
    this.note('sine', 620, 620, .085, .65, .1);
  }

  snip() {
    this.note('noise', 8000, 4000, .32, .1);
    this.note('noise', 5500, 2470, .53, .12, .05);
    this.note('triangle', 950, 115, .092, .45, .07);
  }

  step(kind) {
    const stone = kind === 'wall' || kind === 'garden';
    const pitch = ({ silk: 460, pier: 132, loft: 235, town: 225 }[kind] || 155) * (.97 + Math.random() * .06);
    this.note('noise', stone ? 1160 : 2660, stone ? 250 : 1010, stone ? .27 : .18, .14);
    this.note('triangle', pitch, pitch * .74, .12, kind === 'silk' ? .31 : .099);
    if (stone) this.note('noise', 4900, 3000, .067, .12, .044);
  }

  finish(safe) {
    if (!safe) {
      this.horn();
      this.note('triangle', 293, 146, .08, .9);
      return;
    }
    [523, 659, 784, 1046].forEach((f, i) => this.bell(f, i * .18));
  }
}
