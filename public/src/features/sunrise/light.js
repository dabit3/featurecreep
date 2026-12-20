import { clamp } from './flight.js';

export const tau = 2 * Math.PI;
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

export function gradient(g, stops) {
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

export function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}

export function surface(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

const flares = new Map();
export function bloom(c, x, y, rx, ry, color, power = 1) {
  if (power <= 0) return;
  if (!flares.has(color)) {
    const canvas = surface(256);
    const ctx = canvas.getContext('2d');
    const light = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    disk(ctx, 128, 128, 128, gradient(light, [
      [0, color], [.14, color + 'b0'], [.38, color + '50'], [.72, color + '10'], [1, color + '00'],
    ]));
    flares.set(color, canvas);
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= Math.min(power, 1);
  c.drawImage(flares.get(color), x - rx, y - ry, rx * 2, ry * 2);
  c.restore();
}

export function glint(c, x, y, r, color = '#ffbd69') {
  bloom(c, x, y, r, r, color, .75);
  bloom(c, x, y, r * 1.6, r * .043, color);
  bloom(c, x, y, r * .032, r * .56, '#fff8dd');
  disk(c, x, y, r * .052, '#fffdf1');
}

// Cache the soft outer scatter separately from the collimated core.
const scatter = new Map();
function haze(incoming) {
  if (scatter.has(incoming)) return scatter.get(incoming);
  const canvas = surface(384, 256);
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(384, 256);
  for (let x = 0; x < 384; x++) {
    const f = x / 383;
    const width = mix(54, incoming ? 39 : 23, f);
    const energy = 88 * smooth(f * 6) * smooth((1 - f) * 5);
    for (let y = 0; y < 256; y++) {
      const index = 4 * (y * 384 + x);
      pixels.data[index] = 255;
      pixels.data[index + 1] = 126;
      pixels.data[index + 2] = 46;
      pixels.data[index + 3] = energy * Math.exp(-(((y - 128) / width) ** 2));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  scatter.set(incoming, canvas);
  return canvas;
}

export function ray(c, a, b, radius, energy, incoming, time) {
  if (energy <= .001) return;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  c.save();
  c.translate(a.x, a.y);
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = energy * (incoming ? .42 : .83);
  const cone = (start, end, center, fade) => {
    const width = Math.max(start, end);
    c.fillStyle = gradient(c.createLinearGradient(0, -width, 0, width),
      [[0, '#ff992000'], [.35, fade], [.5, center], [.65, fade], [1, '#ff992000']]);
    c.beginPath();
    c.moveTo(0, -start);
    c.lineTo(length, -end);
    c.lineTo(length, end);
    c.lineTo(0, start);
    c.fill();
  };
  c.drawImage(haze(incoming), 0, -radius * 1.47, length, radius * 2.94);
  cone(radius * (incoming ? .48 : .31), radius * (incoming ? .36 : .105), '#ffbc57a3', '#ff9c4073');
  cone(radius * .061, radius * .027, '#fffcee', '#ffe0949c');
  for (let i = -6; i <= 6; i++) {
    const k = i + .32 * Math.sin(2 * time + i);
    c.beginPath();
    c.moveTo(0, radius * k * .062);
    c.lineTo(length, radius * k * (incoming ? .051 : .009));
    c.strokeStyle = i % 3 === 0 ? '#fff4c557' : '#ffbf5e43';
    c.lineWidth = .45 + .007 * radius;
    c.stroke();
  }
  c.fillStyle = '#fff3d6ab';
  for (let i = 0; i < 32; i++) {
    const f = (time * (.48 + .17 * Math.sin(i)) + i * .618) % 1;
    c.fillRect(f * length, radius * Math.sin(i * 41) * (.28 - f * .2), 1 + 4 * f, .95);
  }
  c.restore();
}

// Etch the seams and individual facet tints once. The reflected panorama
// moves underneath this layer as the mount changes pitch.
export function silver() {
  const sheet = surface(640);
  const c = sheet.getContext('2d');
  const size = 69;
  c.translate(320, 320);
  for (let j = -4; j <= 4; j++) {
    for (let i = -3; i <= 3; i++) {
      const x = size * Math.sqrt(3) * (i + (j % 2) * .5);
      const y = size * 1.5 * j;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k * tau / 6;
        c.lineTo(x + Math.sin(a) * size, y + Math.cos(a) * size);
      }
      c.closePath();
      c.fillStyle = Math.sin(i * 16 + j * 23) > .25 ? '#e3fbff31' : '#37190821';
      c.fill();
      c.strokeStyle = '#1d1425c4';
      c.lineWidth = 3;
      c.stroke();
      c.save();
      c.translate(-1, -1);
      c.strokeStyle = '#fff1c1a6';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      disk(c, x, y - size, 3, '#302525');
    }
  }
  const shade = c.createRadialGradient(0, 0, 195, 0, 0, 320);
  disk(c, 0, 0, 320, gradient(shade, [[0, '#1c141000'], [.8, '#120b0640'], [1, '#150e06e6']]));
  return sheet;
}

export function mirror(c, art, p, time, light) {
  const { x, y, r, tilt, facing } = p;
  const edge = r * .817;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  // The stepped back of the frame remains visible when the mirror banks.
  c.scale(1, facing);
  const thickness = r * .09 / facing;
  disk(c, 0, -thickness, r * .98, '#192331');
  c.drawImage(art.rim, -r, -r - thickness, r * 2, r * 2);
  disk(c, 0, -.54 * thickness, r * .99, '#0a121dba');
  disk(c, 0, 0, r * .97, '#161b21');
  c.save();
  c.beginPath();
  c.arc(0, 0, edge, 0, tau);
  c.clip();
  c.save();
  c.rotate(-tilt * .69);
  const pan = clamp((tilt - .8) * 1.1, -.42, .42) + .035 * Math.sin(time * .75);
  c.drawImage(art.reflection, (-1.55 + pan) * edge, (-1.51 + pan * .52) * edge, edge * 3.1, edge * 3.1);
  c.fillStyle = 'rgba(0, 24, 56, ' + (.83 * (1 - light)) + ')';
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
  c.drawImage(art.silver, -edge, -edge, 2 * edge, 2 * edge);
  // Schlick approximation for a coated silver reflector at grazing angles.
  const fresnel = .87 + .13 * (1 - facing) ** 5;
  bloom(c, r * pan, r * pan * .32, r * .98, r * .55, '#ffbd69', fresnel * light * .62);
  c.restore();
  c.drawImage(art.rim, -r, -r, 2 * r, 2 * r);
  c.restore();
  if (light > 0) {
    c.save();
    c.globalAlpha *= light;
    glint(c, x, y, r * (.47 + .08 * Math.sin(4 * time)));
    glint(c, x - r * .976 * Math.cos(tilt), y - r * .976 * Math.sin(tilt), r * .24);
    c.restore();
  }
}
