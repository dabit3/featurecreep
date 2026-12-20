// The pump climbs with the gauge, independent of a planet's local time.
export class Sound {
  constructor() {
    this.enabled = false;
  }

  arm() {
    if (!this.enabled || !window.AudioContext) return;
    this.ctx ??= new AudioContext();
    if (!this.output) {
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  mute() {
    this.stop();
    this.output?.disconnect();
    this.output = null;
  }

  note(hz, duration, volume, type = 'sine', delay = 0) {
    if (!this.output) return;
    const t = this.ctx.currentTime + delay;
    const source = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    source.type = type;
    source.frequency.value = hz;
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(gain).connect(this.output);
    source.start(t);
    source.stop(t + duration);
    return source;
  }

  pump(level, units) {
    if (!this.enabled || !this.ctx) return;
    this.motor ??= this.note(56, 6, .09, 'triangle');
    this.motor.frequency.setTargetAtTime(56 + level ** 2 * 330, this.ctx.currentTime, .03);
    if (units !== this.detent) {
      this.detent = units;
      this.note([100, 260, 330, 390, 523][units], .29, .066, 'triangle');
      if (units === 4) this.note(784, .38, .056, 'sine', .04);
    }
  }

  stop() {
    this.motor?.stop();
    this.motor = this.detent = null;
  }

  payout() {
    [659, 988, 1318].forEach((hz, i) => this.note(hz, .45, .044, 'sine', i * .052));
  }

  sign() {
    [131, 196, 262, 330, 392, 494, 523].forEach((hz, i) =>
      this.note(hz, 1.65, .077, 'triangle', i * .074));
  }
}
