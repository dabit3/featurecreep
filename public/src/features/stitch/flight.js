import { planets } from './planets.js';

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

export const stitches = planets[0].rows.length;
export const gapAt = (count, total = stitches) => .207 - .165 * count / total;

export function seam(index, gap, planet = planets[0]) {
  const [x, y, dy] = planet.rows[index];
  return [{ x: x - .205 - gap, y: y - dy }, { x: x + .205 + gap, y: y + dy }];
}

function makeTarget(planet, level, index) {
  const total = planet.rows.length;
  const final = index === total;
  const gap = gapAt(index, total);
  const eyes = final ? [{ x: -.052, y: 0 }] : seam(index, gap, planet);
  if (index % 2) eyes.reverse();
  const axis = final ? Math.PI - .74 : heading(...eyes);
  const progress = index / (total - 1);
  const radius = final ? .177 : level === 0 ? [.166, .151, .137, .125, .115][index] : mix(.166, .115, progress);
  const aperture = radius * (1 - .022 * level);
  const forward = polar(axis, 1);
  const reach = final ? .89 : Math.hypot(.205 + gap, planet.rows[index][2]) + .125 + progress * .22;
  const focus = along(eyes[0], forward, reach);
  // Intersect the two sight lines grazing the first eye with the orbit.
  // The second eye is closer to the focus, so a clear shot threads both.
  function launch(direction) {
    return direction + Math.PI - Math.asin(dot(focus, polar(direction + Math.PI / 2, 1)) / orbit);
  }
  const spread = Math.atan(aperture / reach);
  return {
    index, final, eyes, axis, aperture, forward, focus, reach,
    start: launch(axis - spread), center: launch(axis), end: launch(axis + spread),
  };
}

const routes = planets.map((planet, level) =>
  Array.from({ length: planet.rows.length + 1 }, (_, i) => makeTarget(planet, level, i)));
export const targets = routes[0];

function orbitDirection(planet, index) {
  return planet.course === 'reverse' || (planet.course === 'alternate' && index % 2) ? -1 : 1;
}

export const windStart = 1.65;
export const windEnd = .24;

export function sight(target, angle) {
  const start = polar(angle, orbit);
  const bearing = heading(start, target.focus);
  const offset = turn(bearing - target.axis);
  const error = Math.abs(offset) >= Math.PI / 2 ? Infinity :
    Math.abs(Math.tan(offset)) * target.reach / target.aperture;
  return { start, bearing, error, hit: error <= 1 + 1e-9 };
}

function trajectory(target, angle, planet, route) {
  const shot = sight(target, angle);
  const direction = polar(shot.bearing, 1);
  const crossings = target.eyes.map(eye =>
    (dot(eye, target.forward) - dot(shot.start, target.forward)) / dot(direction, target.forward));
  const length = crossings.at(-1) + .23;
  const bend = along(shot.start, direction, length);
  const exit = Math.atan2(shot.start.y, shot.start.x);
  const next = target.index + (shot.hit && !target.final ? 1 : 0);
  const sense = orbitDirection(planet, next);
  const center = route[next].center;
  let returnAngle = 2 * shot.bearing - exit + Math.PI + sense * .8;
  // Carry the swing beyond the gate rather than re-entering on top of it.
  if (Math.abs(turn(returnAngle - center)) < .95) returnAngle = center + sense * .95;
  return { ...shot, direction, crossings, length, bend, returnAngle, sense, passed: 0 };
}

