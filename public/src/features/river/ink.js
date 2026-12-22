import { at, clamp } from './voyage.js';

export const tau = Math.PI * 2;

export function oval(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, tau);
  ctx.fill();
}

export function line(ctx, path, ink, width) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

export function trail(points, project) {
  const path = new Path2D();
  for (const point of points) {
    const { x, y } = project(point);
    path.lineTo(x, y);
  }
  return path;
}

export function ripple(c, x, y, r, time) {
  for (let i = 0; i < 3; i++) {
    const t = (time * .64 + i / 3) % 1;
    const wave = new Path2D();
    wave.ellipse(x, y, r * (.45 + t), r * (.15 + .32 * t), 0, .36, 2.8);
    c.save();
    c.globalAlpha = .83 * (1 - t);
    line(c, wave, '#fffedc', Math.max(.75, r * .031));
    c.restore();
  }
}

// Two irregular banks enclose a moving texture. The edge catches the lamp
// on one side and casts a short shadow onto the paper on the other.
function banks(points, dry, project, width, time) {
  const near = [], far = [];
  const end = points.at(-1).s;
  for (let s = dry; s < end + 3; s += 3) {
    const a = project(at(points, s - 9)), b = project(at(points, s + 9));
    const p = project(at(points, s));
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const absorb = dry <= 0 ? 1 : Math.sqrt(Math.min(1, (s - dry) / 82));
    const r = width * absorb * (.5 + .052 * Math.sin(s * .05 - time) + .02 * Math.cos(.4 * s));
    near.push({ x: p.x - r * dy / length, y: p.y + r * dx / length });
    far.push({ x: p.x + r * dy / length, y: p.y - r * dx / length });
  }
  const shape = new Path2D();
  if (near.length > 1) {
    for (const p of near) shape.lineTo(p.x, p.y);
    const last = project(points.at(-1));
    const a = near.at(-1), b = far.at(-1);
    const heading = Math.atan2(b.x - a.x, a.y - b.y);
    shape.arc(last.x, last.y, Math.hypot(b.x - a.x, b.y - a.y) / 2,
      heading + Math.PI / 2, heading - Math.PI / 2, true);
    for (let i = far.length - 1; i >= 0; i--) shape.lineTo(far[i].x, far[i].y);
    shape.closePath();
  }
  return shape;
}

