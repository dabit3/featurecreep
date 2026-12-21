export const ground = 530;
export const runner = 534;
export const pad = 7;
export const stride = 160;
export const clamp = n => Math.max(0, Math.min(1, n));
export const mix = (a, b, t) => a + (b - a) * t;

function house(id, center, width) {
  return { id, center, width, height: Math.round(width * 296 / 464) };
}

export const routes = [
  {
    name: '昼の田園', sky: 'day', speed: 322, hint: '金色の合図で、家を5軒飛び越えよう',
    houses: [house(1, 1233, 179), house(2, 2197, 188), house(4, 3087, 174),
      house(3, 4157, 196), house(1, 5047, 209)],
  },
  {
    name: '夕暮れの海', sky: 'sea', speed: 388, hint: '金色の合図で、海辺の2軒を飛び越えよう',
    houses: [house(2, 1296, 187), house(3, 2156, 202)],
  },
  {
    name: '月夜の湖', sky: 'lake', speed: 352, hint: '長押しでためて「いま」で離そう',
    charge: true, houses: [house('4-night', 1480, 211)],
  },
];

// Heights above the sill, measured along the ridges, eaves and walls of the cutouts.
const wing = [[.06, 0], [.06, .40], [0, .42], [.10, .64], [.31, .64],
  [.31, .82], [.26, .83], [.32, .99], [.89, .99], [.97, .83], [.92, .82],
  [.92, .55], [1, .42], [.94, .41], [.94, 0]];
const gable = [[.075, 0], [.075, .40], [0, .43], [.14, .54], [.14, .80],
  [.08, .84], [.21, .99], [.79, .99], [.92, .84], [.86, .80],
  [.86, .54], [1, .43], [.925, .40], [.925, 0]];

// Test a round fingertip against the silhouette, including the overhanging tiles.
export function contact(tip, obstacle, distance) {
  const { width, height, center, id } = obstacle;
  const x = tip.x - (center - distance - width / 2);
  const y = ground - tip.y;
  if (x < -pad || x > width + pad || y > height + pad) return null;
  const outline = id === 1 ? wing : gable;
  let ax = outline.at(-1)[0] * width, ay = 0;
  let inside = false;
  for (const [u, v] of outline) {
    const bx = u * width, by = v * height;
    const dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 <= pad * pad) {
      return y >= height * .39 ? 'roof' : 'wall';
    }
    if ((ay > y) !== (by > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
    ax = bx;
    ay = by;
  }
  return inside ? (y >= height * .39 ? 'roof' : 'wall') : null;
}

export function beyond(tips, obstacle, distance) {
  const edge = obstacle.center - distance + obstacle.width / 2;
  return tips.every(tip => tip.x - pad > edge);
}

function step(phase) {
  // Plant for the distance the road travels, then curl up and swing forward.
  const t = clamp((phase - .4) / .6);
  return {
    x: phase < .4 ? 32 - stride * phase : -32 * Math.cos(Math.PI * t) - 10 * Math.sin(2 * Math.PI * t),
    lift: 31 * Math.sin(Math.PI * t) ** 1.5,
  };
}

// Renderer and collision detector share these exact pad centers.
export function pose(run) {
  const { distance, air, time, landedAt } = run;
  const phase = distance / stride;
  const p = air ? clamp((time - air.start) / air.duration) : 0;
  const arc = 4 * p * (1 - p);
  const jump = air ? arc * air.height : 0;
  const spread = air ? clamp(p * 9) : clamp(1 - (time - landedAt) * 6);
  const tips = [0, 1].map(i => {
    const foot = step((phase + i * .5) % 1);
    const angle = i ? 1 : -1;
    return {
      x: runner + 22 * arc + mix(foot.x + angle * 4, angle * (26 + 8 * arc), spread),
      y: ground - pad - jump - mix(foot.lift, arc * (i ? 24 : 0), spread),
    };
  });
  const bounce = 3.5 * Math.sin(4 * Math.PI * phase - .7);
  const compression = clamp(1 - (time - landedAt) * 5);
  return { tips, jump, arc, bounce: mix(bounce, 0, spread) + 7 * compression };
}

const span = 604;
export class Journey {
  constructor(route) {
    this.route = route;
    this.phase = 'ready';
    this.time = this.distance = this.score = 0;
    this.landedAt = -1;
    this.air = this.hold = null;
    this.reserve = 0;
  }

  get house() { return this.route.houses[this.score]; }
  get power() { return this.hold === null ? this.reserve : clamp((this.time - this.hold) / .65); }
  get approaching() { return this.house.center - this.distance - runner; }
  get cue() {
    if (this.phase !== 'running' || this.air) return false;
    if (this.route.charge && (this.hold === null || this.power < 1)) return false;
    return Math.abs(this.approaching - span / 2) <= 78;
  }

  start() {
    this.phase = 'running';
  }

  pause() {
    if (this.phase !== 'running') return;
    this.phase = 'paused';
    this.reserve = this.power;
    this.hold = null;
  }

  miss(tip, hit) {
    this.impact = { ...tip, hit, cleared: this.score };
    this.score = 0;
    this.hold = null;
    this.phase = 'miss';
  }

  press() {
    if (this.phase !== 'running' || this.air || this.hold !== null) return;
    if (this.route.charge) this.hold = this.time - this.reserve * .65;
    else this.launch(1);
  }

  release() {
    if (this.hold === null) return;
    const power = this.power;
    this.hold = null;
    this.reserve = 0;
    if (this.phase === 'running' && power > .2) this.launch(power);
  }

  launch(power) {
    this.air = {
      start: this.time,
      duration: mix(264, span, power) / this.route.speed,
      height: mix(58, 238, power),
    };
  }

  advance(seconds) {
    // Even after a skipped frame, never advance a wall by more than half a pad radius.
    while (seconds > 0 && this.phase === 'running') {
      const dt = Math.min(seconds, 1 / 120);
      seconds -= dt;
      this.time += dt;
      this.distance = this.time * this.route.speed;
      const { tips } = pose(this);
      for (const tip of tips) {
        const hit = contact(tip, this.house, this.distance);
        if (hit) return this.miss(tip, hit);
      }
      if (!this.air || this.time - this.air.start < this.air.duration) continue;
      this.landedAt = this.time;
      this.air = null;
      if (beyond(tips, this.house, this.distance)) {
        this.score++;
        if (this.score === this.route.houses.length) this.phase = 'won';
      } else if (this.approaching <= 0) {
        return this.miss(tips[0], 'short');
      }
    }
  }
}
