export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const halfField = 46;
export const trenchWidth = 11;
export const flightTime = 1.32;
export const spacing = 15;
const speed = 10;
const lead = 13;
const clearance = 2.2;

export function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function row(z, ...items) {
  return { z, items: items.map(([kind, x, width]) => ({ kind, x, width })) };
}

export const fields = [
  {
    name: 'Gullhaven', sea: 'coast', seed: 11, length: 148, recovery: 4,
    inlet: 6, opening: 38,
    rows: [
      row(38, ['wall', -31, 21], ['scarecrow', 30, 6]),
      row(76, ['barn', -6, 16], ['fence', -34, 22], ['rocks', 36, 15]),
      row(110, ['hedge', -25, 22], ['silo', 30, 10]),
    ],
  },
  {
    name: 'Flint Abbey', sea: 'haven', seed: 29, length: 201, recovery: 3.8,
    inlet: -11, opening: 29,
    rows: [
      row(43, ['silo', -32, 10], ['hedge', 6, 24], ['fence', 37, 18]),
      row(83, ['wall', -25, 29], ['scarecrow', 1, 7], ['barn', 34, 17]),
      row(122, ['fence', -34, 23], ['rocks', 13, 25]),
      row(162, ['barn', -35, 16], ['wall', 9, 25], ['silo', 35, 10]),
    ],
  },
  {
    name: 'Rosewater Reach', sea: 'shoal', seed: 71, length: 235, recovery: 3.6,
    inlet: 13, opening: 23,
    rows: [
      row(48, ['barn', -26, 16], ['rocks', 0, 17], ['scarecrow', 33, 7]),
      row(88, ['silo', -37, 11], ['wall', 8, 23], ['fence', 34, 21]),
      row(124, ['hedge', -31, 24], ['barn', -4, 17], ['wall', 35, 21]),
      row(160, ['fence', -35, 20], ['silo', 3, 12], ['hedge', 31, 28]),
      row(195, ['rocks', -32, 20], ['wall', -3, 25], ['scarecrow', 36, 7]),
    ],
  },
];

// Keep a swimmable corridor across consecutive rows, even at the widest bends.
export function harvest(seed) {
  const random = randomSource(seed);
  const pick = a => a[Math.floor(random() * a.length)];
  const name = pick(['Salt', 'Oat', 'Fox', 'Bell', 'Gold', 'Star', 'Red']) +
    pick(['combe', 'water', 'wick', 'mouth', 'haven', 'down', 'cliff']);
  const rows = [];
  let x = 0, z = 0;
  for (let i = 0, count = 4 + Math.floor(random() * 3); i < count; i++) {
    z += 39 + Math.floor(random() * 10);
    x = clamp(x + (x > 0 ? -1 : 1) * (11 + Math.floor(random() * 10)), -18, 18);
    const wide = pick(['hedge', 'fence', 'wall']);
    const narrow = pick(['silo', 'rocks', 'barn', 'scarecrow']);
    const side = random() < .5 ? -1 : 1;
    const items = [[wide, x + side * 22, 22], [narrow, x - side * 17, 13]];
    const edge = -Math.sign(x) * 38;
    if (Math.abs(x) > 6 && items.every(([, cx, w]) => Math.abs(cx - edge) > 9 + w / 2)) {
      items.push([pick(['rocks', 'fence', 'wall']), edge, 16]);
    }
    rows.push(row(z, ...items.filter(([, cx]) => Math.abs(cx) <= halfField)));
  }
  return {
    seed, name, rows, length: z + 43, sea: pick(fields).sea,
    recovery: 3.65 + random() * .4, inlet: Math.round(x * -.45), opening: 23 + random() * 8,
  };
}

export function obstruction(row, x, extra = 0) {
  return row.items.find(item => Math.abs(item.x - x) < item.width / 2 + clearance + extra);
}

function nextSlope(slope, offset, bending) {
  const turn = bending ? 1.3 : .72;
  const target = clamp(offset / (bending ? 5 : 8), -turn, turn);
  return slope + clamp(target - slope, -turn * .21, turn * .21);
}

export const losses = {
  calf: ['The wheat stood up', 'Turn the mill left to hurry the calf before the trench closes.'],
  shore: ['A rocky landing', 'Aim between the two red pennants to reach open water.'],
  edge: ['Beyond the field', 'Keep the wind inside the fence posts.'],
  barn: ['Too close to the barn', 'Bend the wind earlier. She can’t turn in a cut trench.'],
  wall: ['A stone wall', 'Curve the wind through a gap before the trench reaches the wall.'],
  rocks: ['Caught on the rocks', 'Sweep around the rocks while the wind is still ahead of her.'],
  hedge: ['Into the windbreak', 'Curve the next stretch away from the trees.'],
  silo: ['A grain silo', 'Start your turn before the wind reaches the silo.'],
  scarecrow: ['A straw sentry', 'Leave a little room on either side of the scarecrow.'],
  fence: ['Fenced in', 'Sweep around the end of the fence before the wind gets there.'],
};

export class Crossing {
  constructor(field) {
    this.field = field;
    this.phase = 'ready';
    this.time = this.power = this.mother = this.aim = this.slope = 0;
    this.calf = -17;
    this.boost = this.bend = this.cooldown = this.spin = this.angle = 0;
    this.leaps = [null, null];
    this.splashes = 0;
    this.points = [0];
    this.passed = [0];
    this.nextRow = 0;
  }

  get tip() { return this.points.length - 1; }
  get remaining() { return this.field.length - this.mother; }
  get safety() { return this.field.recovery - this.age(this.calf); }

