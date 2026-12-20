// Optical cross-section, in units of the field width. The receiver is on
// the near side of the limb, so it travels on a slightly smaller circle.
export const planet = { x: .5, y: 1.68, radius: 1.30, coast: 1.25 };
export const sun = { x: .025, y: .46 };
export const orbits = [
  { name: 'First light', duration: 22, tolerance: .057, wind: 0 },
  { name: 'Retrograde', duration: 18, tolerance: .049, wind: .032 },
  { name: 'Solar wind', duration: 16, tolerance: .042, wind: .064 },
];
export const exposure = 8;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const coastY = x => planet.y - Math.sqrt(planet.coast ** 2 - (x - planet.x) ** 2);
const span = .27;
const edge = Math.asin(span / planet.coast);
const step = 1 / 120;

function visibleSun(p) {
  const dx = p.x - sun.x;
  const dy = p.y - sun.y;
  const u = clamp(((planet.x - sun.x) * dx + (planet.y - sun.y) * dy) / (dx * dx + dy * dy));
  const clearance = Math.hypot(sun.x + u * dx - planet.x, sun.y + u * dy - planet.y) - planet.radius;
  return clamp(clearance / .009);
}

// Reflect the incident ray about the mirror normal, then take the first
// intersection with the receiver's orbit. No city coordinates are involved.
export function reflect(p, normal) {
  const angle = 2 * normal - Math.atan2(sun.y - p.y, sun.x - p.x);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const x = planet.x - p.x;
  const y = planet.y - p.y;
  const along = x * dx + y * dy;
  const cross = x * dy - y * dx;
  const distance = along - Math.sqrt(planet.coast ** 2 - cross ** 2);
  return { x: p.x + dx * distance, y: p.y + dy * distance };
}

function gimbal(p, aim) {
  const source = Math.atan2(sun.y - p.y, sun.x - p.x);
  const returnRay = Math.atan2(coastY(aim) - p.y, aim - p.x);
  return (source + returnRay) * .5;
}

function axis(position) {
  return { position, speed: 0 };
}

function pull(a, goal, spring, damping, limit) {
  a.speed = clamp(a.speed + ((goal - a.position) * spring - damping * a.speed) * step, -limit, limit);
  a.position += a.speed * step;
}

export class Flight {
  constructor(index = 0) {
    this.index = index;
    this.orbit = orbits[index];
    this.phase = 'lift';
    this.time = 0;
    this.elapsed = 0;
    this.remainder = 0;
    this.hoist = 0;
    this.aim = index === 1 ? .37 : .69;
    this.ship = { x: axis(this.aim), lift: axis(0) };
    this.load = { x: axis(this.aim), lift: axis(0) };
    this.steering = 0;
    this.city = { x: planet.x + (index === 1 ? span : -span) };
    this.city.y = coastY(this.city.x);
    this.charge = 0;
    this.locked = false;
    this.streak = 0;
    this.longest = 0;
    this.away = 0;
    this.updateOptics();
  }

  get finished() { return this.phase === 'dawn' || this.phase === 'miss'; }
  get progress() { return this.charge / exposure; }
  get remaining() { return this.orbit.duration - this.elapsed; }

  advance(dt, turn = 0, thrust = false) {
    this.remainder += dt;
    while (this.remainder + 1e-10 >= step && !this.finished) {
      this.remainder -= step;
      this.time += step;
      if (this.phase === 'lift') {
        if (thrust) this.hoist = clamp(this.hoist + step * .85);
        if (this.hoist >= .86) this.hoist = 1;
      } else {
        // Short taps trim the bearing. Gear down near the target so a
        // full-speed approach doesn't sling the payload past the city.
        if (Math.sign(this.steering) !== turn) this.steering = 0;
        this.steering += turn * step;
        const distance = Math.abs(this.aim - this.city.x);
        const speed = .12 + .34 * Math.min(clamp((Math.abs(this.steering) - .12) * 3), clamp((distance - .055) * 7));
        this.aim = clamp(this.aim + turn * speed * step, .10, .90);
      }

      // The tow point follows a thrust-limited pilot command. A lighter
      // damper on the sling lets the payload trail, then swing past it.
      pull(this.ship.lift, this.hoist, 330, 35, 1.18);
      pull(this.load.lift, this.ship.lift.position, 104, 13, 1.37);
      pull(this.ship.x, this.aim, 710, 51, .78);
      pull(this.load.x, this.ship.x.position, 170, 18, .85);
      this.updateOptics();

      if (this.phase === 'lift') {
        if (this.load.lift.position >= .92 && this.sunlight > .97) this.phase = 'track';
      } else {
        this.track();
      }
    }
  }

  updateOptics() {
    const x = this.load.x.position;
    this.mirror = {
      x: .5 + (x - .5) * .62,
      y: .352 - this.load.lift.position * .18 + .15 * (x - .5) ** 2,
    };
    this.sunlight = visibleSun(this.mirror);
    const t = this.elapsed;
    const gust = this.orbit.wind * (.7 * Math.sin(1.83 * t) + .3 * Math.sin(3.6 * t));
    const normal = gimbal(this.mirror, x) + gust;
    this.normal = this.normal === undefined ? normal : this.normal + (normal - this.normal) * 22 * step;
    this.beam = reflect(this.mirror, this.normal);
  }

  track() {
    this.elapsed = Math.min(this.elapsed + step, this.orbit.duration);
    const angle = edge * (this.elapsed / this.orbit.duration * 2 - 1) * (this.index === 1 ? -1 : 1);
    this.city.x = planet.x + Math.sin(angle) * planet.coast;
    this.city.y = planet.y - Math.cos(angle) * planet.coast;
    this.locked = Math.abs(this.city.x - this.beam.x) <= this.orbit.tolerance;
    if (this.locked) {
      this.streak += step;
      this.longest = Math.max(this.streak, this.longest);
      this.away = 0;
      this.charge += step;
      if (this.charge >= exposure - 1e-9) {
        this.charge = exposure;
        this.phase = 'dawn';
      }
    } else {
      this.streak = 0;
      this.away += step;
      if (this.away > .45) {
        const banked = Math.floor(this.progress * 3 + 1e-9) * exposure / 3;
        this.charge = Math.max(banked, this.charge - step * .5);
      }
    }
    if (!this.remaining && this.phase !== 'dawn') this.phase = 'miss';
  }
}
