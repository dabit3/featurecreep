import { clamp } from './rescue.js';

export const TAU = Math.PI * 2;
export const lerp = (a, b, p) => a + (b - a) * p;
export const ease = p => (1 - Math.cos(Math.PI * clamp(p))) / 2;
export const amber = '#ff9053';
export const blue = '#91eaff';
export const ivory = '#fff5e3';

export async function loadArt() {
  const keys = ['light', 'drifter', 'stars', 'wreckage', 'station', 'pod', 'lens', 'ridge', 'giant', 'moons', 'skiff'];
  const images = await Promise.all(keys.map(async key => {
    const image = new Image();
    image.src = new URL('./art/' + key + '.webp', import.meta.url).href;
    await image.decode();
    return [key, image];
  }));
  return Object.fromEntries(images);
}

export function sprite(ctx, image, x, y, width, angle = 0, index = null) {
  const cell = index === null ? image.width : image.width / 3;
  const height = index === null ? image.height : cell;
  const ratio = height / cell;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(image, index % 3 * cell, Math.floor(index / 3) * height, cell, height,
    -width / 2, -width * ratio / 2, width, width * ratio);
  ctx.restore();
}

export function cover(ctx, image, w, h, focus = .5) {
  const scale = Math.max(w / image.width, h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, (w - width) * focus, (h - height) * .5, width, height);
}

export function shade(ctx, w, h, stops, across = false) {
  const g = ctx.createLinearGradient(0, 0, across ? w : 0, across ? 0 : h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function glow(ctx, x, y, radius, color, opacity = 1) {
  if (radius <= 0 || opacity <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(.19, color + '94');
  g.addColorStop(.52, color + '2a');
  g.addColorStop(1, color + '00');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(opacity);
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function flash(ctx, x, y, width, color, alpha = 1) {
  glow(ctx, x, y, width * .22, color, alpha);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, .023);
  glow(ctx, 0, 0, width, color, alpha);
  ctx.restore();
  glow(ctx, x, y, width * .04, ivory, alpha);
}

export function circle(ctx, x, y, radius, color, thickness = 1, end = TAU, start = -Math.PI / 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.arc(x, y, radius, start, start + end);
  ctx.stroke();
}

export function label(ctx, text, x, y, color = ivory, size = 12) {
  ctx.save();
  ctx.font = size + 'px Plex, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(text).width + 14;
  ctx.fillStyle = '#050d16e8';
  ctx.fillRect(x - width / 2, y - size * .86, width, size * 1.72);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + .5);
  ctx.restore();
}

// Stable samples avoid replacing the dust field with a new one every frame.
export const dust = Array.from({ length: 155 }, (_, i) => ({
  angle: (i * 2.39996) % TAU,
  depth: (i * .319821) % 1,
  size: (i * .176714) % 1,
}));

export function streaks(ctx, cx, cy, radius, time, length, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const p of dust) {
    const f = (p.depth + time * (.6 + p.size * .4)) % 1;
    const r = radius * (.06 + f ** 3);
    const dr = p.size * length * f ** 2;
    const x = Math.sin(p.angle);
    const y = Math.cos(p.angle);
    ctx.moveTo(cx + r * x, cy + r * y);
    ctx.lineTo(cx + (r + dr) * x, cy + (r + dr) * y);
  }
  ctx.stroke();
  ctx.restore();
}
