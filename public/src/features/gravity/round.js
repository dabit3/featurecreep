export const planets = [
  { id: 'vesper', name: 'Vesper', terrain: 'sod', climate: 'Alpine pastures', gravity: 19, drift: 1, target: 1000 },
  { id: 'ember', name: 'Ember', terrain: 'sand', climate: 'Red canyons', gravity: 28, drift: 1.55, target: 1500 },
  { id: 'tide', name: 'Tide', terrain: 'snow', climate: 'Ice fields', gravity: 13, drift: 2.1, target: 2000 },
];

export const ceiling = 17;
export const circuit = 168;
export const lift = 3;
export const dawn = 50;
export const drop = 60;
export const recharge = 4;
export const reach = 4.8;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const across = (x, origin) => x - origin - Math.round((x - origin) / circuit) * circuit;

export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Time is in local minutes since midnight. Linger at the bell and at 8:59.
export function localMinute(t) {
  if (t < lift) return 16 * 60 + 45 + Math.floor(t * 5);
  if (t < lift + 1) return 17 * 60;
  if (t < dawn) return (17 * 60 + Math.floor(870 * (t - lift - 1) / (dawn - lift - 1))) % 1440;
  if (t >= drop) return 9 * 60;
  return 450 + Math.min(89, Math.floor(89 * (t - dawn) / (drop - 1.5 - dawn)));
}

