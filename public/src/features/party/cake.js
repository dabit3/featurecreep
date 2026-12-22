// The whole top of the cake is a unit disk. Screen foreshortening belongs
// to the renderer, never to cutting, weighing or rolling.
export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
export const radians = degrees => degrees * Math.PI / 180;
export const guests = [
  { name: 'Mia', wish: 'Icing', icon: 'rosette', art: 'icing' },
  { name: 'Leo', wish: 'Berries', icon: 'strawberry', art: 'berries' },
  { name: 'Jo', wish: 'Biggest', icon: 'slice', art: 'size' },
];

const icing = angles => angles.map(angle => ({
  x: .815 * Math.cos(radians(angle)), y: .815 * Math.sin(radians(angle)), kind: 'rosette',
}));

function cluster(...positions) {
  const kinds = ['strawberry', 'blueberry', 'raspberry'];
  return positions.map(([x, y, type], i) => ({
    x, y, kind: kinds[type], radius: [.103, .064, .084][type],
    spin: ((i * 37) % 76 - 38) / 60, vx: 0, vy: 0, lift: 0, vz: 0,
  }));
}

export const cakes = [
  {
    name: 'Berry Blush', art: 'cake', goals: [3, 4, 38],
    icing: icing([12, 54, 92, 125, 157, 190, 221, 257]),
    berries: cluster([-.56, -.24, 0], [-.49, -.48, 1], [-.55, .26, 2],
      [-.12, .64, 1], [.08, -.24, 1], [.32, -.52, 0], [.53, -.36, 2],
      [.59, -.12, 1], [.32, .2, 0], [.56, .38, 2]),
  },
  {
    name: 'Lemon Drop', art: 'lemon', goals: [4, 5, 40],
    icing: icing([3, 43, 70, 117, 154, 207, 235, 261, 287, 314]),
    berries: cluster([-.55, .25, 1], [-.33, .46, 0], [-.05, .53, 2],
      [.2, .63, 1], [.18, .3, 0], [.49, .28, 2], [.58, .06, 1],
      [-.33, -.28, 0], [-.56, -.13, 2], [.13, -.47, 2], [.37, -.4, 1]),
  },
  {
    name: 'Lilac Cloud', art: 'lilac', goals: [4, 6, 43],
    icing: icing([336, 1, 28, 55, 85, 128, 174, 209, 241, 286]),
    berries: cluster([-.68, -.05, 1], [-.46, -.33, 2], [-.24, -.53, 0],
      [.07, -.64, 1], [.27, -.48, 2], [.49, -.26, 0], [.64, .02, 1],
      [-.13, .29, 2], [.13, .43, 0], [-.31, .51, 1], [-.49, .31, 0], [.35, .26, 1]),
  },
  {
    name: 'Cocoa Crush', art: 'cocoa', goals: [5, 7, 46],
    icing: icing([12, 47, 76, 99, 123, 147, 170, 203, 231, 270, 301, 334]),
    berries: cluster([-.49, -.33, 0], [-.25, -.53, 1], [.04, -.48, 2],
      [.31, -.38, 0], [.54, -.26, 1], [.64, -.02, 2], [.41, .04, 1],
      [.43, .29, 0], [-.23, .21, 2], [-.47, .29, 1], [-.05, .47, 0],
      [.17, .58, 1], [-.58, -.02, 2]),
  },
];

function piece(points, bounds) {
  let area = 0, x = 0, y = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const cross = p.x * q.y - q.x * p.y;
    area += cross;
    x += (p.x + q.x) * cross;
    y += (p.y + q.y) * cross;
  }
  return { points, bounds, area: area / 2, x: x / (3 * area), y: y / (3 * area) };
}

export const whole = piece(Array.from({ length: 180 }, (_, i) => ({
  x: Math.cos(radians(i * 2)), y: Math.sin(radians(i * 2)),
})), []);

export function knife(degrees, offset) {
  const angle = radians(degrees);
  return { degrees, offset, nx: Math.cos(angle), ny: Math.sin(angle) };
}

export function through(a, b) {
  const degrees = Math.atan2(a.x - b.x, b.y - a.y) * 180 / Math.PI;
  const line = knife(degrees, 0);
  line.offset = a.x * line.nx + a.y * line.ny;
  return line;
}

const distance = (point, line) => point.x * line.nx + point.y * line.ny - line.offset;
const contains = (slice, point) => slice.bounds.every(({ line, sign }) =>
  (distance(point, line) >= 0 ? 1 : -1) === sign);

function split(slice, line) {
  const { points, bounds } = slice;
  const left = [], right = [], seam = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const a = distance(p, line), b = distance(q, line);
    (a < 0 ? left : right).push(p);
    if ((a < 0) === (b < 0)) continue;
    const t = a / (a - b);
    const hit = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    left.push(hit);
    right.push(hit);
    seam.push(hit);
  }
  if (seam.length !== 2) return null;
  const parts = [piece(left, [...bounds, { line, sign: -1 }]),
    piece(right, [...bounds, { line, sign: 1 }])];
  if (!parts.every(part => part.area >= whole.area * .045)) return null;
  const [a, b] = seam;
  if ((b.y - a.y) * line.nx < (b.x - a.x) * line.ny) seam.reverse();
  return { seam, parts };
}

