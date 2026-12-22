// Static metalwork is shaded once in tile units, then moved as a single piece.
export function gradient(ctx, top, bottom, colors) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

export function glow(ctx, x, y, radius, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function box(ctx, w, h, r, fill, y = 0) {
  ctx.fillStyle = Array.isArray(fill) ? gradient(ctx, y - h / 2, y + h / 2, fill) : fill;
  ctx.beginPath();
  ctx.roundRect(-w / 2, y - h / 2, w, h, r);
  ctx.fill();
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

const brass = ['#fff6b7', '#e69740', '#813d17', '#f1b057', '#713212'];
const chrome = ['#101727', '#b6c9dd', '#f9fcff', '#778696', '#192336', '#566071', '#dda75e', '#302029'];

function bulb(ctx, x, y) {
  dot(ctx, x, y + 0.009, 0.071, '#31110a');
  dot(ctx, x, y, 0.056, '#e5761d');
  glow(ctx, x, y, 0.215, '#ff9626eb');
  dot(ctx, x, y, 0.045, '#ffffc0');
  dot(ctx, x - 0.008, y - 0.006, 0.03, 'white');
}

function housing(ctx, count, red) {
  const w = count * 1.07 + 0.74;
  box(ctx, w + 0.08, 1.99, 0.31, '#070912b5', 0.1);
  box(ctx, w, 1.98, 0.3, ['#251926', '#b36830', '#5d2a12', '#291515'], 0.06);
  box(ctx, w, 1.94, 0.29, brass);
  box(ctx, w - 0.058, 1.88, 0.26, '#662818');
  box(ctx, w - 0.115, 1.8, 0.23, red ?
    ['#ff8060', '#b92122', '#5a121a', '#b82919', '#691519'] :
    ['#77e2da', '#127587', '#06344a', '#0a6272', '#073948']);
  box(ctx, w - 0.54, 1.42, 0.13, ['#65280c', '#d39655', '#fff0a4']);
  box(ctx, w - 0.61, 1.35, 0.11, ['#060813', '#251827', '#140f15']);
  const n = count * 3 + 1;
  for (const side of [-1, 1]) {
    for (let i = 0; i <= n; i++) bulb(ctx, (w - 0.55) * (i / n - 0.5), side * 0.806);
    for (let i = -2; i <= 2; i++) bulb(ctx, (w / 2 - 0.165) * side, i * 0.283);
  }
}

function tile(ctx, letter, active) {
  if (!letter) {
    box(ctx, 0.96, 1.17, 0.09, ['#090c18', '#322a27']);
    ctx.strokeStyle = active ? '#fff7a7' : '#eba951';
    ctx.lineWidth = 0.035;
    ctx.setLineDash([0.1, 0.062]);
    ctx.beginPath();
    ctx.roundRect(-0.43, -0.53, 0.86, 1.06, 0.09);
    ctx.stroke();
    if (active) {
      glow(ctx, 0, 0, 0.65, '#ffac3266');
      box(ctx, 0.38, 0.062, 0.03, '#fff2af');
      box(ctx, 0.062, 0.38, 0.03, '#fff2af');
    }
    return;
  }
  box(ctx, 1, 1.19, 0.09, '#4c2414', 0.055);
  box(ctx, 1, 1.185, 0.09, active ? ['#fffdda', '#ffbc22', '#ef7314'] : ['#fff5c5', '#da9b4c', '#925127'], 0.014);
  box(ctx, 0.96, 1.105, 0.083, active ? ['#ffffbd', '#ffdb48', '#ffad1e'] :
    ['#fffce7', '#fff3cb', '#ffd995'], -0.039);
  box(ctx, 0.88, 0.026, 0.013, '#ffffffdc', -0.554);
  ctx.save();
  ctx.scale(0.01, 0.01);
  ctx.font = '86px "Crane Slab", serif';
  ctx.textAlign = 'center';
  const base = ctx.measureText(letter).actualBoundingBoxAscent / 2 - 3.5;
  ctx.fillStyle = '#fffbed';
  ctx.fillText(letter, 0, base + 2.7, 79);
  ctx.fillStyle = active ? '#992015' : '#14233a';
  ctx.fillText(letter, 0, base, 79);
  ctx.restore();
  ctx.fillStyle = '#ffffff21';
  ctx.beginPath();
  ctx.moveTo(-0.47, -0.08);
  ctx.lineTo(0.47, -0.315);
  ctx.lineTo(0.47, -0.51);
  ctx.lineTo(-0.47, -0.51);
  ctx.fill();
}

function rail(ctx, width, size) {
  const rod = (y, h, colors) => {
    ctx.fillStyle = gradient(ctx, y, y + h, colors);
    ctx.fillRect(0, y, width, h);
  };
  rod(-size * 0.5, size * 0.96, ['#09101c', '#16172066', '#020e1800']);
  rod(-size * 0.22, size * 0.43, ['#3a4555', '#0d1422', '#35384b']);
  for (let x = 0; x < width; x += size * 0.113) {
    ctx.fillStyle = '#070c19';
    ctx.fillRect(x, -size * 0.08, size * 0.055, size * 0.16);
    ctx.fillStyle = '#64758c';
    ctx.fillRect(x, -size * 0.09, 1, size * 0.16);
  }
  rod(-size * 0.26, size * 0.225, chrome);
  rod(size * 0.04, size * 0.19, chrome);
  const n = Math.round(width / (size * 4.5));
  for (let i = 0; i <= n; i++) {
    const x = width * i / n;
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(size, size);
    box(ctx, 0.3, 0.6, 0.04, chrome);
    box(ctx, 0.21, 0.65, 0.03, brass);
    dot(ctx, 0, 0, 0.073, '#362020');
    dot(ctx, 0, 0, 0.052, '#d4944a');
    ctx.restore();
  }
}

export class Cabinet {
  constructor(ctx, scale) {
    this.ctx = ctx;
    this.scale = scale;
    this.parts = new Map();
  }

  stamp(key, x, y, width, height, unit, draw) {
    let part = this.parts.get(key);
    if (!part) {
      part = document.createElement('canvas');
      const resolution = Math.min(3, Math.max(1.5, this.scale));
      part.width = Math.ceil(width * resolution);
      part.height = Math.ceil(height * resolution);
      const face = part.getContext('2d');
      face.translate(part.width / 2, part.height / 2);
      face.scale(unit * resolution, unit * resolution);
      draw(face);
      this.parts.set(key, part);
    }
    this.ctx.drawImage(part, x - width / 2, y - height / 2, width, height);
  }

  rail(width, y, size) {
    this.stamp('rail', width / 2, y, width, size, 1, ctx => {
      ctx.translate(-width / 2, 0);
      rail(ctx, width, size);
    });
  }

  tile(x, y, size, letter, active) {
    this.stamp('key' + letter + active, x, y, size * 1.2, size * 1.4, size, ctx => tile(ctx, letter, active));
  }

  sign(x, y, size, word, focus, red, shine) {
    const ctx = this.ctx;
    this.stamp('frame' + word.length + red, x, y, size * (word.length * 1.07 + 1.1), size * 2.35,
      size, ctx => housing(ctx, word.length, red));
    for (let i = 0; i < word.length; i++) {
      const center = x + (i - (word.length - 1) / 2) * size * 1.07;
      const active = i === focus;
      if (active) glow(ctx, center, y, size * 1.2, '#ffd044c9');
      this.tile(center, y - (active && word[i] !== ' ' ? size * 0.09 : 0), size, word[i].trim(), active);
    }
    const chase = Math.floor(shine * (word.length * 3 + 2));
    const offset = size * (word.length * 1.07 + 0.19) * (chase / (word.length * 3 + 1) - 0.5);
    for (const side of [-1, 1]) glow(ctx, x + offset * side, y + size * 0.806 * side, size * 0.49, '#fff599a0');
  }
}
