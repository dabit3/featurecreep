import { clamp, ground, pose, runner } from './journey.js';
import { drawHand } from './hand.js';

const tau = Math.PI * 2;
const grade = {
  day:  { light: '#fff4b9', wire: '#25242aab', tint: [1, 1, 1] },
  sea:  { light: '#ffc287', wire: '#372327b5', tint: [.99, .76, .65] },
  lake: { light: '#bedfff', wire: '#0c1c2cd6', tint: [.52, .65, .88] },
};

async function load(key) {
  const image = new Image();
  image.src = new URL('./art/' + key + '.webp', import.meta.url);
  await image.decode();
  return [key, image];
}

export async function loadArt() {
  const files = ['day', 'sea', 'lake', 'pole', 'grass', 'concrete', 'cabin', 'stride',
    'house-1', 'house-2', 'house-3', 'house-4', 'house-4-night'];
  return Object.fromEntries(await Promise.all(files.map(load)));
}

function layer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

// Grade once on a change of route, never read pixels on the animation path.
function relight(image, [r, g, b]) {
  const ctx = layer(image.width, image.height);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] *= r;
    data[i + 1] *= g;
    data[i + 2] *= b;
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fill();
}

function glow(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function glass(art, sky) {
  const ctx = layer(art.cabin.width, art.cabin.height);
  ctx.scale(2, 2);
  const light = grade[sky].light;
  const shade = ctx.createLinearGradient(0, 0, 0, 600);
  shade.addColorStop(0, '#060e1c78');
  shade.addColorStop(.48, '#08101d00');
  shade.addColorStop(.85, '#070d1500');
  shade.addColorStop(1, '#090e1b6b');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1280, 600);
  const reflection = ctx.createLinearGradient(38, 142, 401, 326);
  for (const [offset, alpha] of [[0,'00'], [.28,'13'], [.29,'07'], [.5,'00'], [.85,'08'], [1,'00']]) {
    reflection.addColorStop(offset, '#ebf8ff' + alpha);
  }
  ctx.fillStyle = reflection;
  ctx.fillRect(0, 0, 1280, 600);
  for (let i = 1; i <= 155; i++) {
    const x = 52 + i * 309.14 % 1120, y = 40 + i * i * 8.63 % 540;
    oval(ctx, x, y, .3 + i % 4 * .26, .6, light + (i % 5 ? '31' : '66'));
  }
  glow(ctx, 813, sky === 'lake' ? 235 : 340, 182, 182, light + '29');
  ctx.drawImage(art.cabin, 0, 0, 1280, 720);
  return ctx.canvas;
}

// Crop the moving panorama again in the mirror, with the road receding behind us.
function mirror(ctx, image, sky, distance) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(1026, 440, 148, 108);
  ctx.clip();
  ctx.drawImage(image, 1070 + distance * .022, 170, 1040, 781, 1026, 440, 148, 108);
  ctx.fillStyle = sky === 'lake' ? '#111e33' : '#625250';
  ctx.beginPath();
  ctx.moveTo(1026, 543);
  ctx.lineTo(1160, 506);
  ctx.lineTo(1174, 505);
  ctx.lineTo(1174, 548);
  ctx.lineTo(1026, 548);
  ctx.fill();
  ctx.strokeStyle = grade[sky].light + 'bf';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1026, 541);
  ctx.lineTo(1166, 505);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const depth = ((i + distance / 188) % 5 / 5) ** 2;
    const x = 1162 - depth * 142, y = 506 + depth * 35;
    ctx.fillStyle = '#181820';
    ctx.fillRect(x, y - 11 * depth, 3 * depth, 12 * depth);
    ctx.fillStyle = grade[sky].light;
    ctx.fillRect(x, y - 11 * depth, 3 * depth, 4 * depth);
  }
  ctx.fillStyle = '#080c1899';
  ctx.beginPath();
  ctx.moveTo(1162, 440);
  ctx.lineTo(1175, 440);
  ctx.lineTo(1175, 548);
  ctx.lineTo(1128, 548);
  ctx.quadraticCurveTo(1156, 494, 1162, 440);
  ctx.fill();
  ctx.fillStyle = '#12203026';
  ctx.fillRect(1026, 440, 148, 108);
  ctx.restore();
}

function panorama(ctx, image, sky, distance, time) {
  const x = (sky === 'day' ? -25 : -131) - distance * .018;
  ctx.drawImage(image, x, 0, 1460, 620);
  if (sky === 'day') {
    // The rice rows move progressively faster between the village and the road.
    for (let i = 0; i < 14; i++) {
      const y = 446 + i * 6;
      ctx.drawImage(image, 0, y * image.height / 620, image.width, 7 * image.height / 620,
        x - distance * i * i * .000071, y, 1460, 7);
    }
  } else {
    const moon = sky === 'lake';
    const path = x + (moon ? .669 : .656) * 1460;
    const water = moon ? 381 : 424;
    ctx.fillStyle = grade[sky].light;
    for (let i = 0; i < 185; i++) {
      const t = (i * .618) % 1;
      const u = Math.sin(i * 383.7 + time * .15);
      const v = Math.cos(i * 11.2 + time * 5);
      ctx.globalAlpha = (.06 + .5 * v * v) * (1 - Math.abs(u));
      ctx.fillRect(path + u * (23 + t * 156), water + t * (530 - water), 2 + 9 * t, .5 + t);
    }
    ctx.globalAlpha = 1;
  }
}

