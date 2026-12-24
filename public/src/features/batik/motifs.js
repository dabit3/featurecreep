export const SIZE = 360;
export const TAU = Math.PI * 2;
export const dyes = ['Saffron', 'Soga', 'Indigo'];
export const pigments = ['#fff3d6', '#efa526', '#b74424', '#192e61'];

// Resample by arc length so guide speed and trace credit don't depend on curvature.
function loop(stage, x, y, angle, profile) {
  const path = [];
  const lengths = [0];
  for (let i = 0; i <= 256; i++) {
    const [u, v] = profile(TAU * i / 256);
    const p = {
      x: x + u * Math.cos(angle) - v * Math.sin(angle),
      y: y + u * Math.sin(angle) + v * Math.cos(angle),
    };
    if (i) lengths.push(lengths[i - 1] + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y));
    path.push(p);
  }
  const points = [];
  const length = lengths.at(-1);
  const count = Math.ceil(length);
  for (let i = 0, j = 1; i < count; i++) {
    const d = length * i / count;
    while (lengths[j] < d) j++;
    const a = path[j - 1], b = path[j];
    const t = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1]);
    points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return { stage, x, y, angle, points };
}

function petal(stage, angle, distance, length, width, taper) {
  return loop(stage, SIZE / 2 + Math.cos(angle) * distance, SIZE / 2 + Math.sin(angle) * distance,
    angle, t => [length * Math.cos(t), width * Math.sin(t) * (1 - taper * Math.cos(t))]);
}

function kawung() {
  const petals = [];
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 2 * i;
    petals.push(petal(i % 2, angle - 3 * Math.PI / 4, 92, 66, 38, 0));
    petals.push(petal(2, angle - Math.PI / 2, 114, 41, 21, .32));
  }
  return petals;
}

function parang() {
  const waves = [];
  for (const band of [-2, -1, 0, 1, 2]) {
    const across = band * 49;
    for (const offset of [-1, 1]) {
      if (Math.abs(band) === 2 && offset === 1) continue;
      const along = Math.abs(band) === 2 ? 0 : offset * (band ? 43 : 56);
      const length = band ? 46 : 62;
      const stage = [1, 2, 0, 2, 1][band + 2];
      waves.push(loop(stage, 180 + across + along, 180 + across - along, -Math.PI / 4,
        t => [length * Math.cos(t), 21 * Math.sin(t) + 10 * Math.sin(3.4 * Math.cos(t))]));
    }
  }
  return waves;
}

function lotus() {
  const petals = [loop(0, 180, 180, 0, t => {
    const r = 38 + 4 * Math.cos(8 * t);
    return [r * Math.cos(t), r * Math.sin(t)];
  })];
  for (let i = 0; i < 8; i++) {
    const stage = i % 2 ? 2 : i % 4 ? 1 : 0;
    petals.push(petal(stage, Math.PI / 4 * i, i % 2 ? 109 : 106, i % 2 ? 59 : 49, 26, .38));
  }
  return petals;
}

export const motifs = [
  { name: 'Kawung', loops: kawung() },
  { name: 'Parang', loops: parang() },
  { name: 'Lotus', loops: lotus() },
];

export function nearestThread(loops, point, radius) {
  let best = radius * radius;
  let nearest = point;
  for (const { points } of loops) {
    for (const p of points) {
      const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
      if (d < best) {
        nearest = p;
        best = d;
      }
    }
  }
  return nearest;
}
