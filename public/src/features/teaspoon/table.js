export const width = 960;
export const height = 720;
export const radius = 25;
export const hem = 24;
export const step = 1 / 120;
export const LADLE = 5;

const kinds = ['spoon', 'spoon', 'spoon', 'knife', 'fork', 'ladle'];
const lengths = { spoon: 163, ladle: 207, knife: 215, fork: 187 };

// Spoons pivot at the center of their bowl, other utensils at their midpoint.
// Each rail is [start x, start y, travel x, travel y, angle toward handle].
export const courses = [
  {
    name: 'Morning Teaspoon', par: 3,
    compass: [475, 372], start: [267, 568], star: [63, 102], bowl: [835, 102],
    coffee: [770, 566], toast: [234, 222], jam: [345, 476], butter: [643, 219],
    rails: [
      [242, 372, 75, 0, 149], [475, 172, 0, 66, 183], [475, 546, 0, 72, 23],
      [232, 604, 0, 62, 0], [150, 56, 99, 0, 0], [737, 372, -141, 0, 30],
    ],
  },
  {
    name: 'Butter Knife Bank', par: 4,
    compass: [475, 337], start: [350, 52], star: [219, 631], bowl: [837, 617],
    coffee: [235, 180], toast: [716, 166], jam: [77, 610], butter: [662, 476],
    rails: [
      [244, 337, 73, 0, 201], [475, 165, 0, -87, -17], [475, 553, 0, -80, 17],
      [237, 480, -132, 0, 44], [302, 670, 0, -74, 0], [733, 337, -137, 0, -14],
    ],
  },
  {
    name: 'Sunday Brunch Ladle', par: 5,
    compass: [426, 346], start: [632, 439], star: [891, 98], bowl: [115, 102],
    coffee: [205, 572], toast: [770, 343], jam: [321, 175], butter: [163, 253],
    rails: [
      [655, 346, -71, 0, -51], [426, 139, 0, 72, 16], [426, 520, 0, 76, 27],
      [750, 575, 113, 0, 90], [636, 474, -142, 0, 180], [203, 346, 102, 0, 150],
    ],
  },
];

export const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

function utensil(rail, index) {
  const [x, y, dx, dy, degrees] = rail;
  const kind = kinds[index];
  const angle = degrees * Math.PI / 180;
  const length = lengths[kind];
  const head = kind === 'spoon' ? 27 : kind === 'ladle' ? 38 : 0;
  const offset = head || length / 2;
  return {
    kind, index, x, y, dx, dy, head, length, angle, offset,
    ux: Math.cos(angle), uy: Math.sin(angle), position: 0, target: 0,
  };
}

export function along(piece, distance) {
  return [piece.x + distance * piece.ux, piece.y + distance * piece.uy];
}

// Closest point on the utensil's axis, from the working end to the handle.
export function contact(piece, x, y, inset = 0) {
  const d = (x - piece.x) * piece.ux + (y - piece.y) * piece.uy;
  return along(piece, clamp(d, inset - piece.offset, piece.length - piece.offset - inset));
}

export function nearest(pieces, [cx, cy]) {
  let best = Infinity, active;
  for (const piece of pieces) {
    if (!piece.head) continue;
    const d = Math.hypot(piece.x - cx, piece.y - cy);
    if (d < best) {
      active = piece;
      best = d;
    }
  }
  return active;
}

export function bearing(piece, [cx, cy]) {
  return Math.atan2(piece.y - cy, piece.x - cx);
}

