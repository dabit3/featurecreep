export const courses = [
  { name: 'Backyard', grade: 'C', art: 'suburb', wind: 0, shots: 1, timer: 3.2, window: .54, radius: .073 },
  { name: 'Crosswind', grade: 'B', art: 'coast', wind: .24, shots: 1, timer: 3.4, window: .42, radius: .067 },
  { name: 'Double take', grade: 'A', art: 'rain', wind: .22, shots: 2, timer: 2.8, window: .33, radius: .061 },
];

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export function smooth(x) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}

export const exposure = .15;
const sweep = .34;
const settle = .46;
const tick = 1 / 120;

// A swerve is a single lateral thrust. The gimbal holds the beam independently.
// The phone integrates the craft's path from shutter open through shutter close.
function thrust(age, course) {
  return sweep * smooth(age / (course.window + exposure));
}

export class Flight {
  constructor(course = courses[0], side = 1) {
    this.course = course;
    this.side = side;
    this.phase = 'aim';
    this.time = 0;
    this.origin = .5 + side * .17;
    this.target = this.origin;
    this.aim = this.beam = .5 - side * .22;
    this.speed = this.focus = this.lift = this.offset = 0;
    this.swerveTime = null;
    this.shots = [];
    this.events = [];
    this.frames = [];
    this.elapsed = this.remainder = 0;
  }

  get remaining() { return Math.max(0, this.course.timer - this.time); }
  get aligned() { return Math.abs(this.target - this.beam) <= this.course.radius; }
  get windowOpen() {
    return this.phase === 'lift' && this.remaining <= this.course.window && this.swerveTime === null;
  }
  get saucer() { return this.beam + this.offset; }
  get score() {
    return Math.round(this.shots.reduce((total, shot) => total + shot.score, 0) / this.course.shots);
  }

  point(position) {
    if (this.phase === 'aim' || this.phase === 'lift') this.aim = clamp(position, .08, .92);
  }

  swerve() {
    if (this.phase !== 'lift' || this.swerveTime !== null) return false;
    this.swerveTime = this.time;
    this.direction = this.beam < .5 ? 1 : -1;
    this.events.push('thrust');
    return true;
  }

  advance(seconds, axis = 0) {
    this.remainder += seconds;
    while (this.remainder + 1e-10 >= tick && this.phase !== 'done') {
      this.remainder -= tick;
      this.step(axis);
    }
  }

  step(axis) {
    this.time += tick;
    this.elapsed += tick;
    const c = this.course;
    if (this.phase === 'recover') {
      this.offset = this.returnFrom * (1 - smooth(this.time / .76));
      if (this.time >= 1) {
        this.swerveTime = null;
        this.origin = this.target;
        this.side *= -1;
        this.time = 0;
        this.phase = 'lift';
        this.events.push('next');
      }
      return;
    }
    if (this.phase !== 'expose') {
      if (axis) this.point(this.aim + axis * tick * .62);
      const prev = this.beam;
      this.beam += clamp((this.aim - prev) * .16, -tick * 1.15, tick * 1.15);
      this.speed += ((this.beam - prev) / tick - this.speed) * .18;
      if (this.phase === 'lift') {
        this.lift = this.shots.length ? 1 : smooth(this.time / 1.45);
        const gust = smooth((this.time - .32) / (c.timer - 1.45));
        this.target = this.origin - this.side * c.wind * gust;
      }
      const steady = this.aligned && Math.abs(this.speed) < .28;
      this.focus = clamp(this.focus + tick * (steady ? 1 / settle : -4.6));
      if (this.phase === 'aim') {
        if (this.focus >= 1) {
          this.phase = 'lift';
          this.time = 0;
          this.events.push('lift');
        }
        return;
      }
    }

    if (this.swerveTime !== null) {
      this.offset = this.direction * thrust(this.time - this.swerveTime, c);
    }
    if (this.phase === 'lift' && this.time + 1e-9 >= c.timer) {
      this.phase = 'expose';
      this.events.push('click');
    }
    if (this.phase === 'expose') {
      this.frames.push(this.saucer);
      if (this.time + 1e-9 >= c.timer + exposure) this.finishShot();
    }
  }

  finishShot() {
    const c = this.course;
    const distance = Math.abs(this.frames.at(-1) - this.frames[0]);
    // At either edge of the green interval the exposure spans the same
    // minimum distance. Outside it the phone can resolve the disc.
    const blurred = distance + 1e-8 >= thrust(exposure, c);
    const sharp = this.aligned && this.focus > .85 && Math.abs(this.speed) < .28;
    const error = this.swerveTime === null ? null : this.swerveTime - (c.timer - c.window / 2);
    const timing = clamp(1 - Math.abs(error) * 2 / c.window);
    const aim = clamp(1 - Math.abs(this.beam - this.target) / c.radius);
    const passed = sharp && blurred;
    const score = passed ? Math.round(50 + timing * 35 + aim * 15) : 0;
    this.shots.push({ frames: this.frames, sharp, blurred, passed, error, score });
    this.frames = [];
    this.events.push('photo');
    if (!passed || this.shots.length === c.shots) {
      this.phase = 'done';
    } else {
      this.returnFrom = this.offset;
      this.phase = 'recover';
      this.time = 0;
    }
  }
}
