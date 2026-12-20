import { LEAP, STAMPS, TAPE_HEIGHT, TAPE_LENGTH, WARNING, stage } from './filing.js';

const tau = 2 * Math.PI;
const clamp = v => Math.min(1, Math.max(0, v));
const point = (layout, x) => layout.margin + layout.span * x;

export function artUrl(name) {
  return new URL('./art/' + name + '.webp', import.meta.url).href;
}

export async function loadArt() {
  const entries = await Promise.all(['hall', 'clerk', 'runner', 'stamp', 'carbon', 'motes'].map(async name => {
    const image = new Image();
    image.src = artUrl(name);
    await image.decode();
    return [name, image];
  }));
  return Object.fromEntries(entries);
}

function sprite(c, img, frame, size, pivot = .5) {
  const cell = img.width / 4;
  c.drawImage(img, frame % 4 * cell, Math.floor(frame / 4) * cell, cell, cell,
    -size / 2, -size * pivot, size, size);
}

function light(c, x, y, rx, ry, color) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const haze = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  haze.addColorStop(0, color);
  haze.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = haze;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function line(c, x0, y0, x1, y1, width, color) {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// The shutter unwinds behind the front lip of the counter.
function shutter(c, w, h, fall) {
  const length = h * .402;
  const edge = Math.min(w * .501, Math.max(w, h * 1.63) * .256);
  const slat = length / 14;
  const bottom = h * .13 + length * fall;
  c.save();
  c.beginPath();
  c.rect(w / 2 - edge, h * .13, edge * 2, length);
  c.clip();
  const metal = c.createLinearGradient(w / 2 - edge, 0, w / 2 + edge, 0);
  for (const [x, color] of [[0, '#394746'], [.06, '#748584'], [.32, '#94a8a4'],
    [.59, '#5d6e6b'], [.88, '#bdc1a9'], [1, '#707769']]) metal.addColorStop(x, color);
  c.fillStyle = metal;
  c.fillRect(0, 0, w, bottom);
  for (let y = bottom; y > h * .13; y -= slat) {
    c.fillStyle = '#222e2c9c';
    c.fillRect(0, y - slat * .15, w, slat * .15);
    c.fillStyle = '#e8efe770';
    c.fillRect(0, y, w, slat * .1);
  }
  c.fillStyle = '#1a2929';
  c.fillRect(0, bottom - slat * .6, w, slat * .6);
  c.restore();
}

function clerk(c, art, g, t, outro) {
  const { width: w, floor } = g.layout;
  const h = floor / .88;
  const size = Math.min(h * .51, w * .9);
  const edge = h * .53;
  const beam = g.beams.find(b => g.time >= b.start - WARNING && g.time < b.start + .37);
  const strike = beam ? g.time - beam.start : -2;
  let frame = t % 3.9 > 3.76 ? 1 : 0;
  if (strike > -.52) frame = strike < -.27 ? 3 : strike < 0 ? 4 : 5;
  if (g.phase === 'filed' || g.phase === 'closed') frame = 2;
  const squash = frame === 5 ? .066 * Math.exp(-strike * 10) : 0;
  const height = size * (1 + Math.sin(t * 3.3) * .012 - squash);
  const lean = (g.x - .5) * size * .11;
  const center = w / 2 + lean;
  light(c, center, edge, size * .56, size * .065, '#000c13dc');
  c.drawImage(art.clerk, frame % 3 * 512, Math.floor(frame / 3) * 512, 512, 512,
    center - size * .5, edge - height * .837, size, height);
  if (frame === 5) {
    light(c, center - size * .21, edge + height * .034, size * .3, size * .09, '#ff4611b8');
  }
  if (g.phase === 'closed') shutter(c, w, h, clamp(outro / .31) ** 2);
}

// Alternating warm and cool carbon copies turn edge-on as they fall.
function paper(c, art, x, y, size, phase, page) {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(phase) * .76);
  c.transform(1, Math.cos(phase) * .25, .18, Math.cos(phase * 1.46), 0, 0);
  c.drawImage(art.carbon, page * 256, 0, 256, 320, -size / 2, -size * .62, size, size * 1.25);
  c.restore();
}

