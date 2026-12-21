// A filtered rain bed, servo and arc share the same power bus as the impacts.
export class YardSound {
  constructor() {
    this.enabled = false;
    this.playing = false;
    this.step = 0;
  }

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    try {
      if (!this.ctx) this.wire();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.enabled = false;
    }
  }

  wire() {
    const ctx = this.ctx = new AudioContext();
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.loop('noise', 1060, .042);
    this.loop('sine', 55, .024);
    this.servo = this.loop('triangle', 130, 0);
    this.arc = this.loop('noise', 3100, 0);
    this.sync();
  }

  sync() {
    if (!this.ctx) return;
    this.bus.gain.setTargetAtTime(this.playing && this.enabled ? .61 : 0, this.ctx.currentTime, .022);
  }

  loop(kind, frequency, level) {
    const c = this.ctx;
    const gain = c.createGain();
    const node = this.source(kind, frequency);
    gain.gain.value = level;
    node.output.connect(gain).connect(this.bus);
    node.input.start();
    return { volume: gain.gain, pitch: node.pitch };
  }

  source(kind, frequency) {
    const c = this.ctx;
    if (kind === 'noise') {
      const input = c.createBufferSource();
      input.buffer = this.noise;
      input.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      input.connect(filter);
      return { input, output: filter, pitch: filter.frequency };
    }
    const osc = c.createOscillator();
    osc.type = kind;
    osc.frequency.value = frequency;
    return { input: osc, output: osc, pitch: osc.frequency };
  }

  hit(kind, from, to, volume, duration, delay = 0) {
    const c = this.ctx;
    const start = c.currentTime + delay;
    const node = this.source(kind, from);
    const envelope = c.createGain();
    node.pitch.setValueAtTime(from, start);
    node.pitch.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .007);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    node.output.connect(envelope).connect(this.bus);
    node.input.start(start);
    node.input.stop(start + duration + .01);
  }

  play(type) {
    if (!this.ctx || !this.enabled) return;
    const hit = (...args) => this.hit(...args);
    if (type === 'jump' || type === 'launch') {
      hit('triangle', 93, 570, .15, .39);
      hit('noise', 670, 3150, .28, .39);
    } else if (type === 'eject') {
      hit('sine', 490, 1140, .13, .26);
      hit('noise', 4650, 730, .39, .34);
      hit('triangle', 147, 52, .26, .17);
    } else if (type === 'land' || type === 'collapse' || type === 'brace') {
      const heavy = type !== 'land';
      hit('sine', 124, 39, heavy ? .49 : .29, .35);
      hit('noise', 1300, 140, .48, .27);
      hit('triangle', 741, 734, .065, .31, .034);
      if (heavy) {
        hit('noise', 4220, 880, .18, .78);
        hit('sine', 308, 303, .082, .53, .09);
      }
    } else if (type === 'catch' || type === 'dock' || type === 'lock') {
      hit('sine', 238, 78, .27, .16);
      hit('noise', 2370, 540, .22, .12, .039);
      hit('sine', 654, 654, .103, .34, .015);
      hit('sine', 981, 981, .096, .38, .077);
    } else if (type === 'clear' || type === 'win' || type === 'start') {
      const notes = type === 'win' ? [246.94, 369.99, 493.88, 622.25, 739.99, 987.77, 1479.98] : [329.63, 493.88, 659.25];
      notes.forEach((n, i) => {
        hit('sine', n, n, .17, 1.18, .092 * i);
        hit('triangle', n * 2, n * 2, .026, .52, .092 * i);
      });
    } else if (type === 'lost') {
      hit('noise', 3200, 122, .46, .6);
      hit('triangle', 294, 33, .18, .94);
    }
  }

  update(yard, dt) {
    if (!this.ctx || !this.enabled) return;
    const bot = yard.actor;
    const speed = Math.abs(bot?.vx ?? 0);
    const now = this.ctx.currentTime;
    const moving = bot?.grounded && speed > .25 && !yard.result;
    this.servo.volume.setTargetAtTime(moving ? .051 : 0, now, .039);
    this.servo.pitch.setTargetAtTime(88 + speed * 44 + Math.sin(yard.time * 22) * 9, now, .025);
    if (moving && (bot === yard.devin || bot === yard.shield)) {
      this.step -= speed * dt;
      if (this.step <= 0) {
        this.hit('sine', 177, 54, .101, .128);
        this.hit('noise', 1890, 578, .111, .139);
        this.step = bot === yard.devin ? .71 : .9;
      }
    }
    const arc = yard.bay.beam && !yard.result;
    const sputter = .8 + .2 * Math.sin(62 * yard.time);
    this.arc.pitch.setTargetAtTime(yard.covered ? 1320 : 4190, now, .12);
    this.arc.volume.setTargetAtTime(arc ? (yard.covered ? .037 : .097) * sputter : 0, now, .035);
  }
}
