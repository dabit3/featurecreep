import { clamp } from './weather.js';

const tau = 2 * Math.PI;
export const mix = (a, b, p) => a + (b - a) * p;

export function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

export function glint(ctx, x, y, r) {
  ctx.fillStyle = '#fffbea';
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.quadraticCurveTo(x, y - .1 * r, x, y - 1.6 * r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + 1.6 * r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.fill();
}

// Bake sky, surf and foreground independently so the shoreline meets the first
// keep even on a short display. The breakers refract strips of this image.
export function coastline(image, width, height, shore) {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext('2d', { alpha: false });
  const horizon = Math.round(shore - .278 * height);
  const bands = [0, horizon, Math.round(shore), height];
  const sy = [0, .5, .86, 1].map(p => Math.round(p * image.height));
  for (let i = 0; i < 3; i++) {
    ctx.drawImage(image, 0, sy[i], image.width, sy[i + 1] - sy[i],
      0, bands[i], width, bands[i + 1] - bands[i]);
  }
  return { layer, horizon };
}

export function sea(ctx, scene, time) {
  const { coast: { layer, horizon }, w, h, ground, portrait, scale } = scene;
  ctx.drawImage(layer, 0, 0, w, h);
  const top = horizon / scale;
  const depth = ground - top;
  if (!scene.reduced) {
    const strip = Math.max(2, Math.round(depth * scale / 54));
    for (let y = horizon + strip; y < ground * scale; y += strip) {
      const p = (y - horizon) / (depth * scale);
      const reach = portrait ? clamp(1.53 - 1.74 * p, .065) : .055 + .71 * (1 - p) ** 1.44;
      const shift = Math.sin(34 * p - time * 2.5) + Math.sin(13 * p - time * 1.5);
      const dy = Math.sin(time * 1.8 - 12 * p) * 2.4 * p;
      const dest = Math.round(reach * layer.width);
      ctx.drawImage(layer, (2.1 + shift) * scale, y + dy * scale, dest, strip,
        0, y / scale, dest / scale, strip / scale);
    }
  }
  ctx.save();
  for (let i = 0; i < 94; i++) {
    const p = (i * .618) % 1;
    const sparkle = Math.sin(i * 19 + time * (2 + i % 4));
    if (sparkle < .35) continue;
    const x = w * (i % 4 ? (portrait ? .046 : .136) + Math.cos(31 * i) * (.035 + p * .12) : .78 * p);
    const y = top + depth * (.02 + (i % 4 ? .8 : .17) * p);
    const r = Math.max(1, .0037 * h) * (sparkle - .25);
    ctx.globalAlpha = sparkle * .84;
    ellipse(ctx, x, y, r * 2, r * .36, '#fffce1');
    if (i % 5 === 0) glint(ctx, x, y, r * 1.75);
  }
  // A trio of terns, small enough to give the headland some depth.
  ctx.strokeStyle = '#324b598e';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, h * .002);
  for (let i = 0; i < 3; i++) {
    const x = w * ((.21 + time * .016 + .024 * i) % 1.2 - .1);
    const y = top - h * (.076 + i % 2 * .023 + .011 * Math.cos(i + time * .55));
    const r = Math.min(w * .014, h * .011) * (1 + i * .28);
    const flap = Math.sin(time * 4 + i) * .29 - .32;
    ctx.beginPath();
    ctx.moveTo(x - r, y + r * flap);
    ctx.quadraticCurveTo(x - r * .45, y + r * (flap - .2), x, y);
    ctx.quadraticCurveTo(x + r * .36, y + r * (flap - .18), x + r, y + r * flap);
    ctx.stroke();
  }
  ctx.restore();
}

