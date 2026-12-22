import { rhythms } from './protocol.js';

/** A bronze bell, relays and a geared drive, all in the same marble hall. */
export class HotelSound {
  enabled = false;

  setup() {
    const ctx = this.ctx = new AudioContext();
    const buffer = seconds => ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    this.noise = buffer(2.5);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    const echo = ctx.createConvolver();
    const room = buffer(1.6);
    const impulse = room.getChannelData(0);
    for (let i = 0; i < impulse.length; i++) {
      impulse[i] = i < ctx.sampleRate * .03 ? 0 : noise[i] * (1 - i / impulse.length) ** 3;
    }
    echo.buffer = room;
    const wet = ctx.createGain();
    this.output = ctx.createDynamicsCompressor();
    wet.gain.value = .19;
    this.output.connect(ctx.destination);
    this.output.connect(echo).connect(wet).connect(ctx.destination);
    this.clear();
  }

  clear() {
    if (!this.ctx) return;
    this.bus?.disconnect();
    this.bus = this.ctx.createGain();
    this.bus.connect(this.output);
    this.bellBus = null;
  }

  toggle() {
    if (!this.ctx) {
      try {
        this.setup();
      } catch {
        this.ctx?.close().catch(() => {});
        this.ctx = null;
        return false;
      }
    }
    this.enabled = !this.enabled;
    this.clear();
    this.pause(false);
    if (this.enabled) this.play('ring', 1);
    return this.enabled;
  }

  pause(paused) {
    if (!this.ctx) return;
    if (paused || !this.enabled) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  envelope(node, delay, length, volume, attack, sustained, bus) {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    if (sustained) gain.gain.setValueAtTime(volume, start + length * .78);
    gain.gain.exponentialRampToValueAtTime(.00001, start + length);
    node.connect(gain).connect(bus);
    return start;
  }

  tone(hz, volume, length, delay = 0, end = hz, sustain = false, bus = this.bus) {
    const osc = this.ctx.createOscillator();
    const start = this.envelope(osc, delay, length, volume, sustain ? .07 : .004, sustain, bus);
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + length * .32);
    if (sustain) osc.frequency.exponentialRampToValueAtTime(hz, start + length);
    osc.start(start);
    osc.stop(start + length);
  }

  friction(hz, volume, length, delay = 0, end = hz) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    source.connect(filter);
    const start = this.envelope(filter, delay, length, volume, Math.min(.075, length / 12), length > .3, this.bus);
    filter.frequency.setValueAtTime(hz, start);
    filter.frequency.exponentialRampToValueAtTime(end, start + length);
    source.start(start);
    source.stop(start + length);
  }

  bell(hz, delay, bus) {
    // Inharmonic partials and two nearly coincident modes beating at the rim.
    for (const [ratio, volume, life] of [
      [1, .12, 2.4], [1.003, .065, 2], [2.04, .064, 1.15],
      [2.67, .033, .62], [4.16, .018, .38], [5.44, .015, .17],
    ]) this.tone(hz * ratio, volume, life, delay, hz * ratio, false, bus);
  }

  play(type, value) {
    if (!this.enabled) return;
    switch (type) {
      case 'ring':
        if (this.bellBus) this.bellBus.gain.setTargetAtTime(0, this.ctx.currentTime, .022);
        this.bellBus = this.ctx.createGain();
        this.bellBus.connect(this.bus);
        for (const time of rhythms[value]) this.bell(788, time, this.bellBus);
        break;
      case 'floor':
        this.tone(196 * 2 ** (value / 12), .12, .32);
        this.friction(1360, .14, .08);
        break;
      case 'doors':
        this.friction(800, .2, .45, 0, 270);
        this.tone(118, .06, .42, 0, 74, true);
        this.tone(92, .19, .22, .4, 42);
        this.friction(430, .35, .12, .4);
        break;
      case 'motor':
        this.tone(41, .1, value, 0, 73, true);
        this.tone(83, .035, value, 0, 146, true);
        this.friction(320, .13, value, 0, 117);
        this.tone(116, .12, .22, value - .08, 51);
        break;
      case 'switch':
      case 'click':
        this.friction(2200, .22, .055);
        this.tone(440, .075, .14, 0, 180);
        if (type === 'click') this.friction(3100, .16, .12, .12);
        break;
      case 'match':
        this.tone(523, .085, .6);
        this.tone(784, .09, .7, .09);
        break;
      case 'alarm':
      case 'loss':
        for (const t of [0, .33]) {
          this.tone(184, .12, .26, t, 164, true);
          this.tone(191, .09, .26, t, 172, true);
        }
        break;
      case 'treaty':
        this.bell(659, 0);
        this.bell(988, .24);
        for (const [i, hz] of [196, 261.63, 329.63, 392, 523.25].entries()) {
          this.tone(hz, .072, 1.4, .38 + i * .145, hz * 1.002, true);
          this.tone(2 * hz, .024, 1.2, .38 + i * .145, hz * 2.01);
        }
        break;
    }
  }
}
