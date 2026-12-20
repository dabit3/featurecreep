export const tides = [
  { name: 'Dawn', sky: '', length: 18, kicks: [13, 6], warning: 1.25, strain: .31, slip: .6 },
  { name: 'Sunset', sky: '-dusk', length: 25, kicks: [20, 14, 8, 4], warning: 1.05, strain: .36, slip: .9 },
  { name: 'Moonrise', sky: '-night', length: 32, kicks: [27, 21, 17, 10, 5], warning: .9, strain: .41, slip: 1.3 },
];

export const clamp = value => Math.min(1, Math.max(0, value));
export const splashAt = .91;
export const biteAt = 1.67;
export const flipAt = 2.12;
export const castTime = 3.26;
export const throwTime = 2.55;
export const danger = .74;
const dt = 1 / 120;

export class Catch {
  constructor(tide = tides[0]) {
    this.tide = tide;
    this.phase = 'shore';
    this.age = 0;
    this.elapsed = 0;
    this.remainder = 0;
    this.line = tide.length;
    this.tension = .18;
    this.turns = 0;
    this.power = 0;
    this.pulling = false;
    this.started = false;
    this.slack = 0;
    this.kicks = 0;
    this.dodged = 0;
    this.windup = 0;
    this.hot = false;
    this.events = [];
    this.lastKick = -10;
  }

  enter(phase) {
    this.age = 0;
    this.phase = phase;
    this.pulling = false;
    this.events.push(phase);
  }

  cast() {
    if (this.phase === 'shore') this.enter('cast');
  }

  pull(down) {
    if (this.phase !== 'reel') return;
    this.pulling = down;
    if (down) this.started = true;
  }

  get progress() { return 1 - this.line / this.tide.length; }
  get warning() { return this.windup > 0; }
  get reaction() { return this.elapsed - this.lastKick; }
  get ready() { return this.phase === 'focus' && this.age >= .45; }
  get offset() { return Math.sin(this.age * 2.4 - 1.52); }
  get centered() { return Math.abs(this.offset) < .36; }

  shoot() {
    if (!this.ready) return;
    this.stars = this.centered ? 3 : Math.abs(this.offset) < .78 ? 2 : 1;
    this.cm = 12 + this.tide.kicks.length + this.dodged;
    this.enter('photo');
  }

  release() {
    if (this.phase === 'photo' && this.age >= .5) this.enter('throw');
  }

  step(seconds) {
    this.remainder += seconds;
    while (this.remainder >= dt) {
      this.remainder -= dt;
      const before = this.age;
      this.age += dt;
      if (this.phase === 'cast') {
        if (before < splashAt && this.age >= splashAt) this.events.push('splash');
        if (before < biteAt && this.age >= biteAt) this.events.push('bite');
        if (before < flipAt && this.age >= flipAt) this.events.push('flip');
        if (this.age >= castTime) this.enter('reel');
      } else if (this.phase === 'reel' && this.started) {
        this.fight();
      } else if (this.phase === 'throw' && this.age >= throwTime) {
        this.enter('released');
      }
    }
  }

  fight() {
    const { strain, kicks, warning, slip, length } = this.tide;
    this.elapsed += dt;
    // The spool coasts after release. A short pause sheds load before line pays out.
    this.power += (Number(this.pulling) - this.power) * dt * (this.pulling ? 7 : 12);
    this.tension = Math.max(.06, this.tension + dt * (this.pulling ? strain : -.64));
    this.slack = this.pulling ? 0 : this.slack + dt;
    const speed = (1.6 + 2.4 * clamp((this.tension - .2) / .54)) * this.power;
    const travel = speed - slip * clamp((this.slack - .57) * 3);
    this.line = Math.min(length, this.line - dt * travel);
    this.turns += travel * dt;

    // Each run is tied to a mark on the line, not to a random timer.
    if (this.warning) {
      this.windup = Math.max(0, this.windup - dt);
      if (!this.warning) {
        this.lastKick = this.elapsed;
        this.kicks++;
        this.escaped = !this.pulling;
        if (this.escaped) {
          this.line -= 1.5;
          this.dodged++;
          this.events.push('dodge');
        } else {
          this.line = Math.min(length, this.line + 1.6);
          this.tension += .48;
          this.events.push('yank');
        }
      }
    } else if (this.kicks < kicks.length && this.line <= kicks[this.kicks]) {
      this.windup = warning;
      this.events.push('warning');
    }
    if (!this.hot && this.tension >= danger) {
      this.hot = true;
      this.events.push('danger');
    } else if (this.hot && this.tension <= .47) {
      this.hot = false;
    }
    if (this.tension >= 1) {
      this.tension = 1;
      this.enter('broken');
    } else if (this.line <= 0) {
      this.line = 0;
      this.enter('focus');
    }
  }
}
