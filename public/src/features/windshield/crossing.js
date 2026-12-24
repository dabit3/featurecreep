export const shifts = [
  { number: 'I', name: 'Evening Drizzle', scene: 'drizzle',
    forecast: 'Light rain, gentle breeze', fill: .178, wind: .32, period: 10, crawl: .058 },
  { number: 'II', name: 'Crosswind Downpour', scene: 'downpour',
    forecast: 'Heavy rain, strong gusts', fill: .214, wind: .85, period: 8, crawl: .055 },
  { number: 'III', name: 'Highway Monsoon', scene: 'monsoon',
    forecast: 'Slick glass, double gusts', fill: .247, wind: 1, period: 7, crawl: .052 },
];

export const limit = 45;
export const dock = .95;
export const washDuration = .96;
const hz = 120;
const dt = 1 / hz;
const gap = .115;
const flickDuration = .32;
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));

function wind(shift, t) {
  const phase = t % shift.period;
  const peak = center => Math.max(0, 1 - Math.abs(phase - center) / 1.3);
  return shift.wind * Math.max(peak(shift.period - 1.5), shift.wind === 1 ? peak(2) : 0);
}

export class Crossing {
  constructor(index = 0, emit = () => {}) {
    this.shift = shifts[index];
    this.emit = emit;
    this.ticks = 0;
    this.partial = 0;
    this.position = .1;
    this.speed = 0;
    this.still = 0;
    this.grip = 0;
    this.wind = 0;
    this.water = 0;
    this.wash = 0;
    this.flick = null;
    this.slipped = false;
    this.sliding = 0;
    this.warning = false;
    this.floods = 0;
    this.landed = 0;
    this.result = null;
    this.bugs = Array.from({ length: 5 }, (_, i) => ({
      progress: .55 - i * gap, landedAt: null,
    }));
  }

  get time() { return this.ticks / hz; }
  get left() { return limit - this.time; }
  get docked() { return this.position >= dock; }
  get dry() { return this.still >= .2 && !this.wash; }
  get steeringOrigin() { return this.flick ? this.flick.from + this.flick.step : this.position; }

  dump() {
    if (this.flick || this.wash || this.result) return false;
    this.flick = { from: this.position, step: this.position > .5 ? -.16 : .16, age: 0 };
    return true;
  }

  // Time is measured in whole simulation ticks, independent of display refresh.
  advance(seconds, input = {}) {
    this.partial += seconds * hz;
    while (this.partial >= 1 - 1e-9 && !this.result) {
      this.partial--;
      this.ticks++;
      this.wind = wind(this.shift, this.time);
      this.move(input);
      this.rain();
      if (this.sliding > 0) {
        const distance = Math.min(this.sliding, .55 * dt);
        this.slide(distance);
        this.sliding -= distance;
      }
      if (this.dry) this.crawl();
      if (this.landed === this.bugs.length) this.result = 'won';
      else if (this.ticks === limit * hz) this.result = 'late';
    }
  }

  move({ direction = 0, target = null, brake = false }) {
    const before = this.position;
    if (this.flick) {
      const f = this.flick;
      f.age += dt;
      this.position = f.from + f.step * (1 - Math.cos(Math.PI * clamp(f.age / flickDuration))) / 2;
      if (f.age >= flickDuration) this.flick = null;
    } else if (!brake) {
      const aim = target === null ? Math.sign(direction) * .5 : clamp((target - before) * 18, -1.48, 1.48);
      const speed = this.speed + clamp(aim - this.speed, -.065, .065);
      const next = before + speed * dt;
      this.position = target !== null && (Math.abs(target - before) < .003 ||
        (next - target) * (before - target) <= 0) ? clamp(target) : clamp(next);
    }
    const speed = (this.position - before) * hz;
    if (Math.abs(speed) < .005) {
      this.still += dt;
      if (brake) this.grip = Math.min(1.45, this.grip + dt * 3);
      else if (this.grip < 1) this.grip = Math.min(1, this.grip + dt * 1.8);
      if (this.dry) this.slipped = false;
      this.speed = 0;
      return;
    }
    if (!this.speed && this.still > .08) {
      this.emit('sweep');
      if (this.water > .12 && !this.wash) this.emit('spray', this.water);
    }
    this.still = 0;
    this.speed = speed;
    this.grip = Math.max(0, this.grip - dt * (1 + this.wind * .85));
    this.water = Math.max(0, this.water - Math.abs(this.position - before) * 7);
    if (!this.slipped && !this.wash && !this.grip && (Math.abs(speed) > .92 || this.wind > .57)) {
      this.slipped = true;
      this.sliding = .08 + .045 * this.wind;
      this.emit('slip');
    }
  }

  rain() {
    if (this.wash) {
      this.wash = Math.max(0, this.wash - dt);
      this.slide(.48 * dt / washDuration);
      return;
    }
    if (!this.speed) this.water += dt * this.shift.fill * (1 + this.wind * 1.25);
    if (this.water < .7) this.warning = false;
    else if (!this.warning) {
      this.warning = true;
      this.emit('warning');
    }
    if (this.water >= 1) {
      this.water = 0;
      this.warning = false;
      this.floods++;
      this.wash = washDuration;
      this.emit('flood');
    }
  }

  slide(distance) {
    this.bugs.forEach((bug, i) => {
      if (bug.landedAt === null) {
        bug.progress = Math.max((this.bugs.length - i - 1) * gap, bug.progress - distance);
      }
    });
  }

  crawl() {
    let ceiling = 1;
    for (const bug of this.bugs) {
      if (bug.landedAt !== null) continue;
      bug.progress = Math.min(ceiling, bug.progress + dt * this.shift.crawl);
      if (bug.progress === 1 && this.docked) {
        bug.landedAt = this.time;
        this.landed++;
        this.emit('land', this.landed);
      } else {
        ceiling = bug.progress - gap;
      }
    }
  }
}