function lines(ctx, pole, sky, distance) {
  const gap = 1430;
  const first = (sky === 'day' ? 1365 : 240) - (distance * .68 % gap);
  ctx.strokeStyle = grade[sky].wire;
  for (let x = first - gap; x < 1370; x += gap) {
    for (const [dx, y, drop] of [[-38, 129, 94], [39, 132, 111], [-20, 167, 106], [24, 237, 175]]) {
      ctx.lineWidth = y === 237 ? 1.6 : .85;
      ctx.beginPath();
      ctx.moveTo(x + dx, y);
      ctx.quadraticCurveTo(x + dx + gap / 2, y + drop, x + dx + gap, y);
      ctx.stroke();
    }
    if (x > -65) ctx.drawImage(pole, x - 50, 116, 100, 441);
  }
}

function verge(ctx, art, sky, distance) {
  const light = grade[sky].light;
  if (sky === 'day') {
    for (let x = -(distance * .65 % 708); x < 1280; x += 708) {
      ctx.drawImage(art.grass, x, 462, 709, 100);
    }
  }
  for (let x = -(distance * .8 % 807); x < 1280; x += 807) {
    const top = sky === 'day' ? 497 : 511;
    for (let i = 0; i < 4; i++) {
      const left = x + i * 175 + 20;
      ctx.fillStyle = '#474042';
      ctx.fillRect(left, top - 3, 8, 43);
      ctx.fillStyle = light + 'bb';
      ctx.fillRect(left + 4, top - 3, 3, 43);
    }
    const rail = ctx.createLinearGradient(0, top, 0, top + 13);
    rail.addColorStop(0, light);
    rail.addColorStop(.18, '#7b797a');
    rail.addColorStop(.6, light);
    rail.addColorStop(.95, '#423f44');
    ctx.fillStyle = rail;
    ctx.fillRect(x + 3, top, 568, 13);
    for (let i = 0; i < 4; i++) oval(ctx, x + i * 175 + 24, top + 5, 1.6, 1.6, '#403b3c');
  }
  for (let x = -(distance % 720); x < 1280; x += 720) {
    ctx.drawImage(art.concrete, x, ground, 721, 74);
  }
}

function houses(ctx, art, run) {
  for (const house of run.route.houses) {
    const { width, height } = house;
    const x = run.phase === 'ready' && house === run.house ? 786 : house.center - run.distance;
    if (x < -110 || x > 1390) continue;
    glow(ctx, x - 10, ground + 5, width * .71, 16, '#211618a9');
    oval(ctx, x, ground + 2, width * .49, 5, '#2417118c');
    ctx.drawImage(art['house-' + house.id], x - width / 2, ground - height + 1, width, height);
  }
}

function sparks(ctx, x, y, t, color) {
  if (t < 0 || t > 1) return;
  ctx.globalAlpha = 1 - t;
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.4;
    oval(ctx, x + Math.cos(angle) * (13 + 56 * t), y - Math.abs(Math.sin(angle)) * 67 * t + 37 * t * t,
      1.5 + i % 3, 2, color);
  }
  ctx.globalAlpha = 1;
}

function trace(ctx, body, run, time, reduced) {
  const { tips, jump } = body;
  const strength = run.cue ? 1 : run.power;
  for (const tip of tips) {
    const h = Math.max(0, ground - tip.y);
    ctx.globalAlpha = 1 / (1 + h * .05);
    glow(ctx, tip.x, ground + 3, 20 + h * .25, 5 + h * .05, '#160d14ed');
  }
  ctx.globalAlpha = 1;
  if (run.phase === 'miss') {
    const { x, y } = run.impact;
    glow(ctx, x, y, 40, 40, '#ff4e27ee');
    if (!reduced) sparks(ctx, x, y, (time - run.time) * 2, '#ff7345');
    return;
  }
  const radius = 32 + strength * 13;
  const x = runner + 22 * body.arc;
  if (strength) {
    glow(ctx, x, ground, 108, 42, '#ffb100c0');
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#fff36e';
  }
  ctx.lineWidth = 3 + strength * 2;
  ctx.strokeStyle = strength ? '#fff799' : jump > 0 ? '#fff8d1e0' : '#fff7c286';
  ctx.beginPath();
  ctx.ellipse(x, ground + 4, radius, radius * .215, 0, 0, tau);
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (!reduced) sparks(ctx, x, ground - 2, (time - run.landedAt) * 2.6, '#fff9af');
}

export function makeView(ctx, images, sky) {
  const art = { ...images };
  if (sky !== 'day') {
    for (const key of ['cabin', 'stride', 'pole', 'concrete', 'house-2', 'house-3']) {
      art[key] = relight(images[key], grade[sky].tint);
    }
  }
  const pane = glass(art, sky);
  return (run, time, reduced) => {
    const scale = ctx.canvas.width / 1280;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const body = pose(run);
    if (run.phase === 'ready' && !reduced) body.bounce += 2.4 * Math.sin(time * 2.7);
    const distance = reduced ? 0 : run.distance;
    panorama(ctx, art[sky], sky, distance, reduced ? 0 : time);
    lines(ctx, art.pole, sky, distance);
    verge(ctx, art, sky, distance);
    houses(ctx, art, run);
    trace(ctx, body, run, time, reduced);
    mirror(ctx, art[sky], sky, distance);
    ctx.drawImage(pane, 0, 0, 1280, 720);
    drawHand(ctx, art.stride, run, body);
  };
}
