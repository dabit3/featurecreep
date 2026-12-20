export function plate(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { alpha: false });
}

export function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function gleam(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r * 1.32);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r * 1.32);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.fill();
}

export function actor(ctx, image, x, y, height, rotation = 0) {
  const width = height * image.width / image.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(image, -width / 2, -height, width, height);
  ctx.restore();
}

export function droplet(ctx, art, r, time) {
  ctx.drawImage(art.drop, -r, -2 * r, 2 * r, 3 * r);
  const shine = r * (.17 + .044 * Math.cos(time * 3));
  glow(ctx, .68 * r, -.7 * r, shine * 2.6, '#ff9e48b5');
  gleam(ctx, .68 * r, -.7 * r, shine, '#fff6df');
  gleam(ctx, -.58 * r, .72 * r, .073 * r, '#e4ffff');
}

export function fade(ctx, w, h, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#030b1a';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
