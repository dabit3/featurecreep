import { sounds, clamp } from './crossing.js';
import { glow, oval, sparkle } from './landscape.js';

const bowl = new Path2D('M145 169 C85 169 45 213 45 267 C45 312 78 351 112 359 Q145 361 178 359 C213 352 249 312 249 267 C249 212 204 169 145 169 Z');

function wave(kind, t, time) {
  const phase = time * 4;
  if (kind === 'door') return Math.sin(43 * t) * Math.exp(-Math.abs(t - .5) * 9);
  if (kind === 'bell') return Math.sin(29 * t - phase) * Math.cos(7 * t);
  if (kind === 'bird') return Math.sin(54 * t ** 2 - phase * 2) * Math.cos(9 * t - 1);
  if (kind === 'record') return Math.sin(34 * t - phase * 2) * (.6 + .4 * Math.cos(t * 75));
  return Math.sin(13 * t - phase * .68);
}

function frequency(c, kind, width, height, time, weight) {
  const tone = sounds[kind].color;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const y = wave(kind, u, time) * height * Math.sin(Math.PI * u);
    c.lineTo(width * (u - .5), y);
  }
  for (const [width, color] of [[10, tone + '32'], [4, tone], [1.6, '#fffdf3']]) {
    c.lineWidth = weight * width;
    c.strokeStyle = color;
    c.stroke();
  }
}

export function bottle(c, art, state, kind, time, event, age) {
  const full = state === 'full';
  const pop = event === 'catch' || event === 'pour' ? Math.sin(Math.PI * clamp(age / .46)) : 0;
  const tilt = pop * (event === 'catch' ? -.12 : .94);
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  c.scale(c.canvas.width / 290, c.canvas.height / 410);
  c.translate(145, 250);
  c.rotate(tilt);
  c.scale(1 - pop * .25, 1 - pop * .25);
  c.translate(-145, -250);
  if (state === 'spent') c.globalAlpha = .59;
  c.save();
  c.clip(bowl);
  const g = c.createRadialGradient(161, 236, 5, 145, 267, 102);
  if (full) {
    const { color, ink } = sounds[kind];
    g.addColorStop(0, ink);
    g.addColorStop(.5, ink);
    g.addColorStop(.85, color);
    g.addColorStop(1, '#fafffd');
  } else {
    g.addColorStop(0, '#659cb335');
    g.addColorStop(.6, '#36688180');
    g.addColorStop(1, '#a5f9ffd4');
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 290, 410);
  if (full) {
    c.translate(145, 267);
    c.save();
    c.globalAlpha = .42;
    c.scale(1, -.67);
    frequency(c, kind, 205, 61, time - .26, 2.9);
    c.restore();
    frequency(c, kind, 204, 49, time, 3.8);
    for (let i = 0; i < 10; i++) {
      const y = 83 - (time * 31 + i * 69) % 170;
      sparkle(c, 80 * Math.sin(i * 12 + time), y, 5 + i % 5, '#fffce1');
    }
  }
  c.restore();
  c.drawImage(art.flask, 0, 0);
  c.drawImage(art.cork, 6 * pop, -52 * pop);
  c.restore();
}

function swim(c, img, w, h, time) {
  const cuts = 32;
  const sw = img.width / cuts;
  for (let i = 0; i < cuts; i++) {
    const u = i / cuts;
    const dy = Math.sin(u * 6.1 - time * 2) * u ** 3 * h * .13;
    c.drawImage(img, i * sw, 0, sw, img.height, w * (u - .5), -h / 2 + dy, w / cuts + .6, h);
  }
}

export function source(c, art, point, time, state, intro) {
  const { x, y, height: h, kind } = point;
  const img = art[kind];
  const w = h * img.width / img.height;
  const { color, ink } = sounds[kind];
  const width = intro ? w * 1.39 : Math.max(w * 1.32, h * 1.8);
  c.save();
  c.translate(x, y + Math.sin(time * 1.4 + x) * h * .03);
  if (state !== 'empty') c.globalAlpha = state === 'full' ? .84 : .62;
  glow(c, 0, 0, width * .66, color, .44);
  c.save();
  c.translate(0, h * .14);
  c.strokeStyle = ink + '5a';
  c.lineWidth = Math.max(3, h * .06);
  c.beginPath();
  c.ellipse(0, 0, width * .45, h * .25, -.08, 0, 2 * Math.PI);
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth *= .37;
  c.stroke();
  frequency(c, kind, width, h * .23, time, Math.max(.7, h / 135));
  c.restore();
  if (kind === 'whale') {
    c.rotate(.055 * Math.sin(time * 1.5));
    if (intro) swim(c, img, w, h, time);
    else c.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    const pivot = kind === 'bell' ? -.49 : .46;
    c.translate(0, h * pivot);
    c.rotate(Math.sin(time * (kind === 'bird' ? 5 : 3)) * (kind === 'bell' ? .15 : .04));
    c.drawImage(img, -w * .5, -h * (.5 + pivot), w, h);
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 9 + time * .56;
    const dx = width * (.3 + i % 4 * .05) * Math.cos(a);
    const dy = h * .48 * Math.sin(a);
    const r = Math.max(h * .025, 2) * (1 + Math.sin(time * 2 + i * 28));
    if (i % 3) sparkle(c, dx, dy, r, '#fffde6');
    else oval(c, dx, dy, r * .6, r * .6, color);
  }
  c.restore();
}

export function flight(c, start, dest, kind, age, size) {
  const { color } = sounds[kind];
  for (let i = 24; i >= 0; i--) {
    const t = (age - i * .006) / .38;
    if (t < 0 || t > 1) continue;
    const u = .5 - .5 * Math.cos(Math.PI * t);
    const x = start.x + (dest.x - start.x) * u + Math.sin(u * Math.PI * 2) * .55 * size;
    const y = start.y + (dest.y - start.y) * u - Math.sin(u * Math.PI) * size * 1.3;
    const r = size * (1 - i / 25);
    oval(c, x, y, r * .047, r * .047, color);
    if (!i) {
      glow(c, x, y, r * .6, color, .88);
      sparkle(c, x, y, r * .22, '#fff8d7');
    }
  }
}
