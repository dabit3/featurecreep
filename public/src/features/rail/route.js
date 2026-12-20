// All paper geometry is in stock coordinates. The renderer turns the sheet
// (not the screen or the simulation) to fit portrait and westbound journeys.
export const LONG = 1100;
export const SHORT = 680;
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const lerp = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const smooth = t => t * t * (3 - 2 * t);

const stations = [
  'Wren Park', 'Supper Quay', 'Bellflower', 'Kettle Hill',
  'Parasol Row', 'Lantern Pier', 'Apricot Gate', 'Pocket Square',
  'Starling', 'Milk Street', 'Thimblewick', 'Merry Vale',
];
const detours = [
  'a shortcut through Tuesday', 'the lost umbrella depot', 'a loop round the moon',
  'the mayor’s coat pocket', 'a tunnel under a teacup', 'the world’s smallest viaduct',
  'a flock of late pigeons', 'the upside-down post office', 'a bridge made of biscuits',
  'the back of the timetable', 'an aquarium lift', 'the chimney at No. 9',
];

export function timetable(night) {
  return [0, 1, 2].map(i => {
    const seed = night * 5 + i * 4;
    const side = (night + i) % 2 ? 1 : -1;
    const join = { x: 418 + seed * 17 % 64, y: SHORT / 2 - side * (93 + seed * 31 % 36) };
    const tab = { x: LONG, y: join.y + side * (i * 76 + seed * 7 % 34) };
    const start = { x: 164, y: join.y + side * (166 + seed * 23 % 91) };
    const end = { x: join.x + 184, y: join.y + side * (145 + seed * 13 % 65) };
    return {
      station: stations[seed % stations.length], building: seed % 3 + 1,
      via: detours[(night * 7 + i * 5) % detours.length], passengers: (night + i) % 3 + 1,
      start, join, tab, end, west: i === 1, pin: lerp(tab, join, 0.26),
      radius: 68 - i * 9, cruise: 0.165 + 0.024 * i, tolerance: 0.108 - i * 0.014,
    };
  });
}

// A fold maps the material point on the far edge exactly to the finger.
// Its crease is the perpendicular bisector, not a fixed hinge.
export function crease(tab, pin) {
  const { x, y } = lerp(tab, pin, 0.5);
  const angle = Math.atan2(tab.y - pin.y, tab.x - pin.x);
  const nx = Math.cos(angle), ny = Math.sin(angle);
  const depth = p => (p.x - x) * nx + (p.y - y) * ny;
  return {
    x, y, nx, ny, angle, depth,
    reflect: p => ({ x: p.x - 2 * nx * depth(p), y: p.y - 2 * ny * depth(p) }),
  };
}

// Keep a fixed frame under the finger, with room for the reflected corners
// to swing past the stock. Once latched, center the smaller, folded sheet.
export function paperFrame(stop) {
  const open = crease(stop.tab, stop.pin);
  const shut = crease(stop.tab, stop.join);
  const right = f => Math.min(LONG, f.x + (f.y - (f.ny < 0 ? SHORT : 0)) * f.ny / f.nx);
  const top = Math.min(-31, shut.reflect({ x: LONG, y: 0 }).y - 20);
  const bottom = Math.max(SHORT + 31, shut.reflect({ x: LONG, y: SHORT }).y + 20);
  return {
    before: Math.max(1014, right(open)), after: Math.max(790, right(shut)),
    height: bottom - top, y: (bottom + top) / 2,
  };
}

// Distance sampling keeps the cars coupled on curves and speed independent
// of the parameterization of the two printed rails.
export function railway({ start, join, end }) {
  const lead = 210;
  const points = [{ x: start.x - lead, y: start.y, d: -lead }, { ...start, d: 0 }];
  function add(p) {
    const last = points.at(-1);
    points.push({ ...p, d: last.d + distance(last, p) });
  }
  function bend(a, b) {
    const handle = (b.x - a.x) * 0.48;
    for (let i = 1; i <= 80; i++) {
      const t = i / 80;
      add({ x: mix(a.x, b.x, smooth(t)) + 3 * t * (1 - t) * (1 - 2 * t) * handle,
        y: mix(a.y, b.y, smooth(t)) });
    }
  }
  bend(start, join);
  const seam = points.at(-1).d;
  bend(join, end);
  const length = points.at(-1).d;
  add({ x: end.x + 88, y: end.y });
  function at(d) {
    let lo = 0, hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid].d < d) lo = mid;
      else hi = mid;
    }
    const a = points[lo], b = points[hi];
    return { ...lerp(a, b, (d - a.d) / (b.d - a.d)), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return { points, seam, length, at };
}
