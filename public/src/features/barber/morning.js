import { animals, distance, mix, Shade } from './garden.js';

export const morningLength = 108;

export function clockTime(elapsed) {
  const minutes = 540 + Math.floor(180 * elapsed / morningLength);
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0');
}

// Keep the last few minutes playable, then collapse to the roots at noon.
export function projection(elapsed) {
  const t = Math.min(1, elapsed / morningLength);
  const end = Math.min(1, (1 - t) * 20);
  return { tilt: .31 * (1 - t), length: (.94 - .56 * t) * end };
}

export class Morning {
  constructor(emit = () => {}) {
    this.emit = emit;
    this.restart();
  }

  restart() {
    this.elapsed = 0;
    this.load(0);
    this.phase = 'ready';
  }

  load(stage) {
    this.stage = stage;
    this.animal = animals[stage];
    this.removed = new Set();
    this.shade = new Shade(this.animal, this.removed);
    this.player = this.animal.buds.find(b => this.tip(b));
    this.history = [];
    this.phase = 'play';
    this.stop();
  }

  get active() { return this.phase === 'play' || this.phase === 'ready'; }
  get match() { return Math.round(this.removed.size * 100 / this.animal.buds.length); }

  tip(bud) { return !this.shade.buds.some(b => b.stem === bud); }

  closest(p, candidates = this.shade.buds) {
    return candidates.reduce((best, b) => !best || distance(p, b) < distance(p, best) ? b : best, null);
  }

  hint() { return this.closest(this.player, this.shade.buds.filter(b => this.tip(b))); }

  stop() {
    this.path = [];
    this.queue = [];
    this.target = null;
    this.heat = 0;
  }

  burn() {
    if (!this.active) return;
    this.stop();
    this.phase = 'burned';
    this.emit('burn');
  }

  walk(point, cut = null) {
    if (!this.active) return;
    const path = this.shade.routes(this.player)(point);
    if (!path) return this.burn();
    this.phase = 'play';
    this.heat = 0;
    this.path = path;
    this.target = cut;
  }

  aim(bud, append = false) {
    if (!this.active || !bud || this.removed.has(bud.id)) return;
    if (append && this.target) {
      if (this.target !== bud && !this.queue.includes(bud)) this.queue.push(bud);
      return;
    }
    this.queue = [];
    this.walk(bud, bud);
  }

  snip() {
    if (!this.active || this.target) return;
    const bud = this.closest(this.player);
    if (distance(this.player, bud) <= 65) this.aim(bud);
    else {
      this.walk(bud);
      this.emit('approach', bud);
    }
  }

  cut(bud) {
    this.history.push({ id: bud.id, player: this.player });
    this.removed.add(bud.id);
    this.shade = new Shade(this.animal, this.removed);
    // Spring back down the stem. A previously clipped stem can still
    // have a second route home through an overlapping cluster.
    this.player = this.shade.contains(bud.stem) ? bud.stem : this.closest(bud, [
      this.animal.buds[0].stem, ...this.shade.buds,
    ]);
    this.target = null;
    this.emit('cut', bud);
    if (!this.shade.buds.length) {
      this.stop();
      this.phase = this.stage === animals.length - 1 ? 'won' : 'shaped';
      this.showcase = 1.65;
      this.emit('complete');
      return;
    }
    const route = this.shade.routes(this.animal.buds[0].stem);
    if (!route(this.player) || this.shade.buds.some(b => !route(b))) {
      this.stop();
      this.phase = 'stranded';
      this.emit('stranded');
    } else if (this.queue.length) {
      const next = this.queue.shift();
      this.walk(next, next);
    }
  }

  undo() {
    if (!this.history.length || ['noon', 'won'].includes(this.phase)) return;
    this.stop();
    const { id, player } = this.history.pop();
    this.removed.delete(id);
    this.shade = new Shade(this.animal, this.removed);
    this.player = player;
    this.phase = 'play';
    this.emit('undo');
  }

  steer(dt, dx, dy) {
    if (!dt) return;
    this.path = [];
    this.target = null;
    this.queue = [];
    // Subdivide slow frames so the shears cannot tunnel through sunlight.
    const length = 230 * dt;
    const count = Math.ceil(length / 3);
    const tilt = projection(this.elapsed).tilt;
    const speed = length / (count * Math.hypot(dx - dy * tilt, dy));
    for (let i = 0; i < count; i++) {
      const x = this.player.x + speed * (dx - dy * tilt);
      const y = this.player.y + speed * dy;
      if (!this.shade.contains({ x, y })) {
        if (!this.heat) this.emit('edge');
        this.heat += dt * (count - i) / count;
        if (this.heat >= .38) this.burn();
        return;
      }
      this.player = { x, y };
      this.heat = 0;
    }
  }

  tick(dt, dx = 0, dy = 0) {
    if (this.phase === 'ready' && (dx || dy)) this.phase = 'play';
    if (this.phase !== 'play' && this.phase !== 'shaped') return;
    this.elapsed = Math.min(morningLength, this.elapsed + dt);
    if (this.elapsed === morningLength) {
      this.phase = 'noon';
      this.stop();
      this.emit('bell');
      return;
    }
    if (this.phase === 'shaped') {
      this.showcase -= dt;
      if (this.showcase <= 0) {
        this.load(this.stage + 1);
        this.emit('next');
      }
      return;
    }
    if (dx || dy) return this.steer(dt, dx, dy);
    this.heat = 0;
    let budget = dt * 720;
    while (this.path.length && budget > 0) {
      const d = distance(this.player, this.path[0]);
      this.player = d <= budget ? this.path.shift() : mix(this.player, this.path[0], budget / d);
      budget -= d;
    }
    if (!this.path.length && this.target) this.cut(this.target);
  }
}
