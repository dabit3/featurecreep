import { clamp, divide, heightPerUnit, mix, shore, surface } from './tide.js';
import { light, spray } from './art.js';

const wrap = (x, period) => ((x % period) + period) % period;

// Precompose the kilometres-distant ice and sky once per site/resize.
// Only the nearby shelves need to move at a different parallax rate.
export function panorama(art, site, w, h, density) {
  const canvas = document.createElement('canvas');
  const wide = w * 1.14;
  canvas.width = Math.ceil(wide * density);
  canvas.height = Math.ceil(h * density);
  const c = canvas.getContext('2d', { alpha: false });
  c.scale(density, density);
  const sky = art[site.sky];
  const height = Math.max(h * 0.81, wide * sky.height / sky.width);
  const width = height * sky.width / sky.height;
  const skyX = (wide - width) * (site.sky === 'aurora' ? 0.24 : 0.69);
  const horizon = h * (h < 500 ? 0.414 : 0.445);
  const skyY = Math.min(0, horizon - height * 0.67);
  c.fillStyle = '#081e35';
  c.fillRect(0, 0, wide, h);
  c.drawImage(sky, skyX, skyY, width, height);
  const ice = art.bergen;
  const rise = h * 0.352;
  const span = Math.max(wide * 0.77, rise * ice.width / ice.height);
  const top = horizon - h * 0.06;
  c.globalAlpha = 0.75;
  for (let x = -span * 0.1; x < wide; x += span) {
    c.drawImage(ice, x, top, span + 1, rise);
  }
  c.globalAlpha = 1;
  const haze = c.createLinearGradient(0, top, 0, top + rise);
  haze.addColorStop(0, '#799fbb00');
  haze.addColorStop(0.28, '#75a7c26e');
  haze.addColorStop(1, '#002140');
  c.fillStyle = haze;
  c.fillRect(0, top, wide, h - top);
  return canvas;
}

export function landscape(c, art, view, game, sky) {
  const { w, base, sx, sy, offset } = view;
  const drift = view.still ? 0 : Math.min(1, game.x / 500);
  // Blit at native resolution. A fractional destination would resample
  // the whole panorama every frame, even during a stationary hoist.
  c.save();
  c.resetTransform();
  c.drawImage(sky, -Math.round(drift * (sky.width - c.canvas.width)), 0);
  c.restore();
  const spacing = Math.max(35 * sx, w * 0.4);
  c.save();
  c.globalAlpha = 0.74;
  for (let i = 0; i < 3; i++) {
    const x = wrap(offset * 0.51 + i * spacing, 3 * spacing) - spacing * 0.7;
    const height = (15 + i * 2) * sy;
    if (x < w && x > -spacing * 0.56) {
      c.drawImage(art.reef, x, base - height, spacing * 0.56, height * 1.12);
    }
  }
  c.restore();
}

// Two repeating materials from the same wave sample. Keeping the specular
// strip and the caustics separate prevents seams as the tide moves.
export class Swell {
  constructor(atlas) {
    this.atlas = atlas;
    this.sheet = document.createElement('canvas');
    this.sheet.width = 512;
    this.sheet.height = 160;
    this.c = this.sheet.getContext('2d', { alpha: false });
  }

  update(c, time) {
    const frame = Math.floor(time * 15) % 48;
    if (this.frame === frame) return;
    this.frame = frame;
    this.c.drawImage(this.atlas, (frame % 8) * 512, Math.floor(frame / 8) * 160,
      512, 160, 0, 0, 512, 160);
    this.pattern = c.createPattern(this.sheet, 'repeat-x');
  }

  fill(c, path, x, y, width, height) {
    this.pattern.setTransform(new DOMMatrix([width / 512, 0, 0, height / 160, x, y]));
    c.fillStyle = this.pattern;
    c.fill(path);
  }
}

