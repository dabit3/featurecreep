export const bowls = [
  {
    name: 'Shoyu Classic', art: 'shoyu', start: [500, 515],
    dumplings: [[455, 233], [766, 446], [550, 767], [232, 551]],
    toppings: [],
  },
  {
    name: 'Spicy Miso Swirl', art: 'miso', start: [508, 721],
    dumplings: [[275, 629], [332, 269], [715, 301], [772, 593]],
    toppings: [[383, 475, 70, 'shiitake'], [546, 296, 63, 'egg'], [620, 555, 76, 'egg']],
  },
  {
    name: 'Grand Tonkotsu Feast', art: 'tonkotsu', start: [510, 510],
    dumplings: [[201, 477], [531, 193], [805, 503], [464, 800]],
    toppings: [[342, 330, 78, 'egg'], [669, 333, 73, 'shiitake'],
      [661, 672, 77, 'egg'], [323, 652, 70, 'shiitake']],
  },
];

export const duration = 60;
export const strokeTime = 0.46;
export const setTime = 0.4;
export const jellyRadius = 15;
const hull = 31;
const rim = 414 - hull;
const scoop = 71;
const wall = hull + jellyRadius;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Rescue {
  constructor(level = 0) {
    this.level = level;
    this.bowl = bowls[level];
    const [x, y] = this.bowl.start;
    this.boat = { x, y, vx: 0, vy: 0, angle: -1.15 };
    this.dumplings = this.bowl.dumplings.map(([x, y], id) => ({ x, y, id, saved: false }));
    this.toppings = this.bowl.toppings.map(([x, y, r, art]) => ({ x, y, r, art }));
    this.wake = [];
    this.cooling = [];
    this.target = null;
    this.time = 0;
    this.lastStroke = -1;
    this.lastChime = -1;
    this.checkAt = 1;
    this.checkedWalls = 0;
    this.trapped = false;
    this.bump = null;
    this.saved = 0;
    this.phase = 'ready';
  }

  start() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  aim(x, y) {
    const k = Math.min(1, rim / Math.hypot(x - 500, y - 500));
    this.target = { x: 500 + (x - 500) * k, y: 500 + (y - 500) * k };
  }

  // Keep even the fastest paddle's collision steps much smaller than a jelly bead.
  advance(seconds, direction = null) {
    const events = [];
    const end = Math.min(duration, this.time + seconds);
    while (this.phase === 'playing' && this.time < end) {
      const dt = Math.min(1 / 120, end - this.time);
      this.time = Math.min(end, this.time + dt);
      if (this.time >= this.checkAt) {
        this.checkAt += 1;
        const walls = this.wake.length - this.cooling.length;
        if (walls > 0 && walls !== this.checkedWalls) {
          this.checkedWalls = walls;
          this.trapped = !this.guide(true).length;
        }
      }
      if (this.time >= duration || this.trapped) {
        this.phase = 'plated';
        events.push({ type: 'plate' });
        break;
      }
      this.move(dt, direction, events);
    }
    return events;
  }

  move(dt, direction, events) {
    const p = this.boat;
    if (direction) this.target = null;
    if (this.target) {
      if (distance(p, this.target) < 27) {
        this.target = null;
        p.vx *= 0.35;
        p.vy *= 0.35;
      } else direction = { x: this.target.x - p.x, y: this.target.y - p.y };
    }
    const length = direction && Math.hypot(direction.x, direction.y);
    if (length) {
      const angle = Math.atan2(direction.y, direction.x);
      const turn = angle - p.angle;
      p.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, 19 * dt);
      if (this.time - this.lastStroke >= strokeTime - 1e-8) {
        this.lastStroke = this.time;
        p.vx = p.vx * 0.55 + 187 * direction.x / length;
        p.vy = p.vy * 0.55 + 187 * direction.y / length;
        events.push({ type: 'stroke', x: p.x, y: p.y, angle });
        if (!this.wake.length) this.froth(p.x, p.y);
      }
    }

    const drag = Math.exp(-3 * dt);
    p.x += p.vx * (1 - drag) / 3;
    p.y += p.vy * (1 - drag) / 3;
    p.vx *= drag;
    p.vy *= drag;
    if (Math.hypot(p.x - 500, p.y - 500) > rim) this.bounce(500, 500, rim, 'rim', events);
    for (const t of this.toppings) {
      if (distance(t, p) < hull + t.r) this.bounce(t.x, t.y, hull + t.r, 'topping', events);
    }
    for (const bead of this.wake) {
      if (bead.set && (p.x - bead.x) ** 2 + (p.y - bead.y) ** 2 < wall * wall) {
        this.bounce(bead.x, bead.y, wall, 'jelly', events);
      }
    }
    if (this.wake.length && distance(p, this.wake.at(-1)) >= 7) this.froth(p.x, p.y);
    // The spoon keeps the very end hot until the hull clears it. Once set,
    // a bead never becomes permeable, even if we turn around immediately.
    for (let i = this.cooling.length - 1; i >= 0; i--) {
      const bead = this.cooling[i];
      if (this.time - bead.born < setTime || distance(bead, p) < wall) continue;
      bead.set = this.time;
      this.cooling.splice(i, 1);
      if (this.time - this.lastChime >= strokeTime) {
        this.lastChime = this.time;
        events.push({ type: 'set', x: bead.x, y: bead.y });
      }
    }
    for (const d of this.dumplings) {
      if (d.saved || distance(p, d) > scoop) continue;
      d.saved = true;
      this.saved++;
      this.checkedWalls = 0;
      events.push({ type: 'scoop', x: d.x, y: d.y, id: d.id, count: this.saved });
      if (this.saved === this.dumplings.length) {
        this.phase = 'won';
        events.push({ type: 'win' });
      }
    }
  }

  froth(x, y) {
    const bead = { x, y, born: this.time, set: 0 };
    this.wake.push(bead);
    this.cooling.push(bead);
  }

  bounce(x, y, radius, kind, events) {
    const p = this.boat;
    const d = Math.hypot(p.x - x, p.y - y);
    const nx = (p.x - x) / d, ny = (p.y - y) / d;
    p.x = x + nx * radius;
    p.y = y + ny * radius;
    const speed = p.vx * nx + p.vy * ny;
    if (kind === 'rim' ? speed <= 0 : speed >= 0) return;
    const glancing = Math.abs(speed) < 0.75 * Math.hypot(p.vx, p.vy);
    const impulse = (glancing ? 1.1 : 1.48) * speed;
    p.vx -= impulse * nx;
    p.vy -= impulse * ny;
    if (glancing) return;
    this.target = null;
    if (this.bump && this.time - this.bump.time < 0.27) return;
    this.bump = { kind, time: this.time, x: p.x, y: p.y };
    events.push({ type: 'bump', ...this.bump });
  }

  // Search outward from the spoon rather than pointing through a wall.
  guide(checkTrap = false) {
    // For a loss, err on the player's side: allow half a grid diagonal
    // beyond every boundary so even a narrow navigable gap stays open.
    const step = checkTrap ? 12 : 20;
    const margin = checkTrap ? -9 : 5;
    const queue = [this.boat];
    const seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      const dumpling = this.dumplings.find(d => !d.saved && distance(d, p) < scoop - margin);
      if (dumpling) {
        const path = [dumpling];
        for (let node = p; node; node = node.parent) path.push(node);
        return path.reverse();
      }
      for (let x = p.x - step; x <= p.x + step; x += step) {
        for (let y = p.y - step; y <= p.y + step; y += step) {
          const key = Math.round(x) + 1000 * Math.round(y);
          if (seen.has(key)) continue;
          seen.add(key);
          if (Math.hypot(x - 500, y - 500) > rim - margin) continue;
          if (this.toppings.some(t => distance(t, { x, y }) < t.r + hull + margin)) continue;
          if (this.wake.some(b => b.set && (b.x - x) ** 2 + (b.y - y) ** 2 < (wall + margin) ** 2)) continue;
          queue.push({ x, y, parent: p });
        }
      }
    }
    return [];
  }
}
