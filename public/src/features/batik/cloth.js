import { SIZE } from './motifs.js';

export const PERIOD = 10000;
export const WASH = 1700;
export const PEEL = 1900;
export const WIN = 75;
export const MASTER = 95;
export const RADIUS = 3.5;
const cells = SIZE * SIZE;
const at = (x, y) => Math.floor(y) * SIZE + Math.floor(x);

// A delay in each fibre keeps the wet edge irregular. All costs are positive:
// the wave can only arrive at a cell via a previously wetted neighbour.
function wick(x, y) {
  const grain = (x * 73 ^ y * 191 ^ (x * y * 23)) & 7;
  const ripple = Math.sin(x * .07 + Math.cos(y * .08)) + Math.cos(y * .13 + x * .049);
  return Math.max(1, Math.round(5 + grain * .55 + ripple * 2.3));
}

const delays = Uint8Array.from({ length: cells }, (_, i) => wick(i % SIZE, Math.floor(i / SIZE)));

// Bucketed shortest paths with a fixed cost to enter each cell. The first
// neighbour removed from the frontier is necessarily its earliest source.
export function flood(wax) {
  const time = new Uint32Array(cells);
  const parent = new Int32Array(cells).fill(-1);
  const frontier = [];
  let last = 0;
  function wet(i, from) {
    if (wax[i] || time[i]) return;
    const t = from < 0 ? 1 : time[from] + delays[i];
    time[i] = t;
    parent[i] = from;
    (frontier[t] ??= []).push(i);
    last = Math.max(t, last);
  }
  for (let i = 0; i < SIZE; i++) {
    wet(i, -1);
    wet(cells - 1 - i, -1);
    wet(i * SIZE, -1);
    wet(i * SIZE + SIZE - 1, -1);
  }
  for (let t = 1; t <= last; t++) {
    if (!frontier[t]) continue;
    for (const i of frontier[t]) {
      if (i % SIZE) wet(i - 1, i);
      if (i % SIZE < SIZE - 1) wet(i + 1, i);
      if (i >= SIZE) wet(i - SIZE, i);
      if (i < cells - SIZE) wet(i + SIZE, i);
    }
  }
  return { time, parent, last };
}

function dab(mask, x, y, radius) {
  const x0 = Math.max(0, Math.floor(x - radius));
  const x1 = Math.min(SIZE - 1, Math.floor(x + radius));
  for (let j = Math.max(0, Math.floor(y - radius)); j <= Math.min(SIZE - 1, y + radius); j++) {
    const dy = (j + .5 - y) ** 2;
    for (let i = x0; i <= x1; i++) {
      if ((i + .5 - x) ** 2 + dy <= radius * radius) mask[j * SIZE + i] = 1;
    }
  }
}

function line(mask, start, end) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let i = 1; i <= steps; i++) dab(mask, start.x + dx * i / steps, start.y + dy * i / steps, RADIUS);
}

// Scan-convert the template only for grading. No part of it blocks the flood.
function interior(points) {
  const rows = Array.from({ length: SIZE }, () => []);
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    for (let y = Math.ceil(Math.min(a.y, b.y) - .5); y < Math.max(a.y, b.y) - .5; y++) {
      rows[y].push(a.x + (b.x - a.x) * (y + .5 - a.y) / (b.y - a.y));
    }
  }
  const pixels = [];
  rows.forEach((row, y) => {
    row.sort((a, b) => a - b);
    for (let i = 0; i < row.length; i += 2) {
      for (let x = Math.ceil(row[i] - .5); x < row[i + 1] - .5; x++) pixels.push(y * SIZE + x);
    }
  });
  return pixels;
}

function covered(wax, p) {
  const i = at(p.x, p.y);
  if (wax[i]) return true;
  for (const delta of [1, -1, SIZE, -SIZE, SIZE - 1, SIZE + 1, -SIZE - 1, -SIZE + 1]) {
    if (wax[i + 2 * delta]) return true;
  }
  return false;
}

