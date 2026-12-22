// Distances along the course are in milliseconds of travel at terminal speed.
// Each motor change is [ignition, burn time, change in gap], all in ms.
export const heats = [
  {
    name: 'First light', duration: 10000, limit: 45,
    motors: [
      [-160, [1100, 2100, 12], [4900, 1900, -12]],
      [240, [600, 2400, -14], [4100, 1800, 14]],
      [0],
      [110, [3600, 1400, 16], [5400, 1800, -16]],
    ],
    tip: 'Steady thrust. Set the tape before launch or on the fly.',
  },
  {
    name: 'Crosswind', duration: 11000, limit: 25,
    motors: [
      [150, [2600, 1800, -240]],
      [-210, [5000, 1800, 360]],
      [220, [900, 1700, 60]],
      [-40, [6400, 1500, -190]],
    ],
    tip: 'Blue loses speed. Green surges with three seconds to go.',
  },
  {
    name: 'Afterburn', duration: 12000, limit: 10,
    motors: [
      [-120, [1800, 1500, 300], [7200, 1350, -410]],
      [270, [3200, 1900, -480]],
      [-250, [1900, 1900, 240], [5800, 1800, 300]],
      [80, [1300, 2100, -230], [8000, 1450, 330]],
    ],
    tip: 'Red surges and green fades late. Save time for both.',
  },
];

export const travel = 500;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function motor(profile, time) {
  let gap = profile[0];
  let thrust = 1;
  for (let j = 1; j < profile.length; j++) {
    const [from, duration, change] = profile[j];
    const u = clamp((time - from) / duration, 0, 1);
    gap += change * u * u * (3 - 2 * u);
    thrust -= change * 6 * u * (1 - u) / duration;
  }
  return { gap, thrust };
}

export class Race {
  constructor(index = 0) {
    this.index = index;
    this.heat = heats[index];
    this.time = 0;
    this.running = false;
    this.result = null;
    this.after = 0;
    this.lane = 0;
    this.pull = [0, 0, 0, 0];
    this.crossing = [null, null, null, null];
    this.engines = this.heat.motors.map(m => motor(m, 0));
    this.grip = null;
    this.strain = [0, 0, 0, 0, 0];
    this.fatigue = 0;
    this.tear = -1;
  }

  get remaining() { return this.heat.duration - this.time; }
  get tension() { return Math.max(...this.strain); }
  get load() {
    return this.grip ? Math.max(this.strain[this.lane], this.strain[this.lane + 1]) : 0;
  }

  // Before contact: the signed gap to the camera's zero line. After it:
  // the measured timestamp, which can never change as another grip moves.
  gap(i) {
    return this.crossing[i] ?? Math.round(this.engines[i].gap + this.pull[i]);
  }

  get spread() {
    const gaps = this.pull.map((_, i) => this.gap(i));
    return Math.max(...gaps) - Math.min(...gaps);
  }

  get order() {
    return [0, 1, 2, 3].sort((a, b) => this.gap(a) - this.gap(b));
  }

  launch() {
    if (!this.result) this.running = true;
  }

  select(i) {
    if (this.grip || this.result || this.crossing[i] !== null) return;
    this.lane = i;
  }

  cycle(direction) {
    const count = this.crossing.length;
    for (let step = 1; step < count; step++) {
      const i = (this.lane + step * direction + count) % count;
      if (this.crossing[i] === null) return this.select(i);
    }
  }

  grab(i, direction = 0) {
    if (this.grip || this.result || this.crossing[i] !== null) return false;
    this.lane = i;
    this.grip = { direction, repeat: 180 };
    if (direction) this.nudge();
    return true;
  }

  release() {
    this.grip = null;
  }

  nudge() {
    const step = this.grip.direction * 10;
    const gap = this.gap(this.lane);
    // A small detent, not a lock. Holding past zero keeps winding the reel.
    if (gap && Math.abs(gap) <= 10 && Math.sign(gap) !== Math.sign(step)) {
      this.grip.repeat += 310;
      this.move(this.pull[this.lane] - gap);
    } else {
      this.move(this.pull[this.lane] + step);
    }
  }

  move(offset, detent = 0) {
    if (!this.grip) return;
    const i = this.lane;
    const zero = -Math.round(this.engines[i].gap);
    this.pull[i] = Math.abs(offset - zero) <= detent ? zero : clamp(Math.round(offset), -travel, travel);
    // Dragging through a nose trips the shutter *now*, never in the past.
    if (this.running) this.measure(this.time);
  }

  measure(previous) {
    for (let i = 0; i < 4; i++) {
      if (this.crossing[i] !== null) continue;
      const target = this.heat.duration + this.engines[i].gap + this.pull[i];
      if (this.time < target) continue;
      // All burns end before the earliest possible contact. Solve the exact
      // intersection inside the frame rather than quantizing to a paint.
      this.crossing[i] = Math.round(Math.max(previous, target) - this.heat.duration);
      if (this.lane === i) this.release();
    }
    if (!this.crossing.includes(null)) this.finish(this.spread <= this.heat.limit ? 'tie' : 'miss');
  }

  finish(result) {
    this.result = result;
    this.running = false;
    this.release();
  }

  stretch(dt) {
    const spans = [0, ...this.pull, 0];
    for (let i = 0; i < 5; i++) {
      const engaged = this.grip && (this.lane === i || this.lane === i - 1);
      // The two end runs to the posts are shorter. A slip clutch takes up
      // slack on release while the cam holds each crossing in place.
      const rest = i === 0 || i === 4 ? 290 : 410;
      const extension = Math.hypot(1, (spans[i + 1] - spans[i]) / rest) - 1;
      const drag = (this.pull[this.lane] / 385) ** 2;
      const load = engaged ? Math.max(extension / 0.49, drag) : Math.min(0.27, extension * 0.4);
      this.strain[i] += (load - this.strain[i]) * (1 - Math.exp(-dt / (engaged ? 85 : 160)));
    }
    const peak = this.load;
    if (peak >= 1) {
      this.fatigue += dt * Math.min(1.65, peak) / 1050;
      if (this.fatigue >= 1) {
        this.tear = this.strain[this.lane] === peak ? this.lane : this.lane + 1;
        this.finish('snapped');
      }
    } else {
      this.fatigue = Math.max(0, this.fatigue - dt / 380);
    }
  }

  advance(ms) {
    while (ms > 0 && !this.result) {
      if (!this.running && !this.grip && this.tension < 0.3 && !this.fatigue) break;
      const dt = Math.min(10, ms);
      ms -= dt;
      if (this.running) {
        const previous = this.time;
        this.time += dt;
        this.engines = this.heat.motors.map(m => motor(m, this.time));
        this.measure(previous);
      }
      if (this.result) break;
      if (this.grip?.direction && (this.grip.repeat -= dt) <= 0) {
        this.grip.repeat += 25;
        this.nudge();
      }
      if (!this.result) this.stretch(dt);
    }
    if (this.result) this.after += ms;
  }
}
