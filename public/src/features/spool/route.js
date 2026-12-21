export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const metres = n => (n / 10).toFixed(1) + ' m';
export const SEW_TIME = 1.32;
const STRIDE = 172;
const LACE = 58;

// Each position is the leading corner of a walkable surface. Pins are
// measured down its exposed face. The town's origin is its outgoing eave.
export const surfaces = {
  town:   { name: 'Rooftop',  width: 0,   rise: 0,   pins: [] },
  wall:   { name: 'Canyon',   width: 216, rise: 0,   pins: [180, 44] },
  loft:   { name: 'Tile roof', width: 254, rise: 0,  pins: [0] },
  garden: { name: 'Arcade',   width: 250, rise: 12,  pins: [0] },
  pier:   { name: 'Pier',     width: 238, rise: -17, pins: [0] },
};

const island = (kind, x, y, swell = 0, phase = 0) => ({ kind, x, y, swell, phase });
const square = [island('town', 0, 0)];

// Thread is counted in decimetres so what is quoted is exactly what comes off the spool.
export const districts = [
  {
    name: 'Bellavista', time: 50, thread: 112, people: 5, drift: 145,
    stages: [
      square,
      [island('wall', 185, -171)],
      [island('pier', 595, -148)],
    ],
  },
  {
    name: 'Orange Steps', time: 43, thread: 163, people: 6, drift: 166,
    stages: [
      square,
      [island('loft', 238, -142, 38), island('garden', 155, 131, 36, 3)],
      [island('wall', 623, -151, 30, 1)],
      [island('pier', 1022, -214)],
    ],
  },
  {
    name: 'The Narrows', time: 40, thread: 207, people: 8, drift: 200,
    stages: [
      square,
      [island('wall', 205, -136, 47, .5)],
      [island('loft', 570, -348, 38, 2), island('garden', 638, -59, 56, 4)],
      [island('wall', 1066, -254, 46, 1.5)],
      [island('pier', 1470, -158)],
    ],
  },
];

function freePosition(tile, stage, district, t) {
  const { x, y, swell, phase } = tile;
  const loose = 1 - stage / (district.stages.length - 1);
  return {
    x: x - district.drift * loose * t / district.time + swell * Math.sin(t * 1.12 + phase),
    y: y + 6 * loose * Math.sin(t * .94 + stage) + swell * .45 * Math.sin(t * 1.12 + phase + 1.5),
    kind: tile.kind, stage,
  };
}

export function exit(tile) {
  const { width, rise } = surfaces[tile.kind];
  return { x: tile.x + width, y: tile.y + rise };
}

function choices(district, stage, from, t) {
  return district.stages[stage].flatMap((tile, branch) => {
    const target = freePosition(tile, stage, district, t);
    return surfaces[tile.kind].pins.map(depth => {
      const pin = { ...target, y: target.y + depth, branch, depth };
      // Eight passes of silk plus one metre for the two end knots.
      pin.cost = 10 + Math.ceil(distance(from, pin) / 5.2);
      return pin;
    });
  });
}

export function pull(progress) {
  const t = clamp((progress - .62) / .38, 0, 1);
  return 1 - (1 - t) ** 2 * (1 - 2.7 * t);
}

// A single continuous and reversible path for the tailor and every follower.
// The tangent, not a canned sprite rotation, supplies gravity around both folds.
export function onRoute(points, at) {
  const locate = s => {
    if (s < 0) {
      const { x, y } = points[0];
      const back = Math.min(248, -s);
      return { x: x - back, y: y + Math.min(23, back * .16) - Math.max(0, back - 165) * .09 };
    }
    for (let i = 1; i < points.length; ++i) {
      const a = points[i - 1], b = points[i];
      if (s <= b.s) {
        const u = (s - a.s) / (b.s - a.s);
        return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) };
      }
    }
    return points.at(-1);
  };
  const left = locate(at - 22), right = locate(at + 22);
  return { ...locate(at), angle: Math.atan2(right.y - left.y, right.x - left.x) };
}

export class Rescue {
  constructor(index) {
    this.district = districts[index];
    this.index = index;
    this.time = 0;
    this.thread = this.district.thread;
    this.seams = [];
    this.mode = 'choose';
    this.saved = 0;
    this.travel = -55;
    this.walkers = Array.from({ length: this.district.people + 1 }, (_, i) => -55 - Math.min(34, 190 / this.district.people) * i);
    this.moving = this.walkers.map(() => 0);
    this.floor = this.travel;
    this.auto = false;
    this.result = null;
    this.nextCheck = 0;
  }

  get remaining() { return this.district.time - this.time; }
  get progress() {
    return this.mode === 'sewing' ? Math.min(1, (this.time - this.seams.at(-1).start) / SEW_TIME) : 1;
  }
  get canSnip() { return this.mode === 'cross' && this.travel === this.floor && !this.auto; }
  get spool() {
    const winding = this.mode === 'sewing' ? (1 - this.progress) * this.seams.at(-1).cost : 0;
    return (this.thread + winding) / this.district.thread;
  }
  get options() {
    if (this.mode !== 'choose') return [];
    const i = this.seams.length;
    const from = this.district.stages[i][this.seams.at(-1)?.branch ?? 0];
    return choices(this.district, i + 1, exit(freePosition(from, i, this.district, this.time)), this.time);
  }

