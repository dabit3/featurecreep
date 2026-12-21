import { disc, sprite } from './art.js';

export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);

export function knot(scene, a, b) {
  const { cx, cy, face, arms, tall } = scene;
  const x = (arms[a].x + arms[b].x) / 2;
  const y = (arms[a].y + arms[b].y) / 2;
  if (Math.abs(x - cx) > .66 * face || y < cy - face * .97 || y > cy + face * .55) return { x, y };
  const side = x < cx || (x === cx && a % 2) ? -1 : 1;
  return {
    x: cx + side * face * (tall ? .57 : .7),
    y: cy + (y - cy) * .52 + (a % 4 - 1.5) * face * .14,
  };
}

// Sample a tapered cubic spine, then wrap a lit skin strip and a rolling
// pair of suction-cup rows along its local normals.
export function tentacle(ctx, art, s, id, end, t, grip, reach, waving) {
  const { cx, cy, face: f, arms, tall } = s;
  const side = arms[id].x < cx ? -1 : 1;
  const row = tall ? (id < 4 ? 0 : 3) + (id % 4 === 0 || id % 4 === 3 ? (id < 4 ? 1 : -1) : 0) : id % 4;
  const wave = Math.sin(t * 2.1 + id * 1.37);
  const baseX = cx + side * f * [.25, .18, .13, .05][row];
  const baseY = cy + f * (.06 + row * .046);
  const x1 = cx + f * side * ((tall ? [.94, .54, .47, .39] : [1.19, .62, .92, .28])[row] + .05 * wave);
  const y1 = cy + f * ((tall ? [.32, .47, .35, .54] : [.14, .43, .01, .83])[row] - .055 * wave);
  const x2 = end.x - f * side * ((tall ? [-.03, .25, .18, -.31] : [.44, .55, .44, .33])[row] + .045 * wave);
  const y2 = end.y + f * ((tall ? [.42, .34, .30, -.17] : [.33, -.15, .42, .35])[row] + .058 * wave);
  const width = f * (tall ? .174 : .18);
  const points = [];
  const n = 19;
  for (let j = 0; j <= n; j++) {
    const u = j / n;
    const v = 1 - u;
    const control = Math.sin(Math.PI * u);
    let x = v ** 3 * baseX + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * end.x;
    let y = v ** 3 * baseY + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * end.y;
    x += control * f * .027 * Math.cos(6 * u + id + t * 2.3);
    y += control * f * .038 * Math.sin(7 * u + id + t * 2.1) - reach * control * f * .28;
    if (waving) x += f * u ** 2 * .16 * Math.sin(t * 11 + u * 6);
    points.push({ x, y, r: width * (.83 - .58 * u) * (1 - .2 * reach) });
  }
  if (grip > .02) {
    const angle = Math.atan2(end.y - y2, end.x - x2);
    const radius = f * .092 * grip;
    for (let j = 1; j <= 10; j++) {
      const u = j / 10;
      const theta = angle + u * (4.51 + wave * .29) * side;
      const r = radius * (1 - .39 * u);
      points.push({
        x: end.x + side * (r * Math.sin(theta) - radius * Math.sin(angle)),
        y: end.y - side * (r * Math.cos(theta) - radius * Math.cos(angle)),
        r: width * (.25 - .19 * u),
      });
    }
  }
  for (let j = 0; j < points.length; j++) {
    const a = points[Math.max(0, j - 1)];
    const b = points[Math.min(points.length - 1, j + 1)];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const p = points[j];
    p.nx = -Math.sin(angle) * side;
    p.ny = Math.cos(angle) * side;
  }
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x + p.nx * p.r, p.y + p.ny * p.r);
  const tip = points.at(-1);
  for (let j = points.length - 1; j >= 0; j--) {
    const p = points[j];
    ctx.lineTo(p.x - p.nx * p.r, p.y - p.ny * p.r);
  }
  ctx.closePath();
  ctx.fillStyle = '#dd4118';
  ctx.strokeStyle = '#751b1480';
  ctx.lineWidth = Math.max(1, f * .012);
  ctx.stroke();
  ctx.fill();
  ctx.save();
  const { a: scale } = ctx.getTransform();
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1];
    const b = points[j];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segment = Math.hypot(dx, dy);
    if (!segment) continue;
    const cos = dx / segment * scale;
    const sin = dy / segment * scale;
    ctx.setTransform(cos, sin, -sin * side, cos * side, a.x * scale, a.y * scale);
    const r = (a.r + b.r) * .5;
    ctx.drawImage(art.strips[(id + j) % 16], -r * .4, -r, segment + .8 * r, 2 * r);
  }
  ctx.restore();
  disc(ctx, tip.x, tip.y, tip.r, '#fa8055');
  let gap = 0;
  for (let j = 2; j < points.length; j++) {
    const p = points[j];
    gap -= Math.hypot(p.x - points[j - 1].x, p.y - points[j - 1].y);
    if (gap > 0 || p.r < 1.25) continue;
    const roll = .49 + .15 * Math.sin(id * 2 + j * .20 + t * 1.44);
    for (const k of [0, 1]) {
      const d = p.r * (roll + k * .42);
      const size = p.r * (k === 0 ? .78 : .57);
      sprite(ctx, art.cup, p.x + p.nx * d, p.y + p.ny * d, size, size * .86);
    }
    gap = p.r * .83;
  }
}
