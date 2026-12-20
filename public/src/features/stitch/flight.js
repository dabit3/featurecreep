export const Hz = 120;
export const orbit = 1.42;
export const pullTime = 2;
export const tau = 2 * Math.PI;
export const clamp = v => Math.max(0, Math.min(1, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
export const polar = (a, r) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
export const along = (p, v, d) => ({ x: p.x + v.x * d, y: p.y + v.y * d });
const dot = (p, v) => p.x * v.x + p.y * v.y;
const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export function smooth(x) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}

// In planet radii: center of the fault, half-rise of the stitch, radius of its eyes.
const rows = [
  [.032, -.67, .075, .166],
  [-.034, -.34, -.095, .151],
  [-.056, 0, .105, .137],
  [-.05, .34, -.087, .125],
  [.012, .67, .064, .115],
];
export const stitches = rows.length;
export const gapAt = count => .207 - count * .033;

export function seam(index, gap) {
  const [x, y, dy] = rows[index];
  return [{ x: x - .205 - gap, y: y - dy }, { x: x + .205 + gap, y: y + dy }];
}

function makeTarget(index) {
  const final = index === stitches;
  const eyes = final ? [{ x: -.052, y: 0 }] : seam(index, gapAt(index));
  if (index % 2) eyes.reverse();
  const axis = final ? Math.PI - .74 : heading(...eyes);
  const aperture = final ? .177 : rows[index][3];
  const forward = polar(axis, 1);
  const normal = polar(axis + Math.PI / 2, 1);
  const reach = final ? .89 : Math.hypot(.205 + gapAt(index), rows[index][2]) + .125 + index * .055;
  const focus = along(eyes[0], forward, reach);
  // Intersect the two sight lines grazing the first eye with the orbit.
  // The second eye is closer to the focus, so a clear shot threads both.
  function launch(direction) {
    return direction + Math.PI - Math.asin(dot(focus, polar(direction + Math.PI / 2, 1)) / orbit);
  }
  const spread = Math.atan(aperture / reach);
  return {
    index, final, eyes, axis, aperture, forward, normal, focus, reach,
    start: launch(axis - spread), center: launch(axis), end: launch(axis + spread),
  };
}

export const targets = Array.from({ length: stitches + 1 }, (_, i) => makeTarget(i));

export function sight(target, angle) {
  const start = polar(angle, orbit);
  const bearing = heading(start, target.focus);
  const offset = turn(bearing - target.axis);
  const error = Math.abs(offset) >= Math.PI / 2 ? Infinity :
    Math.abs(Math.tan(offset)) * target.reach / target.aperture;
  return { start, bearing, error, hit: error <= 1 + 1e-9 };
}

function trajectory(target, angle) {
  const shot = sight(target, angle);
  const direction = polar(shot.bearing, 1);
  const crossings = target.eyes.map(eye =>
    (dot(eye, target.forward) - dot(shot.start, target.forward)) / dot(direction, target.forward));
  const length = crossings.at(-1) + .23;
  const bend = along(shot.start, direction, length);
  const exit = Math.atan2(shot.start.y, shot.start.x);
  const returnAngle = 2 * shot.bearing - exit + Math.PI + .8;
  return { ...shot, direction, crossings, length, bend, returnAngle, passed: 0 };
}

function swing(p, velocity, angle, t) {
  const end = polar(angle, orbit);
  const tangent = polar(angle + Math.PI / 2, 1.03);
  const t2 = t * t, t3 = t2 * t;
  function coordinate(k) {
    return p[k] + (end[k] - p[k]) * (3 * t2 - 2 * t3) +
      velocity[k] * (t3 - 2 * t2 + t) + tangent[k] * (t3 - t2);
  }
  function slope(k) {
    return (end[k] - p[k]) * 6 * t * (1 - t) +
      velocity[k] * (3 * t2 - 4 * t + 1) + tangent[k] * (3 * t2 - 2 * t);
  }
  return { x: coordinate('x'), y: coordinate('y'), bearing: Math.atan2(slope('y'), slope('x')) };
}

const diveSpeed = 1.97;
const swingTime = .78;
const perfect = .22;

export class Flight {
  constructor(cue = () => {}) {
    this.cue = cue;
    this.time = 0;
    this.holding = false;
    this.misses = 0;
    this.marks = [];
    this.gap = gapAt(0);
    this.phase = 'orbit';
    this.ticks = 0;
    this.angle = targets[0].center - 2.38;
    this.speed = .81;
    this.pose = { ...polar(this.angle, orbit), bearing: this.angle + Math.PI / 2 };
    this.target = targets[0];
    this.locked = false;
    this.centered = false;
    this.ending = null;
  }

  get age() { return this.ticks / Hz; }
  get closed() { return 1 - this.gap / gapAt(0); }
  get clear() { return this.phase === 'pull' && this.ticks >= Hz; }
  get accuracy() {
    const hits = this.marks.reduce((sum, mark) => sum + mark, 0);
    return Math.round(100 * hits / Math.max(1, this.marks.length + this.misses));
  }

  enter(phase) {
    this.phase = phase;
    this.ticks = 0;
    this.holding = false;
    this.locked = false;
    this.centered = false;
  }

  press() {
    if (this.phase === 'pull') {
      this.ending = this.clear ? 'escape' : 'core';
      this.marks.push(1 - this.shot.error * .5);
      this.pullFrom = this.pose;
      this.enter('closing');
      this.cue(this.ending, this.pose);
    } else if (this.phase === 'orbit') {
      this.holding = true;
    }
  }

  cancel() { this.holding = false; }

  release() {
    if (!this.holding) return;
    this.holding = false;
    const delta = turn(this.angle - this.target.center);
    if (Math.abs(delta) > .52) {
      this.miss(delta);
      return;
    }
    this.shot = trajectory(this.target, this.angle);
    this.enter('dive');
    this.cue('dive', this.pose);
  }

  miss(delta) {
    this.misses++;
    this.cue(delta < 0 ? 'early' : 'late', this.pose);
  }

  coast() {
    const delta = turn(this.angle - this.target.center);
    const distance = Math.abs(delta);
    // Ease into the sight line, but accelerate away from a missed window.
    const focus = mix(.36, 1.95, smooth((distance - .4) / (delta < 0 ? .84 : .36)));
    const speed = (.81 + this.target.index * .123) * (this.holding ? focus : 1);
    this.speed += (speed - this.speed) * (this.holding ? .22 : .057);
    this.angle += this.speed / Hz;
    const aim = sight(this.target, this.angle);
    const tangent = this.angle + Math.PI / 2;
    const bank = smooth((.92 - distance) / .4);
    this.pose = { ...aim.start, bearing: tangent + bank * turn(aim.bearing - tangent) };
    if (!this.locked && aim.hit) this.cue('lock', this.pose);
    this.locked = aim.hit;
    this.centered = aim.error < perfect;
  }

  rejoin() {
    this.angle = this.shot.returnAngle;
    this.target = targets[this.marks.length];
    this.speed = 1.03 / (swingTime * orbit);
    this.enter('orbit');
  }

  dive() {
    const s = this.shot;
    const d = this.age * diveSpeed;
    if (d < s.length) {
      this.pose = { ...along(s.start, s.direction, d), bearing: s.bearing };
      if (d >= s.crossings[s.passed]) {
        if (s.hit) this.cue('eye', this.target.eyes[s.passed]);
        s.passed++;
        if (s.hit && this.target.final) {
          this.through = along(s.start, s.direction, s.crossings[0]);
          const b = dot(this.through, s.direction);
          const radius2 = dot(this.through, this.through);
          const distance = Math.sqrt(1 - radius2 + b * b) - b;
          this.surface = along(this.through, s.direction, distance);
          this.enter('pull');
          this.cue('threaded', this.pose);
        }
      }
      return;
    }
    if (!s.settled) {
      s.settled = true;
      if (s.hit) {
        this.marks.push(1 - s.error * .5);
        this.cue(s.error < perfect ? 'perfect' : 'stitch', this.target.eyes[1]);
      } else {
        this.miss(turn(this.angle - this.target.center));
      }
    }
    const t = clamp((this.age - s.length / diveSpeed) / swingTime);
    this.pose = swing(s.bend, polar(s.bearing, diveSpeed * swingTime), s.returnAngle, t);
    if (s.hit) this.gap = mix(gapAt(this.target.index), gapAt(this.marks.length), smooth(t * 1.45));
    if (t >= 1) this.rejoin();
  }

  pull() {
    const s = this.shot;
    if (!this.clear) {
      this.pose = {
        x: mix(this.through.x, this.surface.x, this.age),
        y: mix(this.through.y, this.surface.y, this.age),
        bearing: s.bearing,
      };
      return;
    }
    if (this.ticks === Hz) this.cue('clear', this.pose);
    this.pose = swing(this.surface, s.direction, s.returnAngle, this.age - 1);
    if (this.age >= pullTime) {
      this.misses++;
      this.cue('slip', this.pose);
      this.rejoin();
    }
  }

  close() {
    const t = smooth(this.age / 1.25);
    this.gap = gapAt(stitches) * (1 - t);
    const p = this.pullFrom;
    if (this.ending === 'core') {
      this.pose = { x: p.x * (1 - t), y: p.y * (1 - t), bearing: p.bearing + t * Math.PI };
    } else {
      this.pose = swing(p, polar(p.bearing, 1.2), this.shot.returnAngle + 1.48, t);
    }
    if (this.age >= 2) {
      this.enter('won');
      this.cue('saved', this.pose);
    }
  }

  step() {
    this.time += 1 / Hz;
    this.ticks++;
    if (this.phase === 'orbit') this.coast();
    else if (this.phase === 'dive') this.dive();
    else if (this.phase === 'pull') this.pull();
    else if (this.phase === 'closing') this.close();
  }
}