  stitch(index) {
    const pin = this.options[index];
    if (this.result || !pin || pin.cost > this.thread) return false;
    this.thread -= pin.cost;
    this.seams.push({ ...pin, start: this.time });
    this.mode = 'sewing';
    this.floor = this.travel;
    this.nextCheck = 0;
    return true;
  }

  snip() {
    if (this.result || !this.canSnip) return false;
    this.thread += this.seams.pop().cost;
    this.mode = 'choose';
    return true;
  }

  layout() {
    const { stages } = this.district;
    const islands = stages.map((row, i) => row.map(tile => freePosition(tile, i, this.district, this.time)));
    const route = islands.map((row, i) => row[this.seams[i - 1]?.branch ?? 0]);
    const links = [];
    // Each cinch draws the whole connected town to the new edge. Its
    // stitches keep stretching under the pull of the departing island.
    for (let i = this.seams.length - 1; i >= 0; i--) {
      const seam = this.seams[i], a = route[i], b = route[i + 1];
      const end = { x: b.x, y: b.y + seam.depth };
      const k = i === this.seams.length - 1 ? pull(this.progress) : 1;
      const tension = (this.time - seam.start) / this.district.time;
      const start = exit(a);
      a.x += (end.x - start.x - LACE - tension * 25) * k;
      a.y += (end.y - start.y) * k;
      links[i] = { a: exit(a), b: end, stage: i, wall: b.kind === 'wall', tension };
    }
    const points = [{ ...exit(route[0]), s: 0, kind: 'town' }];
    function add(p, kind) {
      const prev = points.at(-1);
      points.push({ ...p, kind, s: prev.s + distance(p, prev) });
    }
    for (const link of links) {
      const tile = route[link.stage + 1];
      add(link.b, 'silk');
      if (link.wall) add(tile, 'wall');
      add(exit(tile), tile.kind);
    }
    return { islands, route, links, points };
  }

  // A briefly unaffordable eyelet may swing back within range. One full
  // oscillation suffices: the underlying gap only widens from then on.
  outOfThread() {
    if (this.mode !== 'choose') return false;
    const stage = this.seams.length;
    const tile = this.district.stages[stage][this.seams.at(-1)?.branch ?? 0];
    for (let dt = 0; dt < Math.min(this.remaining, 6.8); dt += .05) {
      const t = this.time + dt;
      const from = exit(freePosition(tile, stage, this.district, t));
      if (choices(this.district, stage + 1, from, t).some(pin => pin.cost <= this.thread)) return false;
    }
    return true;
  }

  advance(dt, direction = 0) {
    if (this.result || dt <= 0) return [];
    const events = [];
    while (dt > 0 && !this.result) {
      const step = Math.min(dt, this.remaining, 1 / 30);
      dt -= step;
      this.time += step;
      if (this.remaining <= 0) {
        this.result = 'drift';
        break;
      }
      if (this.mode === 'choose' && this.seams.length && this.time >= this.nextCheck) {
        this.nextCheck = this.time + .25;
        if (this.outOfThread()) {
          this.result = 'thread';
          break;
        }
      }
      if (this.mode === 'sewing' && this.progress >= 1) {
        this.mode = 'cross';
        events.push('cinch');
      }
      if (this.mode === 'cross' || this.mode === 'landing') {
        const { points } = this.layout();
        const final = this.seams.length === this.district.stages.length - 1;
        const limit = points.at(-1).s - (final ? 8 : 30);
        if (this.mode === 'cross') {
          const dir = this.auto ? 1 : direction;
          this.travel = clamp(this.travel + dir * STRIDE * step, this.floor, limit);
          if (this.travel === limit) {
            this.mode = final ? 'landing' : 'choose';
            this.auto = false;
            events.push('edge');
            if (this.outOfThread()) this.result = 'thread';
          }
        }
        const landing = this.mode === 'landing';
        if (landing) this.travel = limit;
        const before = this.saved;
        for (let i = 0; i < this.walkers.length; ++i) {
          const spacing = i * (landing ? 23 : 41);
          const target = Math.max(this.travel - spacing, -55 - i * 190 / this.district.people);
          const pace = step * (i && final ? 116 : STRIDE);
          const delta = clamp(target - this.walkers[i], direction < 0 ? -pace : 0, pace);
          this.moving[i] = Math.sign(delta);
          this.walkers[i] += delta;
          if (i && landing && this.walkers[i] >= target - .1) this.saved = Math.max(i, this.saved);
        }
        if (this.saved > before) events.push('safe');
        if (this.saved === this.district.people) this.result = 'safe';
      } else {
        this.moving.fill(0);
      }
    }
    return events;
  }
}
