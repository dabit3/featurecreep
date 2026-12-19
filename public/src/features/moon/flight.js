export const STEP = 1 / 120;
export const MOON_X = 510;
export const GATE_X = 780;
export const RAD = Math.PI / 180;
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(t) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

export const nights = [
  {
    name: 'Hush', start: 25, moon: 25, gate: 25, bearing: 29, preview: 1.7,
    gravity: 4200000, radius: 114, opening: 54, hearing: 1,
    stars: [[209, -70], [460, -126], [666, -65]],
  },
  {
    name: 'Low tide', start: -90, moon: -46, gate: -55, bearing: -32, preview: 1.55,
    gravity: 3600000, radius: 98, opening: 49, hearing: 1.06,
    stars: [[209, 14], [460, 83], [668, 24]],
  },
  {
    name: 'High dive', start: 149, moon: 68, gate: 49, bearing: 31, preview: 1.65,
    gravity: 4400000, radius: 116, opening: 45, hearing: 1.2,
    stars: [[209, 13], [457, -75], [666, -31]],
  },
  {
    name: 'The pendulum', start: 45, moon: -42, gate: -8, bearing: -28, preview: 1.35,
    gravity: 4000000, radius: 118, opening: 45, hearing: 1.15, swing: 88,
    stars: [[210, 104], [462, 125], [666, 37]],
  },
  {
    name: 'Light sleeper', start: -102, moon: 18, gate: 80, bearing: 4, preview: 1.3,
    gravity: 3700000, radius: 100, opening: 43, hearing: 4, drift: 46,
    stars: [[207, -136], [457, -180], [664, -51]],
  },
  {
    name: 'The long way', start: -162, moon: -21, gate: -88, bearing: -28, preview: 1.9,
    gravity: 4650000, radius: 106, opening: 41, hearing: 1.45, drift: -56,
    stars: [[206, -30], [463, 111], [665, 8]],
  },
  {
    name: 'Daybreak', start: 106, moon: 0, gate: 24, bearing: 28, preview: 1.65,
    gravity: 4600000, radius: 100, opening: 39, hearing: 1.9, swing: -78, drift: 47,
    stars: [[207, -12], [463, -131], [669, -17]],
  },
];

export const moonY = (night, t) => night.moon + (night.drift || 0) * Math.sin(t * 0.58);
export const gateY = (night, t) => night.gate + (night.swing || 0) * Math.sin(t * 1.08);
export const starY = (night, i, t) => night.stars[i][1] + (i === 1 ? moonY(night, t) - night.moon : 0);

function rocket(night) {
  return { x: 0, y: night.start, vx: 0, vy: 0, time: 0, noise: 0 };
}

// Fixed ticks keep the dotted coast forecast identical to an actual engine cut.
function advance(ship, night, angle, thrust) {
  const dx = MOON_X - ship.x;
  const dy = moonY(night, ship.time) - ship.y;
  const distance = Math.hypot(dx, dy);
  const pull = night.gravity / (distance * distance + 850) ** 1.5;
  if (thrust) {
    const ax = Math.cos(angle * RAD);
    const ay = -Math.sin(angle * RAD);
    const forward = Math.max(0, ship.vx * ax + ship.vy * ay);
    const force = 157 * (1 - 0.91 * Math.min(1, (forward / 183) ** 2));
    ship.vx += ax * force * STEP;
    ship.vy += ay * force * STEP;
    const loudness = clamp((421 - distance) / 212, 0, 1);
    ship.noise = Math.min(1, ship.noise + STEP * night.hearing * (0.055 + 1.85 * loudness ** 2));
  } else {
    ship.noise = Math.max(0, ship.noise - STEP * 0.54);
  }
  ship.vx += dx * pull * STEP;
  ship.vy += dy * pull * STEP;
  ship.x += ship.vx * STEP;
  ship.y += ship.vy * STEP;
  ship.time += STEP;
  if (ship.noise >= 1) return 'noise';
  if (Math.hypot(MOON_X - ship.x, moonY(night, ship.time) - ship.y) < night.radius + 12) return 'bump';
  if (Math.hypot(GATE_X - ship.x, gateY(night, ship.time) - ship.y) <= night.opening) return 'gate';
  if (ship.x > GATE_X + 73 || Math.abs(ship.y) > 232 || ship.x < -32 || ship.time > 10) return 'miss';
  return null;
}

export class Flight {
  constructor(night, angle = night.bearing) {
    this.night = night;
    this.angle = angle;
    this.heading = angle;
    this.ship = rocket(night);
    this.phase = 'ready';
    this.elapsed = 0;
    this.peak = 0;
    this.collected = new Set();
    this.thrust = false;
    this.trail = [];
  }

  aim(degrees) {
    if (this.phase === 'ready' || this.phase === 'flying') {
      this.angle = clamp(Math.round(degrees), -60, 60);
      this.heading = this.angle;
      this.manual = true;
    }
  }

  predict() {
    const ship = { ...this.ship };
    const burn = this.phase === 'ready' ? this.night.preview : 0;
    const points = [];
    let result;
    for (let tick = 0; !result; tick++) {
      result = advance(ship, this.night, this.angle, ship.time < burn);
      if (tick % 8 === 0 || result) points.push({ x: ship.x, y: ship.y });
    }
    return { points, result, end: ship };
  }

  step(held) {
    if (this.phase === 'ready' && held) {
      this.launchAngle = this.angle;
      this.phase = 'flying';
    }
    if (this.phase === 'ready' || this.phase === 'won' || this.phase === 'retry') return;
    this.elapsed += STEP;
    if (this.phase !== 'flying') {
      if (this.phase === 'warp' && this.elapsed >= 0.85) this.phase = 'won';
      if (this.phase === 'wake' && this.elapsed >= 3.55) this.phase = 'retry';
      if (this.phase === 'miss' && this.elapsed >= 0.8) this.phase = 'retry';
      return;
    }
    const { ship, night } = this;
    this.thrust = held;
    const result = advance(ship, night, this.angle, held);
    if (held) this.manual = false;
    const target = held || this.manual ? this.angle : -Math.atan2(ship.vy, ship.vx) / RAD;
    this.heading = mix(this.heading, target, STEP * 14);
    this.peak = Math.max(this.peak, ship.noise);
    if (!this.trail.length || ship.time - this.trail.at(-1).time >= 0.032) {
      this.trail.push({ x: ship.x, y: ship.y, time: ship.time });
    }
    night.stars.forEach(([x], i) => {
      if (Math.hypot(ship.x - x, ship.y - starY(night, i, ship.time)) < 24) this.collected.add(i);
    });
    if (result) {
      this.result = result;
      this.elapsed = 0;
      this.thrust = false;
      this.phase = result === 'gate' ? 'warp' : result === 'miss' ? 'miss' : 'wake';
    }
  }
}

// The second strip closes *only* the eyelids: one blink, still frowning.
export function wakePose(t) {
  const roll = ease((t - 0.12) / 0.74) - ease((t - 2.66) / 0.82);
  const eye = ease((t - 0.69) / 0.22) - ease((t - 2.36) / 0.26);
  const blink = ease((t - 1.57) / 0.11) - ease((t - 1.77) / 0.14);
  return {
    roll,
    angle: roll * (Math.PI * 2 - 0.14) + 0.08 * Math.sin(t * 18) * (1 - ease(t / 0.32)),
    frame: blink > 0.1 ? 5 + Math.round(4 * (1 - blink)) : Math.round(eye * 5) - 1,
  };
}