  x(z) {
    z = clamp(z, 0, this.tip);
    const i = Math.floor(z);
    return mix(this.points[i], this.points[i + 1] ?? this.points[i], z - i);
  }

  age(z) {
    if (z > this.mother) return 0;
    if (z < 0) return this.time - z / speed;
    const i = Math.floor(z);
    const next = this.passed[i + 1];
    return this.time - (next === undefined ? this.passed[i] : mix(this.passed[i], next, z - i));
  }

  get ahead() {
    return this.field.rows.find(r => r.z > this.tip);
  }

  get threat() {
    const row = this.ahead;
    if (row && row.z - this.tip <= 37) return obstruction(row, this.aim);
  }

  // Clockwise catches the nearest clear crosswind. It only affects uncut stalks.
  curveTarget() {
    const row = this.ahead;
    if (!row) return this.field.inlet;
    const origin = this.x(this.tip);
    // A clear aim point may still take us through an obstacle on the way.
    const clearBend = aim => {
      let x = origin, slope = this.slope;
      for (let z = this.tip; z < row.z; z++) {
        slope = nextSlope(slope, aim - x, true);
        x += slope;
        if (Math.abs(x) > halfField) return false;
      }
      return !obstruction(row, x);
    };
    let best, score = Infinity;
    for (const margin of [5, 2, 0]) {
      for (let x = -39; x <= 39; x++) {
        if (obstruction(row, x, margin)) continue;
        const cost = Math.abs(origin - x) + Math.abs(x - this.aim) * .25 + Math.abs(x) * .25;
        if (cost < score && clearBend(x)) {
          score = cost;
          best = x;
        }
      }
      if (best !== undefined) break;
    }
    if (best === undefined) return this.aim;
    if (Math.abs(origin - best) > 2) return best;
    const offset = origin > 0 ? -9 : 9;
    const next = this.field.rows[this.field.rows.indexOf(row) + 1];
    const options = [best + offset, best - offset].filter(x =>
      Math.abs(x) <= 39 && !obstruction(row, x, 3) && clearBend(x));
    options.push(best);
    return options.find(x => !next || !obstruction(next, x, 2)) ?? options[0];
  }

  turn(direction) {
    if (this.phase !== 'running' || this.cooldown > 0 || this.leaps[1] !== null) return false;
    if (direction > 0) {
      if (this.tip >= this.field.length) return false;
      this.aim = this.curveTarget();
      this.bend = 2.65;
    } else {
      this.boost = 2.6;
    }
    this.spin = direction * 8.5;
    this.cooldown = .6;
    return true;
  }

  cut() {
    // One centreline sample per metre. No later input can edit these samples.
    const end = Math.min(this.field.length, Math.ceil(this.mother + lead * this.power));
    while (this.tip < end) {
      const x = this.points[this.tip];
      this.slope = nextSlope(this.slope, this.aim - x, this.bend > 0);
      this.points.push(x + this.slope);
    }
  }

  fail(reason) {
    this.phase = 'lost';
    this.reason = reason;
  }

  advance(dt, blowing) {
    const { length, rows, inlet, opening } = this.field;
    this.boost = Math.max(0, this.boost - dt);
    this.bend = Math.max(0, this.bend - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.angle += this.spin * dt;
    this.spin *= Math.exp(-1.65 * dt);
    const wind = blowing || this.bend > 0 || this.boost > 0;
    this.power = clamp(this.power + dt * (wind ? 2.5 : -1.45), 0, 1);
    if (this.phase === 'ready') {
      if (this.power < .65) return;
      this.phase = 'running';
    }
    this.time += dt;
    if (this.power >= .65) this.cut();
    if (this.mother < length) {
      const last = this.mother;
      const gradient = this.x(last + 1) - this.x(last);
      this.mother = Math.min(this.tip, last + dt * speed / Math.hypot(1, gradient));
      if (Math.floor(this.mother) !== Math.floor(last)) this.passed.push(this.time);
      if (Math.abs(this.x(this.mother)) > halfField) return this.fail('edge');
      const r = rows[this.nextRow];
      if (r && this.tip >= r.z && this.mother >= r.z - 4) {
        const hit = obstruction(r, this.x(r.z));
        if (hit) return this.fail(hit.kind);
        this.nextRow++;
      }
      if (this.mother >= length) {
        if (Math.abs(this.x(length) - inlet) > opening / 2) return this.fail('shore');
        this.leaps[0] = this.time;
      }
    }
    if (this.calf < length) {
      const pace = this.boost > 0 ? 17 : 7.45 * (this.leaps[0] !== null ? 1 : this.power);
      const slope = this.x(this.calf + 1) - this.x(this.calf);
      const limit = this.mother < length ? this.mother - spacing : length;
      this.calf = Math.min(limit, this.calf + dt * pace / Math.hypot(1, slope));
      if (this.safety <= 0) return this.fail('calf');
      if (this.calf >= length) this.leaps[1] = Math.max(this.time, this.leaps[0] + flightTime + .45);
    }
    if (this.time >= (this.leaps[this.splashes] ?? Infinity) + flightTime) this.splashes++;
    if (this.splashes === 2 && this.time - this.leaps[1] >= flightTime + 1.6) this.phase = 'won';
  }

  step(seconds, blowing) {
    while (seconds > 0 && (this.phase === 'ready' || this.phase === 'running')) {
      const dt = Math.min(seconds, 1 / 90);
      this.advance(dt, blowing);
      seconds -= dt;
    }
  }
}
