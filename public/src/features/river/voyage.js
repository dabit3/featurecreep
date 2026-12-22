export const charts = [
  {
    name: 'Willow Reach', capacity: 360,
    start: [231, 273], pier: [836, 273],
    shoals: [[420, 384, 46, 'wax'], [598, 126, 47, 'shoal']],
    drops: [[338, 208], [509, 260], [701, 327]],
  },
  {
    name: 'The Narrows', capacity: 296,
    start: [202, 315], pier: [841, 193],
    shoals: [[353, 307, 68, 'shoal'], [516, 164, 65, 'wax'], [683, 313, 69, 'shoal']],
    drops: [[333, 183], [515, 303], [680, 176]],
  },
  {
    name: 'Sealing Strait', capacity: 205,
    start: [186, 296], pier: [848, 279],
    shoals: [[325, 319, 78, 'wax'], [465, 143, 72, 'shoal'],
      [605, 319, 78, 'shoal'], [747, 142, 74, 'wax']],
    drops: [[318, 176], [463, 282], [601, 176]],
    approach: [[720, 250]],
  },
];

export const course = chart => [chart.start, ...chart.drops, ...(chart.approach ?? []), chart.pier];
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const refillTime = .75;
const dockRadius = 44;

// Always travel by distance along the stroke, never by proximity to the nib.
// At an intersection the boat has to go all the way round the loop.
export function at(points, s) {
  let lo = 0, hi = points.length - 1;
  if (s <= 0) return points[0];
  if (s >= points[hi].s) return points[hi];
  while (hi - lo > 1) {
    const i = (lo + hi) >> 1;
    if (points[i].s <= s) lo = i;
    else hi = i;
  }
  const a = points[lo], b = points[hi];
  return lerp(a, b, (s - a.s) / (b.s - a.s));
}

function append(points, p) {
  const last = points.at(-1);
  const ds = last ? distance(last, p) : 0;
  if (!last || ds > .001) points.push({ x: p.x, y: p.y, s: (last?.s ?? 0) + ds });
}

function turn(a, b, c) {
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return dot / Math.max(.001, distance(a, b) * distance(b, c));
}

function crosses(a, b, c, d) {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

// Sample at a fixed pitch so a fast stylus, a slow finger and a typed
// signature all get the same tests for pinches, crossings and hairpins.
export function signatureTrack(strokes) {
  const trace = [];
  for (const stroke of strokes) {
    if (!stroke.length) continue;
    append(trace, stroke[0]);
    for (let i = 1; i < stroke.length; i++) {
      append(trace, lerp(stroke[i - 1], stroke[i], .25));
      append(trace, lerp(stroke[i - 1], stroke[i], .75));
    }
    append(trace, stroke.at(-1));
  }
  const length = trace.at(-1)?.s ?? 0;
  if (length < 55 || length > 6500) return null;
  const points = [], hazards = [];
  for (let s = 0; s < length; s += 5) append(points, at(trace, s));
  append(points, trace.at(-1));
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    if (p.s - (hazards.at(-1)?.s ?? -Infinity) < 42) continue;
    let risk = i >= 3 && i + 3 < points.length && turn(points[i - 3], p, points[i + 3]) < -.17;
    for (let j = 1; !risk && j < i - 7; j++) {
      const q = points[j];
      if (Math.abs(p.x - q.x) > 11 || Math.abs(p.y - q.y) > 11) continue;
      risk = crosses(points[i - 1], p, points[j - 1], q) || distance(p, q) < 4;
    }
    if (risk) hazards.push(p);
  }
  return { points, hazards, boat: 0, dry: 0 };
}

export class Voyage {
  constructor(index = 0, lead = 94) {
    this.index = index;
    this.chart = charts[index];
    const [x, y] = this.chart.start;
    const points = [];
    for (let i = 0; i <= 60; i++) {
      const t = 1 - i / 60;
      append(points, { x: x - (x + 42) * t, y: y + 63 * Math.sin(2.6 * Math.PI * t) * t });
    }
    this.map = { points, boat: points.at(-1).s - lead, dry: 0 };
    this.phase = 'ready';
    this.ink = this.chart.capacity;
    this.signatures = [];
    this.gold = new Set();
    this.idle = 0;
  }