function air(c, art, layout, t) {
  const { width: w, floor: f } = layout;
  const size = Math.min(f * .087, w * .08);
  for (let i = 0; i < 5; i++) {
    const p = (t * .205 + .437 * i) % 1;
    const phase = p * 11 + i * 1.3;
    const x = (.057 + .118 * ((i * 739 % 113) / 113)) * w + Math.sin(phase) * size;
    c.globalAlpha = Math.min(p * 8, (1 - p) * 8, .68);
    paper(c, art, i % 2 ? x : w - x, f * (.17 + p * .79), size * (.72 + i % 3 * .25), phase, i % 3);
  }
  c.globalAlpha = .48;
  c.drawImage(art.motes, w * (.61 + .04 * Math.sin(t)), f * (.18 + .08 * Math.cos(t * .52)),
    w * .46, f * .75);
  c.globalAlpha = 1;
}

function stamp(c, art, g, drop, t) {
  const { stamp: s, floor: f } = g.layout;
  const x = point(g.layout, drop.x);
  const y = f * (1 - drop.y);
  const intro = g.phase === 'ready' ? 1 : clamp((g.time - drop.start) * 7);
  const pulse = Math.sin(6 * t) * .085;
  c.save();
  c.globalAlpha = intro;
  light(c, x, f + 2, s * 1.24, s * .26, '#ffad29ce');
  c.beginPath();
  c.ellipse(x, f + 1, s * (.68 + pulse), s * .123, 0, 0, tau);
  c.lineWidth = Math.max(1.5, s * .037);
  c.strokeStyle = '#ffda75';
  c.stroke();
  const gleam = .5 + .5 * Math.cos(7 * t);
  for (let i = 0; i < 3; i++) {
    const cy = y + (i + 1) * s * .82;
    if (cy > f - 3) break;
    const dy = s * .075;
    c.fillStyle = i ? '#ffde8580' : '#ffe297';
    c.beginPath();
    c.moveTo(x - dy * 2, cy);
    c.lineTo(x + dy * 2, cy);
    c.lineTo(x, cy + dy * 1.7);
    c.fill();
  }
  c.translate(x, y);
  c.scale(intro, intro);
  light(c, 0, 0, s * (1.24 + pulse), s * 1.36, '#ffb300d5');
  c.rotate(Math.sin(t * 5) * .19);
  sprite(c, art.stamp, Math.floor(t * 12) % 16, s * 1.18);
  const star = s * (.055 + .14 * gleam);
  const sx = s * .42;
  line(c, sx, -sx - star, sx, -sx + star, 2, '#fff5c1');
  line(c, sx - star, -sx, sx + star, -sx, 2, '#fff5c1');
  c.restore();
}

function player(c, art, g, t) {
  const { floor: f, height: h } = g.layout;
  const x = point(g.layout, g.x);
  const y = f * (1 - g.y);
  const size = h * 256 / 205;
  let pose = t % 3.4 > 3.27 ? 9 : 8;
  if (Math.abs(g.speed) > .055) pose = Math.floor(g.time * 13) % 8;
  if (g.time - g.landedAt < .095) pose = 13;
  if (g.airborne) {
    const u = (g.time - g.jumpedAt) / LEAP;
    pose = u < .22 ? 10 : u < .67 ? 11 : 12;
  }
  if (g.time < g.stunnedUntil || g.phase === 'closed') pose = 14;
  if (g.phase === 'filed') pose = 15;

  light(c, x - h * .13, f + 2, h * (.81 + g.y), h * .13, '#000806c9');
  c.save();
  c.translate(x, f + (f - y) * .4);
  c.scale(g.facing, -.42);
  c.globalAlpha = .16 * clamp(1 - g.y * 5);
  sprite(c, art.runner, pose, size, 240 / 256);
  c.restore();
  c.save();
  c.translate(x, y);
  c.scale(g.facing, 1);
  if (g.time < g.stunnedUntil) {
    light(c, 0, -h * .45, h, h, '#ff261da6');
    c.rotate(-.19);
  }
  sprite(c, art.runner, pose, size, 240 / 256);
  c.restore();
}

