import { surface } from './drive.js';

export class Sound {
  enabled = false;

  toggle() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
      this.road = this.context.createGain();
      this.road.gain.value = 0;
      this.road.connect(this.master);
      this.motor = this.context.createOscillator();
      this.motor.type = 'triangle';
      this.motor.connect(this.road);
      this.motor.start();
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.context.resume();
    this.master.gain.value = this.enabled ? .39 : 0;
    this.quiet();
    if (this.enabled) this.clack(0);
  }

  note(type, start, finish, volume, seconds, delay = 0) {
    if (!this.enabled) return;
    const c = this.context;
    const at = c.currentTime + delay;
    const tone = c.createOscillator();
    const env = c.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(start, at);
    tone.frequency.exponentialRampToValueAtTime(finish, at + seconds);
    tone.connect(env).connect(this.master);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + .007);
    env.gain.exponentialRampToValueAtTime(.0001, at + seconds);
    tone.start(at);
    tone.stop(at + seconds);
  }

  clack(beat) {
    this.note('triangle', beat % 2 ? 1130 : 910, 421, .22, .075);
    this.note('sine', 1945, 1191, .10, .026);
  }

  horn(ice) {
    for (const pitch of [ice ? 394 : 322, ice ? 494 : 406]) {
      this.note('sawtooth', pitch, pitch * .87, .095, .34);
      this.note('triangle', pitch * .92, pitch * .89, .23, .38, .082);
    }
  }

  bells() {
    for (const [i, pitch] of [523, 659, 784, 1047].entries()) {
      this.note('sine', pitch, pitch, .3, 1.49, i * .21);
      this.note('sine', pitch * 2.04, pitch * 2, .085, .75, i * .21);
    }
  }

  quiet() {
    if (this.road) this.road.gain.setTargetAtTime(0, this.context.currentTime, .025);
  }

  sync(s, lastBeat, sleeves) {
    if (!this.enabled) return;
    if (s.mode !== 'drive') {
      this.quiet();
      if (s.mode === 'won') this.bells();
      if (s.mode === 'lost') this.note('triangle', 293, 78, .4, .64);
      return;
    }
    if (Math.floor(s.beat) !== lastBeat) this.clack(lastBeat);
    if (s.sleeves.length > sleeves) {
      for (const [i, f] of [587, 659, 523, 330].entries()) this.note('triangle', f, f * 1.05, .33, .27, i * .09);
    }
    const now = this.context.currentTime;
    const ice = surface(s.stitches, s.distance);
    const pitch = ice ? 661 + 8 * s.speed + 80 * Math.abs(s.slide) : 49 + 3 * s.speed;
    this.motor.frequency.setTargetAtTime(pitch, now, .065);
    this.road.gain.setTargetAtTime(Math.min(s.speed / 14, 1) * (ice ? .043 : .15), now, .045);
  }
}
