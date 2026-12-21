export const sites = [
  { name: 'Blush Basin', start: -13, wind: 0, travel: 0, fuel: 8 },
  { name: 'Whisper Pass', start: 16, wind: 2.6, travel: 0, fuel: 7 },
  { name: 'Wandering Isle', start: -14, wind: 1.3, travel: 6, fuel: 6 },
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function smooth(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

export const height = 72;
export const limit = { offset: 3.5, sink: 3, drift: 2.8 };
const step = 1 / 120;
const braking = 5.4;
const gravity = 1.48;
const idle = 1.65;

// The sight and the renderer use the same projection, even while the terrain
// fills the windscreen. The mirrors use a separate, stabilized optical path.
export function project(flight, w, h) {
  const tall = w / h < .86;
  const scale = Math.min(w, h);
  const approach = 1 - flight.altitude / height;
  const ground = smooth(.40, .59, approach);
  const x = w * (.5 + (.5 - flight.eye.x) * .09);
  const y = h * ((tall ? .343 : .41) + (.45 - flight.eye.y) * .055);
  const zoom = 1 + 2.6 * smooth(.32, .6, approach);
  const orbitRadius = tall ? Math.min(w * .26, h * .137) : scale * .23;
  const radius = orbitRadius * zoom / (1 - .94 * approach);
  const padWidth = scale * (.069 + .35 * approach ** 2);
  const shift = clamp(-flight.offset * padWidth / 11, -w * .40, w * .40);
  return {
    tall, ground, approach, radius, x, y,
    globeX: x - flight.x * scale * .0013,
    globeY: y + scale * (.13 * ground - .027),
    padX: x + shift, padY: y + scale * (.095 - .025 * ground),
    padWidth,
  };
}

export function focus(flight, w, h) {
  const view = project(flight, w, h);
  const x = flight.eye.x * w;
  const y = flight.eye.y * h;
  const cone = Math.min(w, h) * .034;
  const margin = flight.hidden === 'pad' ? 4 : 0;
  const onPad = Math.hypot((x - view.padX) / (view.padWidth * .5 + cone + margin),
    (y - view.padY) / (view.padWidth * .24 + cone + margin)) < 1;
  if (onPad) return 'pad';
  const pupil = Math.min(view.radius * .93, Math.min(w, h) * .26);
  const inSight = Math.hypot(x - view.globeX, y - view.globeY) < pupil;
  if (inSight || Math.hypot(x - w * .5, y - h * .45) < cone * 2) return 'planet';
  return '';
}

export class Flight {
  constructor(level = 0) {
    this.level = level;
    this.site = sites[level];
    this.phase = 'orbit';
    this.eye = { x: .5, y: .35 };
    this.hidden = 'planet';
    this.altitude = height;
    this.x = this.site.start;
    this.sink = 0;
    this.vx = 0;
    this.bank = 0;
    this.fuel = this.site.fuel;
    this.burning = false;
    this.elapsed = 0;
    this.carry = 0;
  }

  get target() { return this.site.travel * Math.sin(this.elapsed * .67); }
  get offset() { return this.x - this.target; }
  get drift() { return this.vx - this.site.travel * .67 * Math.cos(this.elapsed * .67); }
  get aligned() { return Math.abs(this.offset) <= limit.offset; }
  get steady() { return Math.abs(this.drift) <= limit.drift; }
  get wind() { return this.site.wind * (.58 + .42 * Math.sin(this.elapsed * .92)); }
  get active() { return this.phase === 'orbit' || this.phase === 'flight'; }

  get brakeNow() {
    const time = Math.max(0, this.sink - idle) / braking;
    const distance = (this.sink + idle) * .5 * time;
    return this.altitude <= distance + Math.max(0, this.fuel - time - .65) * idle;
  }

  gaze(x, y, w, h, mirror = false) {
    if (!this.active) return;
    this.eye = { x: clamp(x / w, 0, 1), y: clamp(y / h, 0, 1), mirror };
    this.hidden = mirror ? '' : focus(this, w, h);
  }

  advance(seconds, steer, brake, w, h) {
    if (!this.active) return;
    if (!this.eye.mirror) this.hidden = focus(this, w, h);
    if (this.phase === 'orbit') {
      if (this.hidden || !(steer || brake)) return;
      this.phase = 'flight';
      this.sink = 2.6;
    }
    this.carry += seconds;
    while (this.carry + 1e-10 >= step && this.phase === 'flight') {
      this.carry -= step;
      this.integrate(steer, brake, w, h);
    }
  }

  integrate(steer, brake, w, h) {
    this.elapsed += step;
    this.burning = brake && this.fuel > 0;
    if (this.burning) this.fuel = Math.max(0, this.fuel - step);
    // Retro governor: a sustained burn slows to a crawl, never reverses.
    this.sink = this.burning ? Math.max(idle, this.sink - braking * step)
      : Math.min(8.8, this.sink + gravity * step);
    this.altitude = Math.max(0, this.altitude - this.sink * step);
    const drag = steer ? 1.6 : 3.7;
    this.vx += (steer * 11.4 + this.wind - drag * this.vx) * step;
    this.x += this.vx * step;
    if (Math.abs(this.x) > 32) {
      this.x = Math.sign(this.x) * 32;
      this.vx = 0;
    }
    this.bank += ((steer * .14 + this.vx * .012) - this.bank) * 7 * step;
    if (!this.eye.mirror) this.hidden = focus(this, w, h);
    if (!this.altitude) {
      this.burning = false;
      if (this.hidden) this.phase = 'vanished';
      else if (!this.aligned) this.phase = 'missed';
      else if (this.sink > limit.sink || !this.steady) this.phase = 'crashed';
      else this.phase = 'landed';
    }
  }
}