export function clock(t) {
  const minutes = localMinute(t);
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

const sizes = { cow: 2.8, truck: 4.6, lake: 11, tractor: 3.2, hay: 1.4, milk: 0.55 };
const pasture = [
  // Type, position along the circuit, float height.
  ['cow', 2, 7], ['milk', 5, 10], ['truck', 9, 13], ['hay', 12, 4], ['lake', 20, 8],
  ['tractor', 29, 14], ['cow', 35, 6], ['hay', 38, 9], ['truck', 44, 10],
  ['cow', 50, 15], ['lake', 58, 5], ['milk', 65, 12], ['tractor', 70, 7],
  ['cow', 75, 11], ['truck', 82, 5], ['hay', 86, 12], ['lake', 94, 12],
  ['cow', 102, 4], ['tractor', 106, 10], ['milk', 110, 7], ['truck', 114, 14],
  ['cow', 120, 7], ['lake', 130, 9], ['hay', 138, 13], ['tractor', 143, 6],
  ['cow', 148, 12], ['milk', 152, 10], ['truck', 157, 5], ['hay', 162, 9],
];

function newLoot() {
  const loot = [];
  // An undulating trail leads from the field into a richer upper current.
  for (let i = 0; i < 72; i++) {
    const x = circuit * i / 72;
    const path = x * Math.PI * 2 / circuit;
    loot.push({ x, y: 6.2 - 3.7 * Math.cos(7 * path) + 1.25 * Math.sin(4 * path), value: 10 });
    if (i % 6 < 3) loot.push({ x, y: 14.8 - 1.7 * Math.cos(6 * path), value: 40 });
    if (i % 12 === 4) loot.push({ x, y: 1, value: 5, ground: true });
  }
  return loot;
}

export class Round {
  constructor(planet) {
    this.planet = planet;
    this.t = this.x = this.y = this.vx = this.vy = 0;
    this.facing = 1;
    this.score = this.chain = this.longest = this.cooldown = 0;
    this.lastCatch = -Infinity;
    this.phase = 'day';
    this.events = [];
    this.loot = newLoot();
    this.bodies = pasture.map(([kind, x, altitude], i) => ({
      kind, x, y: 0, tilt: 0, home: x, width: sizes[kind], altitude, seed: 3.9 * i,
      radius: kind === 'milk' || kind === 'hay' ? 0 : sizes[kind] * 0.46,
    }));
  }

  get airborne() { return this.phase === 'night' || this.phase === 'dawn'; }
  get multiplier() { return Math.min(4, 1 + Math.floor(this.chain / 4)); }
  get hazard() {
    return this.bodies.find(body => body.radius && body.y > this.y &&
      Math.abs(across(body.x, this.x)) < body.radius);
  }

  step(seconds, input) {
    // Split long frames, including at the exact instant gravity changes.
    while (seconds > 0 && this.phase !== 'over') {
      const boundary = { day: lift, night: dawn, dawn: drop, fall: drop + 2.4 }[this.phase];
      const dt = Math.min(seconds, 1 / 60, boundary - this.t);
      this.t += dt;
      seconds -= dt;
      this.move(dt, input);
      this.float(dt);
      if (this.phase !== 'fall') this.collect(dt, input);
      if (this.t >= boundary) this.transition();
    }
  }

  transition() {
    if (this.phase === 'day') {
      this.phase = 'night';
      this.vy = 5;
    } else if (this.phase === 'night') {
      this.phase = 'dawn';
      for (const body of this.bodies) {
        if (body.kind === 'cow') this.loot.push({ x: body.x, y: 1.4, value: 150, risky: true });
      }
    } else if (this.phase === 'dawn') {
      this.phase = 'fall';
      this.hit = this.hazard?.kind;
      this.landed = this.y < 0.15;
      this.adjustment = this.hit ? -Math.ceil(this.score / 2) : this.landed ? 250 : 0;
      this.vx = this.vy = 0;
      this.loot.length = 0;
      for (const body of this.bodies) body.vy = 0;
    } else {
      this.phase = 'over';
      this.score += this.adjustment;
    }
    this.events.push({ type: this.phase });
  }

  move(dt, { x, y }) {
    if (this.phase === 'fall') {
      this.vy -= this.planet.gravity * dt;
    } else {
      const speed = (this.airborne ? 8.8 : 5) / Math.max(1, Math.hypot(x, y));
      const response = 1 - Math.exp(-dt * 10);
      this.vx += (x * speed - this.vx) * response;
      if (this.airborne) {
        const release = smooth(lift + 2.3, lift, this.t);
        const rise = y === 0 ? 2.8 * release : 0;
        this.vy += (y * speed + rise - this.vy) * response;
      }
      if (Math.abs(x) > 0.1) this.facing = Math.sign(x);
    }
    this.x += dt * this.vx;
    this.y = clamp(this.y + dt * this.vy, 0, ceiling);
    if (!this.y || this.y === ceiling) this.vy = 0;
  }

  float(dt) {
    if (this.phase === 'day') return;
    const time = this.t - lift;
    for (const b of this.bodies) {
      if (this.phase === 'fall') {
        if (!b.y) continue;
        b.vy -= this.planet.gravity * dt;
        b.y = Math.max(0, b.y + b.vy * dt);
        b.tilt *= Math.exp(-dt * 4);
        if (b.y === 0) {
          b.tilt = 0;
          this.events.push({ type: 'impact', body: b });
        }
      } else {
        const rise = smooth(0, 2.4 + b.altitude * 0.22, time);
        const wave = b.seed + time * 0.42;
        // Lock the drop lanes at dawn while the objects keep bobbing.
        b.x = b.home + rise * Math.sin(Math.min(time, dawn - lift) * 0.24 + b.seed) * 1.8 * this.planet.drift;
        b.y = rise * (b.altitude + Math.sin(wave) * 0.75);
        b.tilt = rise * Math.sin(wave * 0.8) * (b.kind === 'lake' ? 0.045 : 0.25);
      }
    }
  }

  collect(dt, input) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const pulse = input.pulse && this.airborne && !this.cooldown;
    if (pulse) {
      this.cooldown = recharge;
      this.events.push({ type: 'pulse', x: this.x, y: this.y + 0.9 });
    }
    if (this.t - this.lastCatch > 2.1) this.chain = 0;
    for (const gem of this.loot) {
      if (gem.ground) {
        gem.height = 1;
      } else {
        if (!this.airborne) continue;
        const bob = Math.sin(gem.x + this.t * 1.55) * 0.3;
        const current = (this.planet.drift - 1) * Math.sin(0.2 * gem.x + this.t * 0.65);
        if (!gem.risky && this.t < lift + 0.1 * gem.y) continue;
        gem.height = gem.risky ? gem.y + bob
          : Math.max(1, 1 + (gem.y - 1 + bob + current) * smooth(lift, lift + 0.45 * gem.y, this.t));
      }
      if (gem.until > this.t) continue;
      const distance = Math.hypot(across(gem.x, this.x), gem.height - this.y - 0.9);
      if (distance > (pulse ? reach : 1.2)) continue;
      this.chain++;
      this.longest = Math.max(this.longest, this.chain);
      const points = gem.value * this.multiplier;
      this.score += points;
      this.lastCatch = this.t;
      gem.until = gem.risky ? Infinity : this.t + 9;
      this.events.push({ type: 'catch', x: gem.x, y: gem.height, value: gem.value, points, pulse });
    }
  }
}
