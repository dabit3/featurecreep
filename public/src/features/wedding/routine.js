export const DANCE = 32;
export const TOSS = 3.5;
export const SAIL_TIME = 3;
export const SUN_LIMIT = 3;
export const GUESTS = 40;
export const landing = { x: 1.55, y: 0.32 };
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
export const mix = (a, b, u) => a + (b - a) * u;
export function ease(n) {
  const u = clamp(n, 0, 1);
  return u * u * (3 - 2 * u);
}

// Coordinates are measured in hull radii, along and across the dance floor.
// One routine rotates to fit a portrait screen without changing the challenge.
const steps = [
  [1.5, 0, 0], [4, 1.68, -.47], [6.5, .16, .66], [9, -1.73, .1],
  [11, -.7, -.67], [13, 1.06, .12], [14.5, 1.8, .64], [17, -.97, .32],
  [18.5, -1.64, -.48], [21, -.2, 0], [23.5, .22, 0], [25, 1.42, -.6],
  [27.5, -1.64, .58], [29.5, .63, .3], [DANCE, -1.06, -.26],
];

export function danceCenter(time) {
  let i = 1;
  while (i < steps.length - 1 && time > steps[i][0]) i++;
  const [start, ax, ay] = steps[i - 1];
  const [end, bx, by] = steps[i];
  const t = clamp((time - start) / (end - start), 0, 1);
  const bow = Math.sin(t * Math.PI) ** 2 * .18 * (i % 2 ? 1 : -1);
  return { x: mix(ax, bx, ease(t)), y: mix(ay, by, ease(t)) + bow };
}

function dancers() {
  const guests = [];
  for (const [count, distance, speed] of [[2, .132, .84], [7, .325, -.55], [13, .55, .38], [18, .77, -.27]]) {
    for (let i = 0; i < count; i++) {
      guests.push({
        id: guests.length, distance, speed, angle: i * 2 * Math.PI / count,
        heat: 0, shaded: true,
      });
    }
  }
  return guests;
}

function position(guests, time, center) {
  const fan = ease((time - 21) / .6) * ease((23.6 - time) / .6);
  for (const g of guests) {
    const angle = g.angle + time * g.speed + .07 * Math.sin(time * Math.PI);
    const step = .026 * Math.sin(time * Math.PI * 2 + g.angle * 2);
    const distance = (g.distance + step) * (1 + fan * .84);
    g.x = center.x + Math.cos(angle) * distance;
    g.y = center.y + Math.sin(angle) * distance;
  }
}

export class Wedding {
  time = 0;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  target = null;
  guests = dancers();
  center = danceCenter(0);
  shaded = GUESTS;
  heat = 0;
  protectedSeconds = 0;
  streak = 0;
  longest = 0;
  sailsAt = null;
  result = null;

  constructor() {
    position(this.guests, 0, this.center);
  }

  get tossing() { return this.time >= DANCE; }
  get coversLanding() { return this.covers(landing); }
  get sailsLeft() {
    const left = this.sailsAt === null ? 0 : this.sailsAt + SAIL_TIME - this.time;
    return left > 1e-9 ? left : 0;
  }
  get radius() { return this.sailsLeft > 0 ? Math.sqrt(3) : 1; }
  get score() { return Math.round(this.protectedSeconds * 250) + (this.result === 'caught' ? 2000 : 0); }

  unfurl() {
    if (this.result || this.sailsAt !== null) return false;
    this.sailsAt = this.time;
    return true;
  }

  aim(x, y) {
    this.target = { x: clamp(x, -2.25, 2.25), y: clamp(y, -.96, .96) };
  }

  step(seconds, dx = 0, dy = 0) {
    // Bound the sample spacing even on a slow frame; never jump over a guest.
    while (seconds > 1e-9 && !this.result) {
      const boundary = this.tossing ? DANCE + TOSS : DANCE;
      const dt = Math.min(1 / 90, seconds, boundary - this.time);
      this.fly(dt, dx, dy);
      const dancing = !this.tossing;
      this.time += dt;
      if (boundary - this.time < 1e-9) this.time = boundary;
      if (dancing) this.shade(dt);
      if (this.time >= DANCE + TOSS) {
        this.result = this.coversLanding ? 'caught' : 'missed';
      }
      seconds -= dt;
    }
  }

  covers(point) {
    return (this.x - point.x) ** 2 + (this.y - point.y) ** 2 <= this.radius ** 2;
  }

  fly(dt, dx, dy) {
    const speed = 3 / (Math.hypot(dx, dy) || 1);
    if (dx || dy) this.target = null;
    let vx = dx * speed;
    let vy = dy * speed;
    if (this.target) {
      const x = this.target.x - this.x;
      const y = this.target.y - this.y;
      const gain = Math.min(20, 6 / (Math.hypot(x, y) || 1));
      vx = x * gain;
      vy = y * gain;
    }
    const inertia = 1 - Math.exp(-dt * (this.target ? 32 : 20));
    this.vx = mix(this.vx, vx, inertia);
    this.vy = mix(this.vy, vy, inertia);
    this.x = clamp(this.x + this.vx * dt, -2.25, 2.25);
    this.y = clamp(this.y + this.vy * dt, -.96, .96);
  }

  shade(dt) {
    this.center = danceCenter(this.time);
    position(this.guests, this.time, this.center);
    this.shaded = 0;
    this.heat = 0;
    for (const guest of this.guests) {
      guest.shaded = this.covers(guest);
      if (guest.shaded) this.shaded++;
      guest.heat = clamp(guest.heat + dt * (guest.shaded ? -2 : 1), 0, SUN_LIMIT);
      this.heat = Math.max(this.heat, guest.heat);
    }
    this.streak = this.shaded === GUESTS ? this.streak + dt : 0;
    this.longest = Math.max(this.longest, this.streak);
    this.protectedSeconds += dt * this.shaded / GUESTS;
    if (this.heat >= SUN_LIMIT) this.result = 'sun';
  }
}
