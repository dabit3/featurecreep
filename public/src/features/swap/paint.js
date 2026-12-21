export const unit = n => Math.max(0, Math.min(1, n));
export const ease = n => unit(n) ** 2 * (3 - 2 * unit(n));
export const mix = (a, b, t) => a + (b - a) * t;

export function sprite(ctx, image, x, y, height, rotation = 0, px = .5, py = 1) {
  const width = height * image.width / image.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(image, -width * px, -height * py, width, height);
  ctx.restore();
}

export function glow(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function ground(ctx, image, x, y, height, width, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, -.38);
  ctx.globalAlpha = .12;
  sprite(ctx, image, 0, 0, height, tilt);
  ctx.restore();
  glow(ctx, x, y, width, 12, '#180906f5');
  glow(ctx, x + 9, y - 1, width * 1.38, 22, '#17090abd');
}

export function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function sparkle(ctx, x, y, r) {
  ctx.fillStyle = '#fffadc';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (let i = 1; i < 8; i++) {
    const angle = Math.PI * (i / 4 - .5);
    const size = i % 2 ? r * .17 : r;
    ctx.lineTo(x + size * Math.cos(angle), y + size * Math.sin(angle));
  }
  ctx.fill();
}