function tape(c, g, beam, t) {
  const { width: w, floor: f, span } = g.layout;
  const h = f * TAPE_HEIGHT;
  const length = span * TAPE_LENGTH;
  const elapsed = g.time - beam.start;
  c.save();
  c.translate(beam.direction > 0 ? 0 : w, f - h);
  c.scale(beam.direction, 1);
  if (elapsed < 0) {
    const power = 1 + elapsed / WARNING;
    const size = Math.max(15, h) * (1 + .11 * Math.sin(t * 24));
    light(c, 0, 0, size * (6 + power), size * 3.5, '#ff1014e8');
    line(c, 0, 0, w, 0, 1.5, '#ff645b9b');
    for (let i = 0; i < 3; i++) {
      const p = size * (.5 + i * .7);
      const color = i === 2 ? '#ff6653' : '#fff3ce';
      line(c, p, -size * .55, p + size * .41, 0, size * .18, color);
      line(c, p, size * .55, p + size * .41, 0, size * .18, color);
    }
  } else {
    const x = point(g.layout, beam.direction === 1 ? beam.x : 1 - beam.x);
    const left = x - length;
    light(c, x - length * .5, h, length * 1.34, h * 1.1, '#ff2922d0');
    light(c, x, 0, h * 4, h * 3.6, '#ff0d24df');
    light(c, left + length / 2, 0, length * 1.08, h * 2, '#ff0425fb');
    c.fillStyle = '#ed1429';
    c.fillRect(left, -h * .34, length, h * .68);
    for (let i = 0; i < 8; i++) {
      const ax = left + i * length / 8;
      line(c, ax, h * .3, ax + length / 13, -h * .3, length / 19, '#99081d');
    }
    line(c, left, -h * .32, x, -h * .32, 1.5, '#ff9381');
    line(c, left, 0, x, 0, h * .22, '#ff614b');
    line(c, left, 0, x, 0, Math.max(2, h * .11), '#fffadf');
    light(c, x, 0, h, h, '#fff4cc');
    for (let i = 0; i < 19; i++) {
      const age = (t * 4.3 + i * .431) % 1;
      const px = x - age * length * 1.6;
      const py = Math.sin(i * 74) * age * h * 1.85;
      line(c, px, py, px + h * .24, py * .9, 1.6, '#ffbd77');
    }
  }
  c.restore();
}

function burst(c, art, g, e, age) {
  const { height, floor } = g.layout;
  const x = point(g.layout, e.x);
  const y = (1 - e.y) * floor;
  c.save();
  c.globalAlpha = clamp(1 - age * 1.6);
  if (e.type === 'catch' || e.type === 'signed') {
    for (let i = 0; i < 17; i++) {
      const a = tau * i / 17;
      const r = height * age * (1.65 + i % 5 * .4);
      const dx = r * Math.cos(a);
      const dy = r * Math.sin(a);
      line(c, x + dx * .8, y + dy * .8, x + dx, y + dy, 2, e.type === 'catch' ? '#ffd34c' : '#a7fff5');
    }
  } else if (e.type === 'hit' || e.type === 'filed') {
    for (let i = 0; i < 14; i++) {
      const dx = height * age * Math.cos(i * 1.3) * 4;
      const dy = height * age * (age * 7 - 4 - i % 4);
      paper(c, art, x + dx, y + dy, height * .28, age * 9 + i, i % 3);
    }
  } else if (e.type === 'land') {
    light(c, x, floor, height * (.48 + age), height * .15, '#fff6be4d');
  }
  c.restore();
}

export function windowScene(canvas, art, reduced) {
  const c = canvas.getContext('2d');
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(2400000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Leave the full-size static plate in CSS; only redraw moving objects.
    canvas.style.setProperty('--hall-width', Math.max(w, h * 1.63) + 'px');
    return stage(w, h * .88);
  }
  function paint(g, clock, outro) {
    const { width: w, floor: f } = g.layout;
    const t = reduced.matches ? 0 : clock;
    c.clearRect(0, 0, w, f / .88);
    c.save();
    if (!reduced.matches && g.time < g.stunnedUntil) {
      const shake = (g.stunnedUntil - g.time) * 15;
      c.translate(Math.sin(t * 105) * shake, Math.cos(t * 89) * shake);
    }
    clerk(c, art, g, t, reduced.matches ? 1 : outro);
    if (!reduced.matches) air(c, art, g.layout, t);
    if (g.stamps < STAMPS && g.phase !== 'closed') {
      for (const drop of g.drops) {
        if (!drop.done && drop.start <= g.time) stamp(c, art, g, drop, t);
      }
    }
    for (const beam of g.beams) {
      if (beam.warned && !beam.done && g.phase === 'playing') tape(c, g, beam, t);
    }
    player(c, art, g, t);
    if (!reduced.matches) {
      for (let i = g.events.length - 1; i >= 0; i--) {
        const age = g.time + outro - g.events[i].time;
        if (age > .63) break;
        burst(c, art, g, g.events[i], age);
      }
    }
    c.restore();
  }
  return { resize, paint };
}