// A drag from off the cake selects the piece it enters at the rim,
// even when that piece is too small to split. Keyboard cuts use the longest chord.
export function cut(slices, line, start) {
  if (slices.length >= 3) return null;
  if (start && slices.length > 1 && Math.hypot(start.x, start.y) > 1) {
    const chord = split(whole, line);
    if (!chord) return null;
    const [a, b] = chord.seam;
    const away = p => Math.hypot(p.x - start.x, p.y - start.y);
    const [near, far] = away(a) < away(b) ? [a, b] : [b, a];
    // Sample just inside in case the knife enters exactly at a seam endpoint.
    start = { x: near.x + (far.x - near.x) * 1e-9, y: near.y + (far.y - near.y) * 1e-9 };
  }
  let best = null, longest = -1;
  for (const slice of slices) {
    if (start && !contains(slice, start)) continue;
    const hit = split(slice, line);
    if (!hit) continue;
    const [a, b] = hit.seam;
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (length > longest) {
      longest = length;
      best = { line, seam: hit.seam, slices: [...slices.filter(p => p !== slice), ...hit.parts] };
    }
  }
  return best;
}

export function nextKnife(cuts) {
  if (!cuts.length) return knife(0, -.4);
  const { degrees, offset } = cuts[0].line;
  return knife(degrees, offset < 0 ? Math.max(.1, offset + .48) : Math.min(-.1, offset - .48));
}

export function portions(cake, slices, berries) {
  return slices.map(slice => ({
    slice,
    icing: cake.icing.filter(p => contains(slice, p)),
    berries: berries.filter(p => contains(slice, p)),
    size: Math.round(slice.area / whole.area * 100),
  })).sort((a, b) => a.slice.area - b.slice.area);
}

// The biggest piece is the one they fight over. Compare shares, not
// raw units: e.g. 5 of 10 berries beats 4 of 9 swirls and 43% of cake.
export function serving(cake, slices, berries) {
  const pieces = portions(cake, slices, berries);
  const biggest = pieces.at(-1);
  const heat = [biggest.icing.length / cake.icing.length, biggest.berries.length / berries.length,
    biggest.slice.area / whole.area];
  // Keep Jo, then Mia first on ties despite floating-point area summation.
  const order = [2, 0, 1].sort((a, b) => Math.abs(heat[b] - heat[a]) < 1e-12 ? 0 : heat[b] - heat[a]);
  const turns = pieces.length < 3 ? [] : pieces.map((portion, i) => {
    const from = order[i], to = order[(i + 1) % 3];
    const amount = [portion.icing.length, portion.berries.length, portion.size][to];
    const grin = amount >= cake.goals[to] && (to !== 2 || portion === biggest);
    return { from, to, portion, amount, grin };
  });
  return { pieces, heat, order, turns };
}

export const fps = 100;
export const rollDuration = 1.4;
export const incline = t => Math.sin(Math.PI * clamp(t / .8, 0, 1));

function rebound(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const r = a.radius + b.radius;
  if (dx * dx + dy * dy >= r * r) return;
  const d = Math.hypot(dx, dy) || 1e-8;
  const x = dx / d, y = dy / d;
  const fraction = b.radius ** 2 / (a.radius ** 2 + b.radius ** 2);
  const approach = Math.max(0, (a.vx - b.vx) * x + (a.vy - b.vy) * y);
  for (const fruit of [a, b]) {
    const part = fruit === a ? -fraction : 1 - fraction;
    fruit.x += x * part * (r - d);
    fruit.y += y * part * (r - d);
    fruit.vx += x * part * approach * 1.48;
    fruit.vy += y * part * approach * 1.48;
  }
}

function rim(fruit) {
  const d = Math.hypot(fruit.x, fruit.y), limit = 1 - fruit.radius;
  if (d <= limit) return;
  const x = fruit.x / d, y = fruit.y / d;
  const out = Math.max(0, fruit.vx * x + fruit.vy * y);
  fruit.x = x * limit;
  fruit.y = y * limit;
  fruit.vx -= x * out * 1.46;
  fruit.vy -= y * out * 1.46;
  fruit.vz = Math.max(fruit.vz, out * .32);
}

// Integrate at a fixed rate so aiming dots, reduced motion and a slow
// frame during a ricochet all agree on who gets the last blueberry.
export function roll(cake, cuts, aim) {
  const path = [cake.berries];
  const dx = Math.cos(radians(aim.degrees)), dy = Math.sin(radians(aim.degrees));
  for (let i = 1; i <= fps * rollDuration; i++) {
    const previous = path[i - 1], t = i / fps;
    const drag = Math.exp(-(t < .8 ? 2.7 : 10) / fps);
    const fruit = previous.map(p => {
      const accel = incline(t) * aim.power * .25 / fps * (.084 / p.radius) ** .35;
      const vx = (p.vx + dx * accel) * drag, vy = (p.vy + dy * accel) * drag;
      return { ...p, vx, vy, x: p.x + vx / fps, y: p.y + vy / fps };
    });
    fruit.forEach((p, j) => {
      for (let k = 0; k < j; k++) rebound(p, fruit[k]);
    });
    fruit.forEach((p, j) => {
      rim(p);
      const q = previous[j];
      for (const { line, seam: [a, b] } of cuts) {
        if (distance(q, line) * distance(p, line) > 0 ||
            (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) > .0001) continue;
        p.vz = Math.max(p.vz, Math.hypot(p.vx, p.vy) * .72);
      }
      p.vz -= 7 / fps;
      p.lift = Math.max(0, p.lift + p.vz / fps);
      if (!p.lift) p.vz = 0;
      p.spin += ((p.x - q.x) + .5 * (p.y - q.y)) / p.radius;
    });
    path.push(fruit);
  }
  return path;
}