function swing(p, velocity, angle, t, sense) {
  const end = polar(angle, orbit);
  const tangent = polar(angle + sense * Math.PI / 2, 1.03);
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
  constructor(cue = () => {}, level = 0) {
    this.cue = cue;
    this.level = level;
    this.planet = planets[level];
    this.stitches = this.planet.rows.length;
    this.roll = this.planet.tilt;
    this.tideTime = 0;
    this.time = 0;
    this.holding = false;
    this.misses = 0;
    this.marks = [];
    this.gap = gapAt(0);
    this.phase = 'orbit';
    this.ticks = 0;
    this.target = routes[level][0];
    this.angle = this.target.center - this.sense * 2.38;
    this.speed = this.pace;
    this.pose = { ...polar(this.angle, orbit), bearing: this.angle + this.sense * Math.PI / 2 };
    this.locked = false;
    this.centered = false;
    this.ending = null;
  }

  get age() { return this.ticks / Hz; }
  get sense() { return orbitDirection(this.planet, this.target.index); }
  get pace() { return .81 + this.level * .071 + .615 * this.target.index / this.stitches; }
  get closed() { return 1 - this.gap / gapAt(0); }
  get clear() { return this.phase === 'pull' && this.ticks >= Hz; }
  // Red hazards eat into the physical sight line, but never cover the diamond.
  // Drawing, locking and releasing all use the same interval.
  get arc() {
    const { guard } = this.planet;
    if (!guard) return this.target;
    const { start, center, end, index } = this.target;
    const wave = Math.sin(this.age * (2.8 + this.level * .23) + index);
    const bite = guard === 'edge' ? index % 2 : .5 + .5 * wave;
    const depth = guard === 'edge' ? .30 : .42;
    const left = guard === 'pulse' ? Math.min(.14 + .18 * bite, 1 - .26 / (end - start)) : depth * bite;
    const right = guard === 'pulse' ? left : depth * (1 - bite);
    return { start: mix(start, center, left), end: mix(end, center, right) };
  }

  get blocked() {
    if (!this.planet.guard) return false;
    const { start, end } = this.arc;
    const a = this.target.center + turn(this.angle - this.target.center);
    return (a >= this.target.start && a < start) || (a <= this.target.end && a > end);
  }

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
    if (this.blocked) {
      this.misses++;
      this.cue('burn', this.pose);
      return;
    }
    const delta = this.sense * turn(this.angle - this.target.center);
    if (Math.abs(delta) > .52) {
      this.miss(delta);
      return;
    }
    this.shot = trajectory(this.target, this.angle, this.planet, routes[this.level]);
    this.enter('dive');
    this.cue('dive', this.pose);
  }

  miss(delta) {
    this.misses++;
    this.cue(delta < 0 ? 'early' : 'late', this.pose);
  }

  coast() {
    const delta = this.sense * turn(this.angle - this.target.center);
    const distance = Math.abs(delta);
    // Ease into the sight line, but accelerate away from a missed window.
    const focus = mix(.36 + .01 * this.level, 1.95, smooth((distance - .4) / (delta < 0 ? .84 : .36)));
    const gust = (this.planet.wind ?? 0) * smooth((windStart + delta) / .5) * smooth((-delta - windEnd) / .5);
    const speed = this.pace * (this.holding ? focus : 1) * (1 + gust);
    this.speed += (speed - this.speed) * (this.holding ? .22 : .057);
    this.angle += this.sense * this.speed / Hz;
    if (this.planet.tide) {
      // Planet-local coordinates: carry the orbiting ship past the moving rift.
      this.tideTime += 1 / Hz;
      const roll = this.planet.tilt + this.planet.tide * Math.sin(this.tideTime * 1.2);
      this.angle -= roll - this.roll;
      this.roll = roll;
    }
    const aim = sight(this.target, this.angle);
    const tangent = this.angle + this.sense * Math.PI / 2;
    const bank = smooth((.92 - distance) / .4);
    this.pose = { ...aim.start, bearing: tangent + bank * turn(aim.bearing - tangent) };
    const locked = aim.hit && !this.blocked;
    if (!this.locked && locked) this.cue('lock', this.pose);
    this.locked = locked;
    this.centered = aim.error < perfect;
  }

  rejoin() {
    this.angle = this.shot.returnAngle;
    this.target = routes[this.level][this.marks.length];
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
        this.miss(this.sense * turn(this.angle - this.target.center));
      }
    }
    const t = clamp((this.age - s.length / diveSpeed) / swingTime);
    this.pose = swing(s.bend, polar(s.bearing, diveSpeed * swingTime), s.returnAngle, t, s.sense);
    if (s.hit) this.gap = mix(gapAt(this.target.index, this.stitches), gapAt(this.marks.length, this.stitches), smooth(t * 1.45));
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
    this.pose = swing(this.surface, s.direction, s.returnAngle, this.age - 1, s.sense);
    if (this.age >= pullTime) {
      this.misses++;
      this.cue('slip', this.pose);
      this.rejoin();
    }
  }

  close() {
    const t = smooth(this.age / 1.25);
    this.gap = gapAt(this.stitches, this.stitches) * (1 - t);
    const p = this.pullFrom;
    if (this.ending === 'core') {
      this.pose = { x: p.x * (1 - t), y: p.y * (1 - t), bearing: p.bearing + t * Math.PI };
    } else {
      this.pose = swing(p, polar(p.bearing, 1.2), this.shot.returnAngle + this.sense * 1.48, t, this.sense);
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
