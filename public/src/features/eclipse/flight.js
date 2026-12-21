export const LOCK = 5;
export const SPEED = 144;
export const HEIGHT = 600;
export const RUNS = [
  { name: 'Lunar pass', window: 44, slope: .24, motion: 1, lanes: [202, 262, 134, 294, 151, 269, 192] },
  { name: 'Cross tide', window: 34, slope: .255, motion: 1.5, lanes: [202, 164, 298, 148, 273, 151, 220] },
  { name: 'Totality', window: 27, slope: .27, motion: 1.9, lanes: [202, 301, 150, 258, 134, 306, 168] },
];

const path = [
  // Name, image, orbit center, radius, two projected orbital radii, angular velocity, initial phase.
  ['Earth', 'earth', 0, 101, 0, 0, 0, 0],
  ['Moon', 'moon', 502, 68, 18, 36, .36, .4],
  ['Vesta', 'rock', 1010, 54, 12, 24, -.48, 2.7],
  ['Pallas', 'rock', 1520, 55, 14, 28, .41, 3.6],
  ['Phobos', 'phobos', 2024, 52, 12, 28, -.56, .9],
  ['Deimos', 'deimos', 2522, 50, 13, 24, .52, 1.4],
  ['Mars', 'mars', 3030, 95, 45, 50, .24, 2.8],
];

export const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Tangents to the body's limb. Both the renderer and the customs scanner use
// this cross-section: negative clearance means direct light or penumbra.
export function clearance(body, point) {
  const x = point.x - body.x;
  const y = point.y - body.y;
  const depth = x * body.sin + y * body.cos;
  if (depth < 0 || x * x + y * y < body.r * body.r) return -Infinity;
  return body.base - depth * body.slope - Math.abs(x * body.cos - y * body.sin);
}

function along(body, d, angle = body.angle) {
  return { x: body.x + d * Math.sin(angle), y: body.y + d * Math.cos(angle) };
}

export function orbits(level, time) {
  const run = RUNS[level];
  const angle = .19 + .085 * Math.sin(time * .15 + level);
  const { slope } = run;
  return path.map(([name, art, center, r, rx, ry, rate, start], i) => {
    const phase = start + rate * time * run.motion + level;
    const x = center + rx * Math.cos(phase);
    const y = run.lanes[i] + ry * Math.sin(phase);
    const body = {
      name, art, x, y, r, slope, angle, sin: Math.sin(angle), cos: Math.cos(angle),
      base: r * Math.hypot(1, slope),
    };
    const d = r + (r < 60 ? 62 : 76);
    if (art === 'mars') {
      // The drop platform rides a circular arc. At the deadline its center
      // crosses the far tangent and the transfer becomes visible to customs.
      const edge = Math.asin(r / d) - Math.atan(slope);
      const arc = edge * (2 * time / run.window - 1);
      body.dock = { ...along(body, d, angle + arc), radius: 39 - 4 * level, edge, arc, d };
    }
    body.aim = body.dock || along(body, d);
    return body;
  });
}

export class Flight {
  constructor(level = 0) {
    this.level = level;
    this.run = RUNS[level];
    this.time = this.exposed = this.worst = this.breaks = 0;
    this.bodies = orbits(level, 0);
    this.shadow = this.bodies[0];
    this.visited = new Set(['Earth']);
    this.ship = { ...this.shadow.aim, vx: 0, vy: 0, angle: 0, thrust: 0 };
    this.target = this.result = null;
    this.lastChange = this.bump = -10;
  }

  get remaining() { return Math.max(0, this.run.window - this.time); }
  get mars() { return this.bodies.at(-1); }

  plot(point) {
    this.target = { x: clamp(point.x, -155, 3250), y: clamp(point.y, 64, 507) };
  }

  advance(seconds, input = {}) {
    const events = [];
    // Substep long frames so crossing a narrow umbra cannot skip the lock reset.
    for (let left = seconds; left > 1e-9 && !this.result; left -= 1 / 120) {
      const dt = Math.min(left, 1 / 120, this.remaining);
      this.time += dt;
      this.bodies = orbits(this.level, this.time);
      this.move(dt, input, events);

      const previous = this.shadow;
      this.shadow = this.bodies.find(b => clearance(b, this.ship) >= 0);
      if (this.shadow?.name !== previous?.name) {
        this.lastChange = this.time;
        if (this.shadow) {
          this.visited.add(this.shadow.name);
          this.breaks++;
          events.push('hide');
        } else events.push('scan');
      }
      this.exposed = this.shadow ? 0 : Math.min(LOCK, this.exposed + dt);
      this.worst = Math.max(this.worst, this.exposed);
      if (this.exposed >= LOCK - 1e-9) {
        this.exposed = LOCK;
        this.result = 'caught';
      } else if (this.remaining < 1e-9) {
        this.time = this.run.window;
        this.result = 'missed';
      } else if (this.shadow === this.mars && distance(this.ship, this.mars.dock) <= this.mars.dock.radius) {
        this.result = 'delivered';
      }
      if (this.result) events.push(this.result);
    }
    return events;
  }

  move(dt, { x = 0, y = 0, brake }, events) {
    const s = this.ship;
    if (x || y || brake) this.target = null;
    if (this.target) {
      x = (this.target.x - s.x) / 37;
      y = (this.target.y - s.y) / 37;
      if (Math.hypot(x, y) < .065) {
        this.target = null;
        brake = true;
      }
    }
    const force = Math.hypot(x, y);
    const speed = brake ? 0 : SPEED / Math.max(1, force);
    const response = 1 - Math.exp(-dt * (brake ? 29 : force ? 6.5 : 3.7));
    s.vx += (x * speed - s.vx) * response;
    s.vy += (y * speed - s.vy) * response;
    s.thrust = brake ? 0 : Math.min(1, force);
    if (s.thrust > 0) {
      const turn = Math.atan2(y, x) - s.angle;
      s.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-13 * dt));
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    for (const b of this.bodies) {
      const d = distance(s, b);
      if (d >= b.r + 16) continue;
      const nx = d ? (s.x - b.x) / d : 0;
      const ny = d ? (s.y - b.y) / d : 1;
      const impulse = Math.min(0, s.vx * nx + s.vy * ny) * 1.55;
      s.x = b.x + nx * (b.r + 16);
      s.y = b.y + ny * (b.r + 16);
      s.vx -= impulse * nx;
      s.vy -= impulse * ny;
      this.target = null;
      if (this.time - this.bump > .4 && impulse < -20) {
        this.bump = this.time;
        events.push('bump');
      }
    }
    s.x = clamp(s.x, -155, 3250);
    s.y = clamp(s.y, 64, 507);
  }
}