export function river(c, water, track, project, unit, time, signature) {
  const { points, dry, boat } = track;
  const width = (signature ? 19 : 64) * unit;
  const end = points.at(-1).s;
  if (dry > 0) {
    const stain = trail(points.filter(p => p.s <= dry + 84), project);
    line(c, stain, '#1235660d', width);
    line(c, stain, '#173f700f', width * .88);
    line(c, stain, '#042d562b', width * .21);
    line(c, stain, '#11367169', Math.max(1.3, width * .05));
  }
  if (dry >= end) return;
  const wet = signature ? trail(points.filter(p => p.s >= dry - 2), project) :
    banks(points, dry, project, width, time);
  const w = signature ? width : 0;
  c.save();
  c.translate(1 * unit, 2 * unit);
  line(c, wet, '#321d1557', w + 5 * unit);
  c.restore();
  line(c, wet, '#042444', w + 3.6 * unit);
  line(c, wet, '#b4ebff', w + 1.5 * unit);
  const matrix = new DOMMatrix().translate(time * 7, Math.sin(time * .45) * 4).scale(.45 * unit);
  water.setTransform(matrix);
  if (signature) {
    line(c, wet, water, width);
    line(c, wet, '#6ae0ff55', unit * 3);
  } else {
    c.fillStyle = water;
    c.fill(wet);
    c.save();
    c.clip(wet);
    line(c, wet, '#021a3e99', width * .31);
    line(c, wet, '#0b4b89', width * .083);
    line(c, wet, '#bae4ff', width * .037);
    if (dry > 0) {
      const a = project(at(points, dry)), b = project(at(points, dry + 92));
      const fade = c.createLinearGradient(a.x, a.y, b.x, b.y);
      fade.addColorStop(0, '#f7edcfed');
      fade.addColorStop(.63, '#a7c2e659');
      fade.addColorStop(1, '#98cbeb00');
      c.fillStyle = fade;
      c.fill(wet);
    }
    c.restore();
    c.save();
    c.setLineDash([7 * unit, 24 * unit, 3 * unit, 8 * unit, 19 * unit, 34 * unit]);
    c.lineDashOffset = -time * 12 * unit;
    line(c, wet, '#fffbdbdb', unit * 1.7);
    c.restore();
  }

  // A little wash and an eddy inside each of the boat's turns.
  const hull = project(at(points, boat));
  if (signature) {
    const pool = c.createRadialGradient(hull.x, hull.y, 1, hull.x, hull.y, 42 * unit);
    pool.addColorStop(0, '#00327e');
    pool.addColorStop(1, '#0545aa00');
    oval(c, hull.x, hull.y, 43 * unit, 23 * unit, pool);
  }
  const glints = new Path2D();
  for (let s = Math.max(0, dry) + 11; s < end; s += 11) {
    const p = project(at(points, s));
    const radius = (.6 + Math.sin(s * 7 + time * 3) * .5) * unit;
    const x = p.x + Math.sin(s * 5) * width * .26;
    const y = p.y + Math.cos(s * .34) * width * .3;
    glints.moveTo(x, y);
    glints.lineTo(x + radius * 5, y - radius * .65);
  }
  line(c, glints, '#cdf2ffba', 1.3 * unit);
  for (let j = 0; j < 9; j++) {
    const t = (time * .56 + j / 9) % 1;
    const s = boat - t * 116;
    if (s < dry) break;
    const p = project(at(points, s));
    const spread = width * (.2 + .2 * t);
    for (const sign of [-1, 1]) {
      oval(c, p.x + sign * Math.cos(s) * spread, p.y + sign * spread,
        (1 - t) * 3 * unit, (1 - t) * 1.6 * unit, '#ddf7ffb3');
    }
  }
  ripple(c, hull.x, hull.y, 47 * unit, time);
}

export function fountainPen(c, pen, tip, length, level, angle) {
  c.save();
  c.translate(tip.x, tip.y);
  c.rotate(angle);
  c.scale(length / 1000, length / 1000);
  c.save();
  c.shadowColor = '#32190078';
  c.shadowOffsetX = length * .026;
  c.shadowOffsetY = length * .042;
  c.shadowBlur = length * .035;
  c.drawImage(pen, 0, -66.5, 1000, 133);
  c.restore();
  // An inset glass barrel with a live meniscus and a fixed strip of reflected light.
  c.beginPath();
  c.roundRect(582, -60, 266, 120, 14);
  c.clip();
  const glass = c.createLinearGradient(0, -60, 0, 60);
  ['#94734e', '#ffefc9', '#eee4c2', '#9d947d', '#f6deae', '#513825'].forEach((v, i) => glass.addColorStop(i / 5, v));
  c.fillStyle = glass;
  c.fillRect(580, -60, 270, 120);
  const ink = c.createLinearGradient(0, -60, 0, 60);
  ['#011530', '#0450a6', '#0086d9', '#013884', '#00142b', '#0786b9'].forEach((v, i) => ink.addColorStop(i / 5, v));
  const meniscus = 582 + 266 * clamp(level, 0, 1);
  c.fillStyle = ink;
  c.fillRect(582, -60, meniscus - 582, 120);
  if (level > 0 && level < 1) oval(c, meniscus, 0, 8, 60, '#326ea3c2');
  c.fillStyle = '#ffe8b79c';
  for (let i = 1; i < 10; i++) c.fillRect(580 + i * 27, 38, 3, 18);
  c.fillStyle = '#ffffffa8';
  c.fillRect(585, -37, 258, 10);
  c.fillRect(592, -23, 237, 3);
  c.restore();
}
