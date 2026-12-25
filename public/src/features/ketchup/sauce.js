const TAU = Math.PI * 2;
const clamp = n => Math.min(1, Math.max(0, n));

export function drop(c, x, y, w, h) {
  const paint = c.createRadialGradient(x - .32 * w, y - .38 * h, 0, x, y, Math.max(w, h));
  paint.addColorStop(0, '#ff6330');
  paint.addColorStop(.4, '#e22406');
  paint.addColorStop(1, '#840802');
  c.fillStyle = paint;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#fff6c7c9';
  c.beginPath();
  c.ellipse(x - .4 * w, y - .43 * h, .24 * w, .12 * h, -.55, 0, TAU);
  c.fill();
}

function glaze(c, path, width) {
  c.lineCap = c.lineJoin = 'round';
  for (const [size, color, shift] of [
    [1.13, '#570d0599', .14], [1, '#a70c02', 0], [.8, '#ed2404', -.08],
    [.4, '#ff4711', -.18], [.115, '#ffdeb4', -.27],
  ]) {
    c.save();
    c.translate(0, width * shift);
    c.strokeStyle = color;
    c.lineWidth = size * width;
    c.stroke(path);
    c.restore();
  }
}

function ribbonPoint(x, y, w, t) {
  return { x: x + w * (.415 - .83 * t), y: y + w * .027 * Math.sin(t * TAU * 4.5) };
}

export function ribbon(c, x, y, w, progress) {
  const steps = Math.ceil(96 * progress);
  const path = new Path2D();
  for (let i = 0; i <= steps; i++) {
    const pt = ribbonPoint(x, y, w, i / 96);
    path.lineTo(pt.x, pt.y);
  }
  glaze(c, path, w * .031);
}

export function splat(c, x, y, radius) {
  c.save();
  c.translate(x, y);
  c.scale(radius, radius * .35);
  c.beginPath();
  for (let i = 0; i <= 90; i++) {
    const a = i / 90 * TAU;
    const r = .76 + .12 * Math.sin(a * 5) + .08 * Math.cos(a * 9) + .07 * Math.sin(a * 11);
    c.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  c.fillStyle = '#a61805';
  c.fill();
  drop(c, 0, -.08, .7, .65);
  drop(c, .92, -.51, .12, .12);
  drop(c, -1.21, .35, .07, .07);
  c.restore();
}

export function squirt(c, jet, s, view, mouth, dogX, calm) {
  const { x, y, width } = view;
  const t = jet.delivered;
  const tip = jet.dog
    ? ribbonPoint(dogX, y, width, t)
    : { x, y: y + width * .105 };
  const reach = clamp((s.time - jet.start) / (jet.arrival - jet.start));
  const endX = mouth.x + (tip.x - mouth.x) * reach;
  const endY = mouth.y + (tip.y - mouth.y) * reach ** 1.45;
  const bend = calm ? 0 : width * (.03 + .02 * Math.sin(t * 18));
  const thickness = width * (.021 + (1 - t) * .029);
  const path = new Path2D();
  path.moveTo(mouth.x, mouth.y);
  path.bezierCurveTo(mouth.x - bend, mouth.y * .65 + endY * .35,
    endX + bend * .35, mouth.y * .36 + endY * .64, endX, endY);
  glaze(c, path, thickness);
  drop(c, endX, endY, thickness * .66, thickness * .57);
  if (t > 0 && !calm) {
    for (let i = 0; i < 6; i++) {
      const u = (t + i * .28) % 1;
      const r = width * (.004 + .006 * (1 - u));
      drop(c, endX + width * u * Math.cos(i * 4) * .19, endY - width * u * (1 - u) * .27, r, r);
    }
  }
}

export function flood(c, art, view, mouth, seconds, calm) {
  const { w, h, x, y, width } = view;
  const t = calm ? 2 : seconds;
  if (t < .65) {
    const power = Math.min(1, t * 8, (.65 - t) * 4);
    const path = new Path2D();
    path.moveTo(mouth.x, mouth.y);
    path.quadraticCurveTo(x - .14 * width, y, x, y + width * .08);
    glaze(c, path, width * .22 * power);
    splat(c, x, y + width * .08, width * power);
  }
  if (t < 1.25) {
    const rise = Math.sin(Math.PI * clamp(t / 1.25)) ** .74;
    const span = w * (1.25 + t);
    const height = h * rise * .95;
    c.drawImage(art.wave, x - span * (.27 + t * .52), h - height, span, height);
    for (let i = 1; i <= 78; i++) {
      const u = clamp((t - (i % 6) * .04) / 1.03);
      if (u <= 0 || u >= 1) continue;
      const r = width * (.006 + (i % 9) * .004);
      const px = x + w * Math.sin(i * 17) * u;
      const py = y + u * .48 * h - u * (1 - u) * h * (1.1 + (i % 13) * .32);
      drop(c, px, py, r, r * (1 + Math.abs(u - .5)));
    }
  }
  if (t < .32) return;
  const scale = clamp((t - .32) * 2);
  for (let i = 0; i < 9; i++) {
    const px = w * ((i * .39 + .08) % 1);
    const r = Math.min(w, h) * (.009 + (i % 5) * .004);
    const length = h * (.03 + (i % 3) * .04) * scale;
    c.beginPath();
    c.moveTo(px - 3 * r, 0);
    c.bezierCurveTo(px - r, r, px - r, length * .3, px - .7 * r, length);
    c.lineTo(px + .7 * r, length);
    c.bezierCurveTo(px + r, length * .3, px + r, r, px + 3 * r, 0);
    c.fillStyle = '#bb1705';
    c.fill();
    drop(c, px, length, r, 1.3 * r);
  }
}
