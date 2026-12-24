import { courses, start } from './courses.js';
import { arrow, inSweep, limit, linearHit, mineAt, nearest, orbitalHit, slice } from './geometry.js';

export class Bench {
  constructor(course = courses[0], notify = () => {}) {
    this.course = course;
    this.notify = notify;
    this.phase = 'ready';
    this.tip = start;
    this.mass = 0;
    this.time = 0;
    this.stars = [];
    this.chunks = [];
    this.history = [];
    this.contact = null;
  }

  get body() { return this.contact?.growth ?? arrow(this.tip, this.mass); }
  get nextStar() { return this.course.stars.find(s => !this.stars.includes(s)); }
  get risky() {
    if (!this.mass) return false;
    const piece = slice(this.tip, this.mass);
    return this.course.mines.some(m => inSweep(piece, m));
  }

  start() {
    if (this.phase === 'ready') this.phase = 'running';
  }

  save(tip = this.tip) {
    const { time, mass, stars, chunks } = this;
    this.history.push({ tip, time, mass, stars, chunks });
  }

  undo() {
    if (!this.history.length) return;
    Object.assign(this, this.history.pop());
    this.contact = null;
    this.phase = 'ready';
    this.notify('undo');
  }

  shed() {
    if (this.phase !== 'running' || !this.mass) return false;
    this.save();
    const chunk = { poly: slice(this.tip, this.mass), risky: this.risky };
    this.chunks = [...this.chunks, chunk];
    this.mass = 0;
    this.notify('shed', chunk);
    return true;
  }

  strike(mine, chunk = null, growth = null) {
    const centre = mineAt(mine, this.time);
    const { point } = nearest(chunk?.poly ?? growth ?? this.body, centre);
    this.phase = 'lost';
    this.contact = { mine, chunk, point, growth };
    this.notify('hit', this.contact);
  }

  grow() {
    this.mass++;
    let high = this.mass, hit = null;
    for (const mine of this.course.mines) {
      const centre = mineAt(mine, this.time);
      const touches = mass => nearest(arrow(this.tip, mass), centre).distance <= mine.r;
      if (!touches(high)) continue;
      // Freeze a lethal expansion at first touch, not embedded in the mine.
      hit = mine;
      let low = this.mass - 1;
      while (high - low > 1e-7) {
        const mid = (low + high) / 2;
        if (touches(mid)) high = mid;
        else low = mid;
      }
    }
    if (hit) this.strike(hit, null, arrow(this.tip, high));
  }

  // Movement is an ordered series of pointer samples. Within a sample the
  // whole arrow translates, stopping at each pickup to recast at its new size.
  move(target) {
    while (this.phase === 'running') {
      const end = limit(target, this.mass);
      const dx = end.x - this.tip.x, dy = end.y - this.tip.y;
      if (!dx && !dy) return;
      const body = this.body;
      let first = Infinity, mine, star;
      for (const m of this.course.mines) {
        const t = linearHit(body, mineAt(m, this.time), -dx, -dy, m.r);
        if (t < first) { first = t; mine = m; }
      }
      for (const s of this.course.stars) {
        if (this.stars.includes(s)) continue;
        const t = linearHit(s.outline, this.tip, dx, dy, 0);
        if (t < first) { first = t; star = s; }
      }
      if (!star && !mine) {
        this.tip = end;
        return;
      }
      const along = t => ({ x: this.tip.x + dx * t, y: this.tip.y + dy * t });
      if (star) this.save(along(Math.max(0, first - .01 / Math.hypot(dx, dy))));
      this.tip = along(first);
      if (!star) return this.strike(mine);
      this.stars = [...this.stars, star];
      this.notify('star', star);
      this.grow();
      if (this.phase === 'lost') return;
      if (this.stars.length === this.course.stars.length) {
        this.phase = 'won';
        this.notify('win');
      }
    }
  }

  // The clock runs even with no input. Resolve the earliest impact across
  // every parked polygon and the active arrow, not just the first mine listed.
  advance(seconds) {
    if (this.phase !== 'running' || seconds <= 0) return;
    const body = this.body;
    let first = Infinity, mine, piece;
    for (const m of this.course.mines) {
      if (!m.orbit) continue;
      const t = orbitalHit(body, m, this.time, seconds);
      if (t < first) { first = t; mine = m; piece = null; }
      for (const chunk of this.chunks) {
        if (!chunk.risky) continue;
        const t = orbitalHit(chunk.poly, m, this.time, seconds);
        if (t < first) { first = t; mine = m; piece = chunk; }
      }
    }
    this.time += Math.min(first, seconds);
    if (mine) this.strike(mine, piece);
  }
}