function inspect(loop, wax, colors, wave, region) {
  const { points, pixels, stage } = loop;
  const coverage = points.filter(p => covered(wax, p)).length / points.length;
  let dry = 0, exposed = 0, correct = 0, center = -1, closest = Infinity;
  for (const i of pixels) {
    if (colors[i] === stage && !wave.time[i]) correct++;
    if (wax[i]) continue;
    if (!wave.time[i]) {
      dry++;
      continue;
    }
    exposed++;
    const d = (i % SIZE - loop.x) ** 2 + (Math.floor(i / SIZE) - loop.y) ** 2;
    if (d < closest) {
      closest = d;
      center = i;
    }
  }
  const enclosed = dry > pixels.length * .34 && exposed < pixels.length * .08;
  const sealed = enclosed && coverage > .73 && correct / pixels.length > .78;
  let crack = null;
  if (!enclosed && center >= 0 && coverage > .38) {
    // Backtrack the actual first wet path to the breach, not the stroke endpoints.
    let i = center;
    while (wave.parent[i] >= 0 && region[wave.parent[i]] === loop.id) i = wave.parent[i];
    crack = { x: i % SIZE + .5, y: Math.floor(i / SIZE) + .5, time: wave.time[i] };
  }
  return { coverage, sealed, crack, fidelity: correct / pixels.length };
}

export class Cloth {
  constructor(motif) {
    this.motif = motif;
    this.colors = new Uint8Array(cells);
    this.wax = new Uint8Array(cells);
    this.region = new Uint8Array(cells);
    this.template = new Uint8Array(cells);
    this.loops = motif.loops.map((loop, i) => {
      const pixels = interior(loop.points);
      for (const p of pixels) {
        this.region[p] = i + 1;
        this.template[p] = 1;
      }
      for (const { x, y } of loop.points) dab(this.template, x, y, RADIUS + 3);
      return { ...loop, id: i + 1, pixels };
    });
    this.strokes = [];
    this.phase = 'ready';
    this.stage = 0;
    this.elapsed = 0;
    this.grades = [];
    this.preview = [];
  }

  get active() { return this.loops.filter(loop => loop.stage === this.stage); }
  get drawable() { return this.phase === 'ready' || this.phase === 'drawing'; }
  get remaining() { return Math.max(0, (this.stage + 1) * PERIOD - this.elapsed); }
  get canUndo() { return this.drawable && this.strokes.at(-1)?.stage === this.stage; }

  start(p) {
    if (!this.drawable) return;
    this.phase = 'drawing';
    this.strokes.push({ stage: this.stage, points: [p] });
    dab(this.wax, p.x, p.y, RADIUS);
  }

  move(p) {
    if (!this.canUndo) return;
    const { points } = this.strokes.at(-1);
    const last = points.at(-1);
    if (Math.hypot(last.x - p.x, last.y - p.y) < .4) return;
    line(this.wax, last, p);
    points.push(p);
  }

  undo() {
    if (!this.canUndo) return;
    this.strokes.pop();
    this.wax.fill(0);
    for (const { points } of this.strokes) {
      dab(this.wax, points[0].x, points[0].y, RADIUS);
      for (let i = 1; i < points.length; i++) line(this.wax, points[i - 1], points[i]);
    }
    this.check();
  }

  check(wave = flood(this.wax)) {
    this.preview = this.active.map(loop => inspect(loop, this.wax, this.colors, wave, this.region));
    return this.preview;
  }

  advance(ms) {
    if (this.phase === 'ready' || this.phase === 'finished') return;
    this.elapsed += ms;
    // Resolve deadlines in order even if a slow frame spans multiple transitions.
    while (this.remaining === 0) {
      const after = this.elapsed - (this.stage + 1) * PERIOD;
      if (this.phase === 'drawing') {
        this.wave = flood(this.wax);
        this.grades.push(...this.check(this.wave));
        this.wave.before = this.colors.slice();
        for (let i = 0; i < cells; i++) {
          if (this.wave.time[i]) this.colors[i] = this.stage + 1;
        }
        this.phase = 'washing';
      }
      if (after < WASH) break;
      if (this.stage < 2) {
        this.stage++;
        this.phase = 'drawing';
        this.preview = [];
      } else {
        this.phase = after < WASH + PEEL ? 'peeling' : 'finished';
        break;
      }
    }
  }

  result() {
    const total = this.loops.length;
    const sealed = this.grades.filter(grade => grade.sealed).length;
    const leaks = this.grades.filter(grade => grade.crack).length;
    let outside = 0;
    for (let i = 0; i < cells; i++) {
      if (!this.template[i] && this.colors[i] !== 3) outside++;
    }
    const detail = this.grades.reduce((sum, grade) => sum + 25 * grade.coverage + 50 * grade.fidelity, 0);
    const score = Math.max(0, Math.round((detail + 25 * sealed - 6 * leaks) / total - 100 * outside / cells));
    return { sealed, leaks, score, win: score >= WIN, master: score >= MASTER };
  }
}
