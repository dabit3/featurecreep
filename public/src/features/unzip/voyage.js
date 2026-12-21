export const moons = [
  { name: 'Selene', vessel: 'Sloop', mast: 8.2, beam: 3.1, gain: 10, reserve: 51, spill: 32, leak: 1.35, tension: .08, pace: .19 },
  { name: 'Cinder', vessel: 'Schooner', mast: 9.7, beam: 4.3, gain: 11, reserve: 55, spill: 35, leak: 1.8, tension: .32, pace: .205 },
  { name: 'Rime', vessel: 'Clipper', mast: 11.4, beam: 5.6, gain: 12, reserve: 58, spill: 31, leak: 2.05, tension: .52, pace: .22 },
];

export const tau = 2 * Math.PI;
export const tab = .72;
export const teeth = 128;
export const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(x, high));
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Voyage {
  constructor(index = 0) {
    this.index = index;
    this.moon = moons[index];
    this.phase = 'approach';
    this.angle = tab + 1.32;
    this.drive = 0;
    this.speed = 0;
    this.turn = 0;
    this.water = 100;
    this.sail = 0;
    this.elapsed = 0;
    this.missed = false;
    this.paused = false;
  }

  get offset() { return wrap(this.angle - tab); }
  get aligned() { return Math.abs(this.offset) < .36 - .045 * this.index; }
  get gap() { return this.turn * this.moon.gain; }
  get sailingTime() { return 1.24 + this.moon.beam * .115; }
  get remaining() { return (1 - this.sail) * this.sailingTime; }
  get afloat() { return this.water - this.turn ** 2 * this.moon.leak * this.remaining >= this.moon.reserve; }
  get clear() { return this.gap >= this.moon.mast && this.afloat; }
  get running() { return ['approach', 'tow', 'sailing'].includes(this.phase); }

  // Upper end of the safe band: account for lost water, including the
  // crossing still ahead. Closing the seam cannot reclaim spilled water.
  get limit() {
    const { spill, leak, reserve } = this.moon;
    const available = Math.max(0, this.water - reserve);
    const loss = this.remaining * leak;
    if (available < loss * this.turn ** 2) return Math.sqrt(available / loss);
    return Math.sqrt((available + spill * this.turn ** 2) / (spill + loss));
  }

  steer(direction) {
    if (!this.running || this.paused) return;
    if (!direction && this.drive && this.phase === 'approach') {
      if (this.aligned) {
        this.angle = tab;
        this.phase = 'tow';
        this.speed = 0;
        this.elapsed = 0;
      } else {
        this.missed = this.offset < 0;
      }
    }
    if (!direction) this.speed = 0;
    this.drive = direction;
  }

  launch() {
    if (this.phase !== 'tow' || this.paused) return;
    this.drive = 0;
    this.speed = 0;
    this.phase = 'sailing';
    this.elapsed = 0;
  }

  pause(value) {
    this.paused = value;
    this.drive = 0;
    this.speed = 0;
  }

  step(dt) {
    if (this.paused) return;
    while (dt > 0) {
      const slice = Math.min(dt, 1 / 120);
      dt -= slice;
      this.advance(slice);
    }
  }

  advance(dt) {
    this.elapsed += dt;
    if (!this.running) return;
    const { pace, tension, spill, reserve, leak, mast } = this.moon;
    if (this.phase === 'approach') {
      const rate = this.aligned ? .71 + .09 * this.index : 1.45;
      this.speed += (this.drive * rate - this.speed) * (1 - Math.exp(-dt * 14));
      this.angle = wrap(this.angle - this.speed * dt);
      return;
    }

    const load = 1 - tension * Math.sin(tau * 3 * this.turn + .45);
    const target = this.drive * pace * load * (this.drive < 0 ? .63 : 1);
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * (this.drive ? 8 : 19)));
    const before = this.turn;
    this.turn = clamp(before + this.speed * dt, 0, 1.2);
    this.angle = tab - tau * this.turn;
    this.water = Math.max(0, this.water - spill * Math.max(0, this.turn ** 2 - before ** 2)
      - leak * dt * this.turn ** 2);
    if (this.water < reserve) {
      this.finish('drained');
    } else if (this.phase === 'sailing') {
      this.sail = Math.min(1, this.sail + dt / this.sailingTime);
      if (this.sail >= .62 && this.gap < mast) this.finish('snagged');
      else if (this.sail === 1) this.finish('escaped');
    }
  }

  finish(outcome) {
    this.phase = outcome;
    this.elapsed = 0;
    this.drive = 0;
    this.speed = 0;
  }
}