export function anemometer(ctx, x, y, size, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ellipse(ctx, 6, 1, 13, 2.7, '#65352480');
  const metal = ctx.createLinearGradient(-3, 0, 3, 0);
  for (const [p, color] of [[0, '#995330'], [.29, '#ffeacc'], [.6, '#999697'], [1, '#35404a']]) {
    metal.addColorStop(p, color);
  }
  ctx.fillStyle = metal;
  ctx.fillRect(-3, -96, 6, 96);
  for (let i = 0; i < 3; i++) {
    const a = angle + i * tau / 3;
    const u = Math.cos(a), v = Math.sin(a);
    ctx.strokeStyle = '#3c515a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -95);
    ctx.lineTo(u * 22, -95 + v * 4);
    ctx.stroke();
    const chrome = ctx.createRadialGradient(u * 22 - 3, -98 + v * 4, 0, u * 22, -95 + v * 4, 9);
    chrome.addColorStop(0, '#fffbd8');
    chrome.addColorStop(.42, '#ffa64a');
    chrome.addColorStop(.75, '#ac4524');
    chrome.addColorStop(1, '#823a20');
    ellipse(ctx, u * 22, -95 + v * 4, 8, 7, chrome);
    if (u > 0) ellipse(ctx, u * 22 - 6 * v, -95 + v * 4, u * 6.5, 6.2, '#523932');
  }
  ellipse(ctx, 0, -95, 5.5, 6.5, metal);
  ctx.restore();
}

export function wind(ctx, w, h, time, direction, intensity) {
  if (!intensity) return;
  ctx.save();
  if (direction < 0) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  const length = Math.min(w * .45, h * .4);
  const stroke = ctx.createLinearGradient(-length, 0, 0, 0);
  stroke.addColorStop(0, '#bde2fa00');
  stroke.addColorStop(.58, '#ebfbffae');
  stroke.addColorStop(1, '#fff');
  ctx.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const p = (time * (.42 + (i % 4) * .064) + i * .315) % 1;
    ctx.save();
    ctx.translate((w + length) * p, h * (.14 + .043 * i + .02 * Math.sin(p * 8 + i)));
    ctx.scale((.72 + .1 * (i % 5)), i % 2 ? 1 : -1);
    ctx.lineWidth = Math.max(1.2, h * .0035) * (i % 3 ? .6 : 1);
    ctx.globalAlpha = intensity * (.48 + .17 * (i % 4));
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    const r = length * .039;
    ctx.bezierCurveTo(-.6 * length, r * 4, -.34 * length, -r * 3, -r, 0);
    if (i % 3 === 0) {
      ctx.bezierCurveTo(r, 2 * r, -4 * r, 2 * r, -3 * r, r * .35);
      ctx.quadraticCurveTo(-r, -r * 2, 2 * r, -r * .7);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const dyes = [
  ['#ff5240', '#b41524', '#ff8973'],
  ['#ffbf06', '#e07108', '#ffed55'],
  ['#1677f9', '#0a2e9d', '#63d2ff'],
];

// One moving profile drives the fabric outline, folds and stitched hem.
export function pennant(ctx, flag, size, time, breeze) {
  ctx.save();
  ctx.scale(size / 100, size / 100);
  const pole = ctx.createLinearGradient(-2, 0, 3, 0);
  pole.addColorStop(0, '#ffdb90');
  pole.addColorStop(.4, '#b26931');
  pole.addColorStop(1, '#50291c');
  ctx.fillStyle = pole;
  ctx.fillRect(-2.5, -100, 5, 102);
  ellipse(ctx, 0, -101, 5, 5.5, pole);
  const speed = Math.abs(breeze);
  const phase = time * 4 + flag * 2;
  ctx.translate(Math.sign(breeze), -96);
  ctx.scale(Math.sign(breeze) * (.86 + speed * .17), 1);
  const colors = dyes[flag];
  const cloth = ctx.createLinearGradient(0, 0, 102, 0);
  for (let i = 0; i <= 12; i++) {
    const a = Math.sin(i * .85 - phase);
    cloth.addColorStop(i / 12, colors[a < -.48 ? 1 : a > .6 ? 2 : 0]);
  }
  const edge = (i, bottom) => {
    const p = i / 24;
    const wave = Math.sin(p * 8 - phase) * (6 + p * 5) * Math.min(1, p * 5);
    return wave + p * (26 - speed * 13) + (bottom ? 52 * (1 - p) : 0);
  };
  ctx.fillStyle = cloth;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) ctx.lineTo(i * 4.5, edge(i, false));
  for (let i = 24; i >= 0; i--) ctx.lineTo(i * 4.5, edge(i, true));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#743e233d';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) ctx.lineTo(i * 4.5, edge(i, false));
  ctx.strokeStyle = '#fff1a1ae';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.lineTo(6, 49);
  ctx.setLineDash([3, 2]);
  ctx.strokeStyle = '#fff4d7c9';
  ctx.stroke();
  ctx.restore();
}
