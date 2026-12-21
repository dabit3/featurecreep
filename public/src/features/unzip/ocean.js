import { clamp, tau } from './voyage.js';

const { sin, cos, PI } = Math;

export function glow(ctx, x, y, radius, color, strength = 1) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.restore();
}

export function star(ctx, x, y, radius, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? radius * .12 : radius;
    ctx.lineTo(cos(i * PI / 4) * r, sin(i * PI / 4) * r);
  }
  ctx.fill();
  ctx.restore();
}

// Project the spray onto the two halves of an eccentric orbit. The same
// curve carries the specular streaks and the individual ballistic droplets.
function stream(t, sign, width, offset) {
  const a = PI * t;
  return [
    sign * (274 * cos(a) + 247 * sin(2 * a)),
    offset + sign * (width * sin(a) - 34 * sin(a * 2)),
  ];
}

export function plumes(ctx, art, run, clock, sign) {
  const flow = clamp(run.turn, 0, 1.2);
  if (flow < .06) return;
  const width = 148 + flow * 96;
  const offset = -run.gap * 7 + 21;
  const length = Math.min(1, flow * 1.52);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  const strength = clamp(flow * 1.3);
  for (let i = 0; i < 12; i++) {
    ctx.strokeStyle = i % 3 ? '#60e5ff' : '#0d9bda';
    ctx.globalAlpha = strength * (i % 3 ? .3 : .12);
    ctx.lineWidth = i % 3 ? 1.2 : 18 * flow;
    ctx.beginPath();
    for (let j = 0; j <= 72; j++) {
      const t = j / 72 * length;
      const spread = flow * sin(t * PI);
      const [x, y] = stream(t, sign, width, offset);
      ctx.lineTo(x + spread * (i - 6) * 9, y + spread * ((i - 6) * 6 + sin(t * 23 - clock * 2 + i) * 10));
    }
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const t = ((i / 12 + clock * .13) % 1) * length;
    const [x, y] = stream(t, sign, width, offset);
    const [x2, y2] = stream(t + .002, sign, width, offset);
    const scale = (.75 + .25 * sin(i * 35)) * flow;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(y2 - y, x2 - x) + .2);
    ctx.globalAlpha = strength * (.55 - t * .28);
    ctx.drawImage(art.surf, -139 * scale, -58 * scale, 278 * scale, 116 * scale);
    ctx.restore();
  }
  for (let i = 0; i < 210; i++) {
    const t = (i * .618 + clock * (.1 + .045 * sin(3 * i))) % 1;
    if (t > length) continue;
    const [x, y] = stream(t, sign, width, offset);
    const s = Math.sqrt(sin(PI * t)) * flow;
    const size = (i % 17 === 0 ? 5 : 1.9) * (.9 + .5 * sin(13 * i)) * strength;
    ctx.globalAlpha = strength * (.62 + .34 * cos(i + clock * 3));
    ctx.fillStyle = i % 4 ? '#b6fcff' : '#2ed9ff';
    ctx.beginPath();
    ctx.arc(x + 57 * sin(i * 67) * s, y + 61 * sin(i * 31) * s, size, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

export function interior(ctx, art, run, clock, top) {
  if (run.turn < .001) return;
  const depth = 14 + (run.water - run.moon.reserve) * .63;
  const wave = 3 * sin(2.6 * clock);
  const waterline = top + 14 + depth + wave;
  const h = 168 + depth * 2;
  ctx.save();
  ctx.fillStyle = '#022442';
  ctx.fillRect(-302, -200, 604, 440);
  ctx.translate(0, waterline);
  ctx.scale(1, -1);
  ctx.drawImage(art.sea, -h * 2 + 26 * sin(clock * .46), -h * .64, h * 4, h);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = .55;
  ctx.drawImage(art.surf, -355 + 42 * sin(clock * .4), -29, 710, 55);
  ctx.restore();
  glow(ctx, -140, top + 25, 160, '#13c4e9', .51);
  glow(ctx, 180, top + 25, 155, '#0ee3ef', .57);
  for (let i = 0; i < 74; i++) {
    const x = (i * 97 + clock * (32 + i % 30)) % 600 - 300;
    const y = waterline + (i * 13 % 85) - 21 + 22 * sin(.02 * x + i);
    ctx.fillStyle = i % 3 ? '#91f8fb96' : '#ffebc9';
    ctx.fillRect(x, y, 1 + i % 3, 1 + i % 2);
  }
  return waterline;
}

export function vessel(ctx, art, run, clock, waterline) {
  if (run.turn < .02) return;
  const boat = art[run.moon.vessel.toLowerCase()];
  const freed = run.phase === 'escaped';
  const flight = freed ? clamp(run.elapsed / 1.25) : 0;
  const rise = Math.sin(flight * PI / 2);
  const x = -46 + 440 * run.sail + (1 - run.sail) * sin(.7 * clock) * 16 - 115 * rise;
  const height = (run.moon.mast * 19 - 18) * (1 + .25 * rise);
  const y = (waterline + 13 * run.sail) * (1 - rise) + (height - 415) * rise;
  const width = height * boat.width / boat.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(.038 * sin(2.65 * clock) + .19 * rise);
  ctx.scale(1, -1);
  ctx.globalAlpha = .18;
  ctx.drawImage(boat, -width / 2, 0, width, height * .48);
  ctx.globalAlpha = 1;
  ctx.scale(1, 1 - 2 * rise);
  ctx.drawImage(boat, -width / 2, -height, width, height);
  ctx.scale(1, -1);
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(art.surf, -width * (.7 + run.sail * .6), -14, width * (1.18 + run.sail * .5), 27);
  ctx.restore();
  if (freed) {
    for (let i = 1; i <= 32; i++) {
      const a = i * 2.4;
      const r = 80 + 230 * flight;
      star(ctx, x + cos(a) * r, y - 50 + sin(a) * r, (1 - flight) * (6 + i % 15), '#ffe6aa');
    }
  }
}
