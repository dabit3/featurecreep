export const acts = [
  {
    name: 'Temple Gates', bpm: 80, beats: 8, moonBeats: 12, margin: 59,
    cues: [
      ['Low arch', -.66, .2],
      ['Mirror gate', .55, .55],
      ['Steal the moon', -.65, .91],
      ['Moon gate', .62, .3],
    ],
  },
  {
    name: 'High Moon', bpm: 96, beats: 6, moonBeats: 9, margin: 45,
    cues: [
      ['High arch', .64, .76],
      ['Narrow slit', .105, .37],
      ['Mirror gate', -.76, .6],
      ['Steal the moon', .56, .94],
      ['Moon gate', -.42, .47],
    ],
  },
  {
    name: 'Dawn Sprint', bpm: 112, beats: 4, moonBeats: 6, margin: 35,
    cues: [
      ['Mirror gate', .77, .29],
      ['High arch', -.44, .78],
      ['Narrow slit', -.095, .31],
      ['Mirror gate', .74, .68],
      ['Steal the moon', -.58, .93],
      ['Moon gate', .47, .52],
    ],
  },
];

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const numerals = ['I', 'II', 'III'];
export const hand = [.957, .006];
export const pivot = .481;

// Kelir at z=0, leather at z=1. A ray from the wick through the rod
// hits the screen at L + (P - L) * Lz / (Lz - Pz).
export function project(lamp, aspect, rod = 0) {
  const distance = 2 - 1.4 * lamp.depth;
  const scale = (distance + 1) / distance;
  const height = 255 * scale;
  // The dalang rolls the flat leather edge-on about its rod as the
  // light changes sides. The foreshortening is signed, not a sprite swap.
  const turn = -Math.sin(clamp(lamp.x / .27, -1, 1) * Math.PI / 2);
  const width = height * aspect * turn;
  const lean = -.105 * lamp.x * height;
  const x = rod + 148 * lamp.x * (1 - scale);
  const y = 918 + 46 * (1 - scale);
  const point = (u, v) => ({ x: x + (u - pivot) * width + (1 - v) * lean, y: y + (v - 1) * height });
  return { x, y, width, height, lean, point, tip: point(...hand) };
}

// Keep the two outside cut edges of every row, ignoring the small
// perforations in the leather. The same profile drives carving and hits.
export function traceEdges(pixels, width, height) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    let left = width, right = -1;
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 90) continue;
      left = Math.min(left, x);
      right = x;
    }
    if (right >= left) rows.push({ v: (y + .5) / height, left: left / width, right: (right + 1) / width });
  }
  return { aspect: width / height, rows };
}

function crossSection(pose, row) {
  const a = pose.point(row.left, row.v);
  const b = pose.point(row.right, row.v);
  return { y: a.y, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x) };
}

export function carve(figure, lamp, margin, shaped) {
  const pose = project(lamp, figure.aspect);
  const edges = figure.rows.map(row => crossSection(pose, row));
  const left = Math.min(...edges.map(row => row.left)) - margin;
  const right = Math.max(...edges.map(row => row.right)) + margin;
  const top = pose.y - pose.height - margin;
  const bottom = pose.y + margin;
  const walls = [];
  for (let y = top; y <= bottom; y += 5) {
    let lo = left, hi = right;
    if (shaped) {
      lo = Infinity;
      hi = -Infinity;
      for (const row of edges) {
        const dy = Math.abs(row.y - y);
        if (dy > margin + 7) continue;
        const extra = Math.sqrt((margin + 7) ** 2 - dy ** 2);
        lo = Math.min(lo, row.left - extra);
        hi = Math.max(hi, row.right + extra);
      }
    } else {
      const inset = Math.max(0, margin * 1.5 - (y - top));
      lo += inset;
      hi -= inset;
    }
    walls.push({ y, left: lo, right: hi });
  }
  return { pose, walls, top, bottom, left, right, radius: margin * 1.16 };
}

function checkGate(pose, figure, gate) {
  let hit = null, worst = 0;
  for (const row of figure.rows) {
    const { y, left, right } = crossSection(pose, row);
    const wall = gate.walls[clamp(Math.round((y - gate.top) / 5), 0, gate.walls.length - 1)];
    const spill = Math.max(gate.top - y, y - gate.bottom, wall.left - left, right - wall.right);
    if (spill > worst) {
      worst = spill;
      const x = wall.left - left > right - wall.right ? left : right;
      const part = Math.hypot(x - pose.tip.x, y - pose.tip.y) < 55 ? 'Hand'
        : row.v < .32 ? 'Crown' : row.v < .65 ? 'Arm' : row.v < .9 ? 'Sash' : 'Foot';
      hit = { x, y, part };
    }
  }
  if (hit) return hit;
  return touches(pose.tip, gate.pose.tip, gate.radius) ? null : { ...pose.tip, part: 'Seal' };
}

function touches(a, b, radius) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= radius;
}

export function steer(lamp, x, depth) {
  lamp.x = clamp(x, -1, 1);
  lamp.depth = clamp(depth, 0, 1);
}

export class Lakon {
  constructor(number, figure) {
    this.number = number;
    this.act = acts[number];
    this.figure = figure;
    this.lamp = { x: -.33, depth: .71 };
    this.beat = 0;
    this.phase = 'playing';
    this.last = this.act.cues.length - 1;
    this.sunrise = this.last * this.act.beats + this.act.moonBeats;
    this.enter(0);
  }

  enter(index) {
    this.index = index;
    this.start = this.beat;
    const [name, x, depth] = this.act.cues[index];
    this.name = name;
    this.target = { x, depth };
    this.moon = index === this.last - 1;
    this.carrying = index === this.last;
    this.end = this.moon ? this.sunrise : this.nextGong;
    this.gate = carve(this.figure, this.target, this.act.margin, name.endsWith('gate'));
    this.assess();
  }

  assess() {
    this.pose = project(this.lamp, this.figure.aspect);
    this.hit = this.moon ? null : checkGate(this.pose, this.figure, this.gate);
    this.aligned = this.moon ? touches(this.pose.tip, this.gate.pose.tip, this.gate.radius) : !this.hit;
  }

  get approach() {
    if (this.moon || this.phase !== 'playing') return 0;
    return Math.max(0, 1 - (this.beat - this.start) / 2) ** 3;
  }

  get nextGong() {
    return Math.ceil(this.beat) + this.act.beats;
  }

  get tooLate() {
    return (this.moon ? this.nextGong : this.end) >= this.sunrise;
  }

  get hint() {
    if (this.tooLate) return 'Sunrise before the gong';
    if (this.aligned) return this.moon ? 'Moon caught' : 'Hold until the gong';
    const dx = this.target.x - this.lamp.x;
    const dy = this.target.depth - this.lamp.depth;
    const slide = dx < 0 ? 'Slide left' : 'Slide right';
    const zoom = dy > 0 ? 'Up to stretch' : 'Down to shrink';
    if (Math.abs(dx) < .015) return zoom;
    if (Math.abs(dy) < .025) return slide;
    return slide + ' · ' + zoom.toLowerCase();
  }

  advance(seconds) {
    if (this.phase !== 'playing') return;
    this.beat = Math.min(this.beat + seconds * this.act.bpm / 60, this.end, this.sunrise);
    this.assess();
    if (this.beat >= this.sunrise) this.phase = 'dawn';
    else if (this.moon && this.aligned) this.enter(this.last);
    else if (this.beat >= this.end) {
      if (!this.aligned) this.phase = 'clipped';
      else if (this.carrying) this.phase = 'won';
      else this.enter(this.index + 1);
    }
  }
}