  get track() { return this.bend ?? this.map; }
  get nib() { return this.map.points.at(-1); }
  get nearDock() {
    const [x, y] = this.chart.pier;
    return distance(this.nib, { x, y }) <= 2 * dockRadius;
  }
  get level() { return this.ink / this.chart.capacity; }
  get ended() { return this.phase === 'wet' || this.phase === 'home'; }
  get canDraw() {
    return (this.phase === 'ready' || this.phase === 'draw') &&
      !this.stalled && !this.landed && !this.impact && this.ink > 0;
  }

  draw(x, y) {
    if (!this.canDraw) return;
    const origin = this.nib;
    const target = { x: clamp(x, 28, 969), y: clamp(y, 37, 444) };
    const delta = distance(origin, target);
    if (delta < .15) return;
    this.phase = 'draw';
    this.idle = 0;
    const reach = Math.min(delta, this.ink);
    const segments = Math.ceil(reach / 4);
    const [px, py] = this.chart.pier;
    // Allow the dock to correct the last boat length, not a turn across the chart.
    const docking = target.x === px && target.y === py && this.nearDock;
    const points = this.map.points;
    for (let i = 1; i <= segments; i++) {
      const p = lerp(origin, target, reach * i / segments / delta);
      append(points, p);
      this.ink = Math.max(0, this.ink - reach / segments);
      const obstruction = this.chart.shoals.find(([u, v, r]) => Math.hypot(u - p.x, v - p.y) <= r + 9);
      if (obstruction) this.impact = obstruction[3];
      if (!docking && turn(at(points, this.nib.s - 32), at(points, this.nib.s - 16), p) < -.83) {
        this.impact = 'turn';
      }
      if (this.impact) break;
      if (Math.hypot(px - p.x, py - p.y) <= dockRadius) {
        this.landed = true;
        append(points, { x: px, y: py });
        break;
      }
    }
    if (this.ink < .15) this.ink = 0;
  }

  sign() {
    if (this.phase !== 'ready' && this.phase !== 'draw' || this.impact || this.landed) return;
    this.beforeSigning = this.phase;
    this.phase = 'write';
  }

  cancel() {
    if (this.phase === 'write') this.phase = this.beforeSigning;
  }

  launch(track) {
    if (this.phase !== 'write' || !track) return;
    this.phase = 'sail';
    this.bend = track;
    this.bend.boat = 0;
    this.bend.dry = 0;
    this.nextHazard = 0;
    this.pushOff = refillTime;
    this.remaining = this.ink;
  }

  cross(dt, steady) {
    const b = this.bend;
    if (this.pushOff > 0) {
      this.pushOff = Math.max(0, this.pushOff - dt);
      this.ink = this.chart.capacity - (this.chart.capacity - this.remaining) * this.pushOff / refillTime;
      return;
    }
    const end = b.points.at(-1).s;
    const speed = clamp(end / 5, 185, 525);
    b.boat = Math.min(end, b.boat + dt * speed * (steady ? .59 : 1));
    b.dry = Math.max(0, b.boat - 330);
    while (b.hazards[this.nextHazard]?.s <= b.boat) {
      if (!steady) {
        b.boat = b.hazards[this.nextHazard].s;
        this.impact = 'splash';
        this.phase = 'wet';
        return;
      }
      this.nextHazard++;
    }
    if (b.boat < end) return;
    this.signatures.push({ ...this.nib, points: b.points });
    this.bend = null;
    this.stalled = false;
    this.map.dry = Math.max(0, this.map.boat - 209);
    this.idle = 0;
    this.phase = 'draw';
  }

  step(dt, steady = false) {
    if (this.phase === 'sail') return this.cross(dt, steady);
    if (this.phase !== 'draw' || this.stalled) return;
    const m = this.map;
    const end = this.nib.s;
    const wasMoving = m.boat < end;
    m.boat = Math.min(end, m.boat + dt * 147);
    if (wasMoving) {
      const p = at(m.points, m.boat);
      this.chart.drops.forEach(([x, y], i) => {
        if (Math.hypot(p.x - x, p.y - y) <= 33) this.gold.add(i);
      });
    }
    // Ink is pulled out of the first line as the nib writes; a stationary
    // boat eventually grounds as the last pool soaks through the paper.
    if (m.boat >= end) {
      if (this.impact) this.phase = 'wet';
      else if (this.landed) this.phase = 'home';
      this.idle += dt;
    }
    const reserve = 72 + this.level * 178;
    const back = Math.min(m.boat, m.boat - reserve + Math.max(0, this.idle - 3) * 50);
    m.dry = Math.max(m.dry, Math.min(m.dry + dt * 254, back));
    if (m.dry >= m.boat && !this.ended) this.stalled = true;
  }
}
