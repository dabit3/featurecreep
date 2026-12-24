export const WIDTH = 960, HEIGHT = 660;
export const STAR_RADIUS = 25;
export const TAU = 2 * Math.PI;
export const size = mass => 28 + 17 * mass;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const EPS = 1e-8;

// The tip sees every edge in angular order. A smaller arrow nests exactly
// inside the larger one, so the cut is one continuous, concave polygon.
const edges = [[.112, .87], [.31, .661], [.544, 1], [.75, .866], [.51, .53], [.82, .44]];

export function arrow(tip, mass) {
  const s = size(mass);
  return [tip, ...edges.map(([x, y]) => ({ x: tip.x + x * s, y: tip.y + y * s }))];
}

export function slice(tip, mass) {
  return arrow(tip, mass).slice(1).concat(arrow(tip, 0).slice(1).reverse());
}

export function limit(p, mass) {
  const s = size(mass);
  return { x: clamp(p.x, 20, WIDTH - 20 - .82 * s), y: clamp(p.y, 20, HEIGHT - 20 - s) };
}

// A nine-degree lean keeps the star's outline invariant when the axes
// exchange places on a tall screen.
export const STAR_TILT = -Math.PI / 20;
export function starAt([x, y]) {
  const outline = Array.from({ length: 10 }, (_, i) => {
    const a = STAR_TILT + i * Math.PI / 5;
    const r = i % 2 ? STAR_RADIUS * 33 / 64 : STAR_RADIUS;
    return { x: x + r * Math.sin(a), y: y - r * Math.cos(a) };
  });
  return { x, y, outline };
}

export function mineAt(mine, time) {
  const a = mine.phase + mine.speed * time;
  return { x: mine.x + mine.orbit * Math.cos(a), y: mine.y + mine.orbit * Math.sin(a) };
}

export function nearest(poly, p) {
  let dist = Infinity, point, inside = false;
  for (let i = 0, a = poly.at(-1); i < poly.length; a = poly[i++]) {
    const b = poly[i], dx = b.x - a.x, dy = b.y - a.y;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + dx * (p.y - a.y) / dy) inside = !inside;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
    const x = a.x + dx * t, y = a.y + dy * t;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < dist) {
      dist = d;
      point = { x, y };
    }
  }
  return { point, distance: inside ? 0 : Math.sqrt(dist) };
}

export function inSweep(poly, mine) {
  return nearest(poly, mine).distance <= mine.orbit + mine.r + EPS &&
    poly.some(v => distance(v, mine) >= mine.orbit - mine.r - EPS);
}

// Cast the moving centre against edge strips and round vertex caps.
// A zero-radius cast is used for the tip, never the body, on a star.
export function linearHit(poly, from, dx, dy, r) {
  if (nearest(poly, from).distance <= r + EPS) return 0;
  const length2 = dx * dx + dy * dy;
  if (!length2) return Infinity;
  let first = Infinity;
  for (let i = 0, a = poly.at(-1); i < poly.length; a = poly[i++]) {
    const b = poly[i], ex = b.x - a.x, ey = b.y - a.y;
    const len = Math.hypot(ex, ey), x = from.x - a.x, y = from.y - a.y;
    const cross = ex * dy - ey * dx;
    if (cross) {
      const t = (Math.sign(-cross) * r * len - (ex * y - ey * x)) / cross;
      const along = (x + dx * t) * ex + (y + dy * t) * ey;
      if (t >= -EPS && t <= 1 + EPS && t < first && along >= -EPS && along <= len * len + EPS) {
        first = clamp(t, 0, 1);
      }
    }
    if (!r) continue;
    const dot = x * dx + y * dy;
    const discriminant = r * r * length2 - (x * dy - y * dx) ** 2;
    if (discriminant < -EPS) continue;
    const t = (-dot - Math.sqrt(Math.max(0, discriminant))) / length2;
    if (t >= -EPS && t <= 1 + EPS && t < first) first = clamp(t, 0, 1);
  }
  return first;
}

// Solve the actual circular sweep, including tangencies between frames.
// Intersect the orbit with both offset edge lines and every vertex circle.
export function orbitalHit(poly, mine, time, seconds) {
  const { orbit, speed, r } = mine;
  const start = mineAt(mine, time);
  const gap = nearest(poly, start).distance - r;
  if (gap <= EPS) return 0;
  if (!speed || gap > Math.abs(speed) * seconds * orbit + EPS) return Infinity;
  const angle = mine.phase + speed * time;
  let first = Infinity;
  function consider(base, cos, a, ex, ey) {
    if (Math.abs(cos) > 1 + EPS) return;
    const delta = Math.acos(clamp(cos, -1, 1));
    for (const theta of [base - delta, base + delta]) {
      const turn = ((theta - angle) * Math.sign(speed) % TAU + TAU) % TAU;
      const t = turn / Math.abs(speed);
      if (t > seconds + EPS || t >= first) continue;
      if (a) {
        const x = mine.x + orbit * Math.cos(theta), y = mine.y + orbit * Math.sin(theta);
        const along = (x - a.x) * ex + (y - a.y) * ey;
        if (along < -EPS || along > ex * ex + ey * ey + EPS) continue;
      }
      first = t;
    }
  }
  for (let i = 0, a = poly.at(-1); i < poly.length; a = poly[i++]) {
    const b = poly[i], ex = b.x - a.x, ey = b.y - a.y;
    const dx = a.x - mine.x, dy = a.y - mine.y, d = Math.hypot(dx, dy);
    if (d) consider(Math.atan2(dy, dx), (orbit ** 2 + d ** 2 - r ** 2) / (2 * d * orbit));
    const normal = Math.atan2(ex, -ey);
    const offset = (ex * dy - ey * dx) / Math.hypot(ex, ey);
    consider(normal, (offset - r) / orbit, a, ex, ey);
    consider(normal, (offset + r) / orbit, a, ex, ey);
  }
  return first;
}
