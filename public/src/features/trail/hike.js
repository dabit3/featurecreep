import { onPath } from './trails.js';

export const STEPS = 6;
export const FLAPS = 3;
export const CHANGE = 0.95;
export const SUPPER = 1.35;
export const CHIME = 1.8;
export const APPROACH = 1.25;

const toward = (from, to, amount) => from + Math.sign(to - from) * Math.min(amount, Math.abs(to - from));

export class Hike {
  constructor(trail, cue = () => {}) {
    this.trail = trail;
    this.path = trail.wide;
    this.cue = cue;
    this.clock = 0;
    this.leg = 0;
    this.score = 0;
    this.retries = 0;
    this.gentle = false;
    this.resetPair();
  }

  enter(phase) {
    this.phase = phase;
    this.age = 0;
    this.moving = false;
  }

  resetPair() {
    this.enter('lay');
    this.hiker = this.leg * 2;
    this.crumbs = [];
    this.eaten = 0;
    this.flaps = [];
    this.feet = 0;
  }

  get dropped() { return this.leg * 2 + this.eaten + this.crumbs.length; }
  get end() { return this.leg * 2 + 2; }
  get attackTime() { return this.leg === 0 ? 8 : 5.5; }
  get approach() { return this.gentle ? Math.min(0.64, this.age / this.attackTime) : this.age / this.attackTime; }
  get flapTime() { return this.gentle ? 3.5 : this.leg === 0 ? 1.85 : 1.55; }
  get homeSide() { return this.leg === 0 ? -1 : 1; }
  get goodFlaps() { return this.flaps.filter(Boolean).length; }
  get largest() { return this.crumbs.reduce((big, c) => !big || c.size > big.size ? c : big, null); }

  get nearest() {
    const here = onPath(this.path, this.hiker);
    let nearest = null;
    let distance = Infinity;
    for (const crumb of this.crumbs) {
      const p = this.path[crumb.step * 2];
      const d = (p.x - here.x) ** 2 + (p.y - here.y) ** 2;
      if (d < distance) {
        nearest = crumb;
        distance = d;
      }
    }
    return nearest;
  }

  get prints() {
    if (this.phase !== 'lay') return [];
    return [this.end - 1, this.end].filter(step => !this.crumbs.some(c => c.step === step));
  }

  step(step = this.prints[0]) {
    if (!this.prints.includes(step)) return;
    const crumb = { step, size: this.trail.sizes[step - 1], at: this.clock };
    this.crumbs.push(crumb);
    this.cue('drop', crumb);
    if (this.crumbs.length < 2) return;
    // The quiet middle stretch gives the birds time to regroup.
    if (this.leg === 1) this.enter('walk');
    else {
      this.enter('dive');
      this.cue('coo', this.largest);
    }
  }

  pinch(a, b) {
    if (this.phase !== 'dive' || a === b ||
        !this.crumbs.includes(a) || !this.crumbs.includes(b)) return;
    this.pinchDepth = this.approach;
    this.enter('change');
    this.cue('pinch');
  }

  launch() {
    this.enter('fly');
    this.flaps = [];
    this.started = false;
    this.beat = 0;
    this.travel = 0;
    this.heading = -this.homeSide;
    this.clapped = -1;
  }

  clap() {
    if (this.phase !== 'fly') return;
    this.started = true;
    this.heading *= -1;
    this.clapped = this.clock;
    this.cue('clap');
  }

  flap() {
    const good = this.heading === this.homeSide;
    this.flaps.push(good);
    this.beat = 0;
    this.cue('flap', good);
    if (this.flaps.length === FLAPS) {
      this.enter('eat');
    } else {
      const wind = this.trail.winds[this.leg / 2][this.flaps.length];
      this.heading = wind ? this.homeSide : -this.homeSide;
    }
  }

  retry() {
    if (this.phase !== 'stolen' && this.phase !== 'lost') return;
    this.retries++;
    if (this.phase === 'stolen') this.resetPair();
    else this.launch();
  }

  ring() {
    if (this.phase !== 'bell') return;
    this.enter('ring');
    this.cue('bell');
  }

  follow(dt) {
    const target = this.nearest;
    if (!target && this.phase !== 'walk') return;
    const destination = target ? target.step : this.end;
    const distance = destination - this.hiker;
    // Keep both pieces within reach for the pinch, clear of his boots.
    const stop = this.phase === 'walk' ? 0 : 0.63;
    this.moving = Math.abs(distance) > stop + 0.0001;
    if (this.moving) {
      this.hiker = toward(this.hiker, destination - Math.sign(distance) * stop, dt * 1.32);
      const before = Math.floor(this.feet);
      this.feet += dt * 3.8;
      if (Math.floor(this.feet) !== before) this.cue('step');
    }
    if (this.phase !== 'walk' || Math.abs(destination - this.hiker) > 0.0001) return;
    this.hiker = destination;
    if (target) {
      this.crumbs.splice(this.crumbs.indexOf(target), 1);
      this.eaten++;
      this.cue('crumb', target);
    }
    if (!this.crumbs.length && this.hiker === this.end) {
      if (this.end === STEPS) this.enter('arrive');
      else {
        this.leg++;
        this.resetPair();
      }
    }
  }

  advance(dt) {
    this.clock += dt;
    const before = this.age;
    this.age += dt;
    switch (this.phase) {
      case 'lay':
      case 'walk':
      case 'dive':
        this.follow(dt);
        if (this.phase === 'dive' && this.approach >= 1) {
          this.enter('escape');
          this.cue('snatch', this.largest);
        }
        break;
      case 'escape':
        if (this.age >= 1.05) this.enter('stolen');
        break;
      case 'change':
        if (before < 0.34 && this.age >= 0.34) this.cue('magic');
        if (this.age >= CHANGE) this.launch();
        break;
      case 'fly':
        if (this.started) {
          this.travel += this.heading * Math.min(1 - this.beat, dt / this.flapTime);
          this.beat += dt / this.flapTime;
          if (this.beat >= 1) this.flap();
        }
        break;
      case 'eat':
        if (before < 0.52 && this.age >= 0.52) this.cue('bite', this.goodFlaps >= 2);
        if (this.age >= SUPPER) {
          if (this.goodFlaps < 2) this.enter('lost');
          else {
            this.score += this.goodFlaps;
            this.enter('walk');
          }
        }
        break;
      case 'arrive':
        this.hiker = this.end + 0.5 * Math.min(1, this.age / 0.65);
        this.moving = this.age < 0.65;
        this.feet += dt * 3.4;
        if (this.age >= APPROACH) this.enter('bell');
        break;
      case 'ring':
        if (this.age >= CHIME) {
          this.enter('won');
          this.cue('home');
        }
        break;
    }
  }
}