function basin(c, swell, view, game, left, right, water, edge) {
  if (right <= left || water <= 0) return;
  const { offset, sx, sy, Y, X, time } = view;
  const level = Y(heightPerUnit * water);
  const cap = Math.max(18, sy * 4.3);
  const bottom = level + cap * 1.3;
  const lip = new Path2D();
  const back = new Path2D();
  const samples = Math.ceil((right - left) / clamp(sx * 0.61, 3, 9));
  for (let i = 0; i <= samples; i++) {
    const x = mix(left, right, i / samples);
    const y = Y(surface((x - offset) / sx, game.time, water, edge));
    lip.lineTo(x, y + sy * 0.29);
    back.lineTo(x, y - cap * 0.72);
  }
  const start = offset - time * sx * 0.55;
  const width = Math.max(320, sx * 55);
  // The reflective strip ends at the lip. Don't tile transparent rows
  // over the submerged half of the canvas.
  back.lineTo(right, level + cap * 0.3);
  back.lineTo(left, level + cap * 0.3);
  back.closePath();
  c.fillStyle = '#102e46';
  c.fill(back);
  c.globalAlpha = 0.79;
  swell.fill(c, back, start, level - cap * 1.87, width, cap * 4.15);
  c.globalAlpha = 1;
  c.strokeStyle = '#caffffdf';
  c.lineWidth = 1.6;
  c.stroke(lip);
  lip.lineTo(right, bottom);
  lip.lineTo(left, bottom);
  c.fillStyle = '#020f21';
  c.fillRect(left, bottom - 1, right - left, view.h - bottom + 1);
  swell.fill(c, lip, start, level - cap * 2.86, width, cap * 4.15);
  const depth = c.createLinearGradient(0, level - cap * 0.68, 0, bottom);
  depth.addColorStop(0, '#22d4e78f');
  depth.addColorStop(0.43, '#008eb986');
  depth.addColorStop(0.77, '#1091cb3d');
  depth.addColorStop(1, '#0a7fcc00');
  c.fillStyle = depth;
  c.fill(lip);
  if (edge < Infinity && water > 12 && X(edge) > -20 && X(edge) < view.w + 20) {
    const y = Y(surface(edge - 3, game.time, water, edge));
    light(c, X(edge - 3), y, sx * 8, sy * 1.5, '#63ffff', 0.48);
    if (!view.still) spray(c, X(edge - 3), y, sx * 5, sy * 2.6, time, 35, -1);
  }
}

export function ocean(c, swell, view, game) {
  const { X, w } = view;
  swell.update(c, view.time);
  let left = clamp(X(divide), 0, w);
  basin(c, swell, view, game, 0, left, game.water.raft, Infinity);
  for (let i = 0; i < game.site.jumps && left < w; i++) {
    const edge = shore(i);
    const right = i === game.site.jumps - 1 ? w : clamp(X(edge + 9), 0, w);
    basin(c, swell, view, game, left, right, game.water.run, edge);
    left = right;
  }
}

export function deepShade(c, view) {
  const top = view.base - Math.min(view.sy * 6, 70);
  const bottom = view.base + 5 * view.sy;
  const shade = c.createLinearGradient(0, top, 0, bottom);
  shade.addColorStop(0, '#010b1b00');
  shade.addColorStop(1, '#020f21');
  c.fillStyle = shade;
  c.fillRect(0, top, view.w, bottom - top);
  c.fillStyle = '#020f21';
  c.fillRect(0, bottom - 1, view.w, view.h - bottom + 1);
}

export function pump(c, art, view, game, direction) {
  const { X, Y, sx, sy, time, base } = view;
  const x = X(divide);
  const size = Math.min(11.2 * sx, 9 * sy);
  if (x < -size * 1.25) return;
  const y = Y(22);
  const height = size * art.pump.height / art.pump.width;
  const column = Math.max(size * 1.4, Math.min(sy * 14, sx * 17));
  c.drawImage(art.reef, x - column * 0.5, y - height * 0.16, column, base - y + 7 * sy);
  for (const side of [-1, 1]) {
    const pipe = x + side * size * 0.69;
    const out = Y((side === -1 ? game.water.raft : game.water.run) * heightPerUnit);
    c.beginPath();
    c.moveTo(x, y - height * 0.38);
    c.lineTo(pipe - side * size * 0.16, y - height * 0.38);
    c.quadraticCurveTo(pipe, y - height * 0.38, pipe, y - height * 0.22);
    c.lineTo(pipe, out);
    c.strokeStyle = '#061a2c';
    c.lineWidth = size * 0.122;
    c.stroke();
    c.strokeStyle = '#668399';
    c.lineWidth = size * 0.084;
    c.stroke();
    c.strokeStyle = '#123854';
    c.lineWidth = size * 0.059;
    c.stroke();
    if (direction) {
      c.setLineDash([size * 0.115, size * 0.09]);
      c.lineDashOffset = direction * side * time * size * 1.55;
      c.strokeStyle = side < 0 ? '#ffb278' : '#78ffe1';
      c.stroke();
      c.setLineDash([]);
      light(c, pipe, out, size * 0.4, sy * 1.1, '#6feaff', 0.8);
      if (direction === -side && !view.still) {
        spray(c, pipe, out, size * 0.55, sy * 2.5, time, 80, side);
      }
    }
  }
  c.drawImage(art.pump, x - size / 2, y - height, size, height);
  c.save();
  c.translate(x + size * 0.002, y - height * 0.484);
  c.beginPath();
  c.arc(0, 0, size * 0.245, 0, 2 * Math.PI);
  c.clip();
  c.rotate(view.still ? 0 : game.wheel);
  c.drawImage(art.pump, -size * 0.502, -height * 0.516, size, height);
  c.restore();
  if (direction) light(c, x, y - height * 0.48, size * 0.39, size * 0.39, '#00cee5', 0.48);
}
