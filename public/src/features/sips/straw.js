// Millimetre-like scene units, from the submerged opening to the lip.
const route = [
  [96, 766],
  [103, 708, 108, 670, 108, 649],
  [108, 606, 87, 578, 39, 585],
  [-70, 600],
  [-169, 614, -181, 473, -79, 459],
  [64, 439],
  [169, 424, 155, 281, 54, 295],
  [-63, 311],
  [-168, 326, -191, 178, -84, 163],
  [29, 147],
  [74, 141, 85, 121, 107, 72],
];

const points = [];
const joints = [0];
let length = 0;
for (let k = 1; k < route.length; k++) {
  const [x0, y0] = route[k - 1].slice(-2);
  const [x3, y3] = route[k].slice(-2);
  const [x1, y1, x2, y2] = route[k];
  const axis = (a, b, c, d, t, u = 1 - t) => route[k].length === 2 ? a * u + d * t
    : a*u*u*u + 3*b*t*u*u + 3*c*t*t*u + d*t*t*t;
  let lastX = x0, lastY = y0;
  for (let i = 1; i <= 320; i++) {
    const x = axis(x0, x1, x2, x3, i / 320);
    const y = axis(y0, y1, y2, y3, i / 320);
    const step = Math.hypot(x - lastX, y - lastY);
    const angle = Math.atan2(y - lastY, x - lastX);
    while (points.length <= length + step) {
      const mix = (points.length - length) / step;
      points.push({ x: lastX + (x - lastX) * mix, y: lastY + (y - lastY) * mix, angle });
    }
    lastX = x;
    lastY = y;
    length += step;
  }
  joints.push(Math.round(length));
}

export const base = 36;
export const rim = points.length - 1;
export function at(s) {
  const i = Math.min(rim - 1, Math.max(0, Math.floor(s)));
  const p = points[i], q = points[i + 1];
  return { x: p.x + (q.x - p.x) * (s - i), y: p.y + (q.y - p.y) * (s - i), angle: p.angle };
}

const halfway = i => Math.round((joints[i] + joints[i + 1]) / 2);
export const bends = [84, 70, 56, 42].map((size, i) => ({
  s: halfway(2 * i + 1), size,
}));
export const gaps = [72, 58, 64, 54].map((size, i) => ({
  s: halfway(2 * i + 2), size,
}));

export function nearestGap(x, y, radius) {
  let nearest;
  for (const gap of gaps) {
    const p = at(gap.s);
    const distance = Math.hypot(p.x - x, p.y + 29 - y);
    if (distance < radius) {
      nearest = gap;
      radius = distance;
    }
  }
  return nearest;
}