export const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Breakfast {
  constructor(course = 0, sound = () => {}) {
    this.course = course;
    this.plan = courses[course];
    this.sound = sound;
    this.history = [];
    this.pieces = this.plan.rails.map(utensil);
    this.moves = 0;
    this.phase = 'play';
    this.time = 0;
    this.braced = false;
    this.departed = false;
    this.braceTime = 0;
    this.bounce = 0;
    this.lock = nearest(this.pieces, this.plan.compass).index;
    this.angle = bearing(this.pieces[this.lock], this.plan.compass);
    const [x, y] = this.plan.start;
    this.ball = { x, y, vx: 0, vy: 0, roll: 0 };
  }

  move(index, target, gesture) {
    if (this.phase !== 'play') return;
    const piece = this.pieces[index];
    target = clamp(target, 0, 1);
    if (target === piece.target) return;
    if (!gesture || gesture !== this.gesture) {
      const { pieces, ball, moves, braced, departed, braceTime, angle, lock } = this;
      this.history.push({
        pieces: pieces.map(p => ({ ...p })), ball: { ...ball },
        moves, braced, departed, braceTime, angle, lock,
      });
      if (this.history.length > 64) this.history.shift();
      this.moves++;
      this.gesture = gesture;
      this.sound('slide');
    }
    piece.target = target;
    if (index === LADLE && target > 0 && !this.braced) {
      piece.target = 1;
      this.phase = 'spill';
      this.time = 0;
      this.sound('spill');
    }
  }

  toggle(index) {
    this.move(index, this.pieces[index].target > 0.5 ? 0 : 1);
  }

  undo() {
    const state = this.history.pop();
    if (!state) return;
    Object.assign(this, state);
    this.gesture = null;
    this.phase = 'play';
    this.time = this.bounce = 0;
    this.sound('undo');
  }

  advance() {
    this.time += step;
    if (this.phase === 'won') return;
    this.bounce = Math.max(0, this.bounce - step);

    for (const p of this.pieces) {
      const speed = p.index === LADLE && this.phase === 'spill' ? 1280 : 468;
      const max = step * speed / Math.hypot(p.dx, p.dy);
      const change = clamp(p.target - p.position, -max, max);
      p.position += change;
      p.x = this.plan.rails[p.index][0] + p.dx * p.position;
      p.y = this.plan.rails[p.index][1] + p.dy * p.position;
      p.vx = p.dx * change / step;
      p.vy = p.dy * change / step;
    }
    const active = nearest(this.pieces, this.plan.compass);
    if (this.lock !== active.index) {
      this.lock = active.index;
      this.sound('tick');
    }
    const delta = turn(bearing(active, this.plan.compass) - this.angle);
    const sweep = step * (this.phase === 'spill' ? 17 : 6.8);
    this.angle += clamp(delta, -sweep, sweep);
    if (this.phase === 'spill' || !this.moves) return;

    const { star, bowl } = this.plan;
    const b = this.ball;
    if (this.braced && !this.departed) {
      this.braceTime += step;
      b.x += (star[0] - b.x) * 0.19;
      b.y += (star[1] - b.y) * 0.19;
      if (this.lock !== LADLE || Math.abs(delta) > sweep || this.braceTime < 0.22) return;
      this.departed = true;
    }

    // Use the actual moving needle, not the destination bearing.
    const drag = Math.exp(-2.75 * step);
    b.vx = (b.vx + Math.cos(this.angle) * 1390 * step) * drag;
    b.vy = (b.vy + Math.sin(this.angle) * 1390 * step) * drag;
    const x = b.x, y = b.y;
    b.x += b.vx * step;
    b.y += b.vy * step;
    this.collisions();
    b.roll += ((b.x - x) + (b.y - y) * 0.74) / radius;

    if (!this.braced && Math.hypot(b.x - star[0], b.y - star[1]) < 44) {
      this.braced = true;
      b.vx = b.vy = 0;
      this.sound('brace');
    }
    if (this.departed && Math.hypot(b.x - bowl[0], b.y - bowl[1]) < 67) {
      this.phase = 'won';
      this.time = 0;
      this.sound('plop');
    }
  }

  collide(x, y, size, rebound, vx = 0, vy = 0) {
    const b = this.ball;
    const d = Math.hypot(b.x - x, b.y - y);
    const depth = radius + size - d;
    if (depth <= 0) return;
    const nx = d ? (b.x - x) / d : 1, ny = d ? (b.y - y) / d : 0;
    b.x += nx * depth;
    b.y += ny * depth;
    const approach = (vx - b.vx) * nx + (vy - b.vy) * ny;
    if (approach <= 0) return;
    const push = approach * (approach > 48 ? 1 + rebound : 1);
    b.vx += nx * push;
    b.vy += ny * push;
    if (!this.bounce && approach > 132) {
      this.bounce = 0.14;
      this.sound('bank');
    }
  }

  collisions() {
    const b = this.ball;
    const { toast, coffee, butter, jam, compass, bowl } = this.plan;
    this.collide(...toast, 90, 0.34);
    this.collide(...coffee, 69, 0.3);
    this.collide(coffee[0] + 81, coffee[1], 16, 0.25);
    this.collide(...jam, 46, 0.32);
    this.collide(butter[0] + clamp(b.x - butter[0], -41, 41), butter[1], 43, 0.25);
    this.collide(...compass, 82, 0.23);
    if (!this.departed) this.collide(...bowl, 81, 0.24);
    for (const p of this.pieces) {
      if (p.head) this.collide(p.x, p.y, p.head - 5, 0.32, p.vx, p.vy);
      const r = p.head ? 7 : 11;
      const [x, y] = contact(p, b.x, b.y, r);
      this.collide(x, y, r, 0.27, p.vx, p.vy);
    }
    const low = radius + hem;
    for (const [axis, velocity, side] of [['x', 'vx', width], ['y', 'vy', height]]) {
      const limit = clamp(b[axis], low, side - low);
      if (limit === b[axis]) continue;
      b[axis] = limit;
      b[velocity] *= Math.abs(b[velocity]) > 55 ? -0.15 : 0;
    }
  }
}
