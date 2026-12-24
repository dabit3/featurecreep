import { chapters } from './chapters.js';

export const WIDTH = 840, HEIGHT = 640;
export const BOX = { w: 204, h: 94 };
export const CLIP = { w: 146, h: 42 };
export const CLIP_PAD = 4, BLEED_PAD = 22;
export const BLOTTING_TIME = 5;
export const FLIP_TIME = 0.84;
export const mirror = p => ({ x: WIDTH - p.x, y: p.y });
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const onPaper = p => ({
  x: Math.min(WIDTH - 6, Math.max(6, p.x)),
  y: Math.min(HEIGHT - 6, Math.max(6, p.y)),
});

// Clip the entire segment against the two axes of the printed rectangle.
// Sparse touch events and long frames must not skip a clip, stain or pickup.
function entry(a, b, center, size, margin = 0, angle = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const x = a.x - center.x, y = a.y - center.y;
  const dx = b.x - a.x, dy = b.y - a.y;
  let near = 0, far = 1;
  for (const [origin, delta, r] of [
    [x * c + y * s, dx * c + dy * s, size.w / 2 + margin],
    [y * c - x * s, dy * c - dx * s, size.h / 2 + margin],
  ]) {
    if (Math.abs(delta) < 1e-9) {
      if (Math.abs(origin) > r) return Infinity;
    } else {
      const lo = (-r - origin) / delta, hi = (r - origin) / delta;
      near = Math.max(near, Math.min(lo, hi));
      far = Math.min(far, Math.max(lo, hi));
      if (near > far) return Infinity;
    }
  }
  return near;
}

export class Leaf {
  constructor(index = 0, emit = () => {}) {
    this.index = index;
    this.chapter = chapters[index];
    this.emit = emit;
    this.seconds = this.chapter.seconds;
    this.phase = 'ready';
    this.paused = false;
    this.side = 0;
    this.turn = null;
    this.bright = false;
    this.worm = { x: 103, y: 110 };
    this.facing = 1;
    this.route = [];
    this.ink = [[], []];
    this.clips = this.chapter.clips.map(list =>
      list.map(([x, y, degrees]) => ({ x, y, angle: degrees * Math.PI / 180 })));
    this.facts = this.chapter.facts.map(([x, y, ...lines], i) => ({
      id: i + 1, side: i < 3 ? 0 : 1, x, y, lines, collected: false, soaked: false,
    }));
  }

  get count() { return this.facts.filter(f => f.collected).length; }
  get finished() { return this.phase === 'won' || this.phase === 'lost'; }
  get available() { return !this.finished && !this.paused && !this.turn; }
  get tip() { return this.route.at(-1)?.to ?? this.worm; }
  get clear() { return this.facts.every(f => f.side !== this.side || f.collected); }

  // Return the actual end of the ink, even when the pen dragged over metal.
  preview(point) {
    const from = this.tip, end = onPaper(point);
    let hit = Infinity, block;
    for (const clip of this.clips[this.side]) {
      const t = entry(from, end, clip, CLIP, CLIP_PAD, clip.angle);
      if (t < hit) { hit = t; block = clip; }
    }
    const to = block
      ? lerp(from, end, Math.max(0, hit - 0.5 / Math.max(1, distance(from, end)))) : end;
    const risk = this.bright && this.facts.find(f =>
      f.side !== this.side && !f.collected && !f.soaked &&
      entry(from, to, mirror(f), BOX, BLEED_PAD) <= 1);
    return { from, to, risk, block };
  }

  draw(point, begin = false) {
    if (!this.available) return;
    if (begin && distance(point, this.worm) < 38) this.route.length = 0;
    const { from, to, block } = this.preview(point);
    if (block) this.emit('clip', block);
    if (distance(from, to) < 0.5) return;
    this.phase = 'reading';
    const stroke = { from, to, bright: this.bright };
    this.route.push(stroke);
    this.ink[this.side].push(stroke);
    this.emit('stroke', stroke);
    if (this.bright) {
      for (const fact of this.facts) {
        if (fact.side === this.side || fact.collected || fact.soaked) continue;
        if (entry(from, to, mirror(fact), BOX, BLEED_PAD) <= 1) {
          fact.soaked = true;
          this.emit('soak', fact);
        }
      }
    }
  }

  blot() {
    if (!this.available || !this.facts.some(f => f.soaked)) return;
    for (const side of this.ink) for (const stroke of side) stroke.bright = false;
    for (const fact of this.facts) fact.soaked = false;
    this.emit('blot');
    this.spend(BLOTTING_TIME);
    if (!this.finished) this.nibble(this.worm, this.worm, false);
  }

  flip(instant = false) {
    if (!this.available) return;
    this.route.length = 0;
    this.turn = { from: this.side, elapsed: 0 };
    this.emit('flip');
    if (instant) this.tick(FLIP_TIME);
  }

  advanceTurn(dt) {
    this.turn.elapsed += dt;
    if (this.turn.elapsed >= FLIP_TIME / 2 && this.side === this.turn.from) {
      this.side = 1 - this.side;
      this.worm = mirror(this.worm);
      this.facing = this.side ? 1 : -1;
      // If the exit is under a clip, emerge just short of it from the margin.
      while (this.preview(this.worm).block) this.worm.x -= 2 * this.facing;
      if (this.phase === 'ready') this.facing *= -1;
      this.emit('page');
    }
    if (this.turn.elapsed >= FLIP_TIME) this.turn = null;
  }

  nibble(from, to, bright) {
    const hits = [];
    for (const fact of this.facts) {
      if (fact.side !== this.side || fact.collected) continue;
      const t = entry(from, to, fact, BOX, bright ? 24 : 4);
      if (t <= 1) hits.push({ fact, t });
    }
    for (const { fact, t } of hits.sort((a, b) => a.t - b.t)) {
      if (fact.soaked) {
        if (t > 0) this.emit('blocked', fact);
      } else {
        fact.collected = true;
        this.emit('fact', fact);
        if (this.count === 6) return t;
      }
    }
    return 1;
  }

  spend(dt) {
    this.seconds = Math.max(0, this.seconds - dt);
    if (this.seconds === 0 || this.count === 6) {
      this.phase = this.count === 6 ? 'won' : 'lost';
      this.turn = null;
      this.route.length = 0;
      this.emit(this.phase);
    }
  }

  tick(dt) {
    if (this.finished || this.paused || dt <= 0) return;
    let left = Math.min(dt, this.seconds);
    if (this.turn) {
      const step = Math.min(left, FLIP_TIME - this.turn.elapsed);
      this.advanceTurn(step);
      if (this.phase === 'reading') this.spend(step);
      left -= step;
    }
    if (this.phase !== 'reading' || !left) return;
    while (left > 0 && this.route.length) {
      const { to, bright } = this.route[0];
      const duration = distance(this.worm, to) / (bright ? 178 : 65);
      const step = Math.min(left, duration);
      const next = step === duration ? to : lerp(this.worm, to, step / duration);
      const fraction = this.nibble(this.worm, next, bright);
      if (Math.abs(to.x - this.worm.x) > 1) this.facing = Math.sign(to.x - this.worm.x);
      this.worm = fraction === 1 ? next : lerp(this.worm, next, fraction);
      if (step === duration) this.route.shift();
      this.spend(step * fraction);
      if (this.finished) return;
      left -= step;
    }
    if (left > 0) this.spend(left);
  }
}
