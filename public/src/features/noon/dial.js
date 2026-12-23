import { createMovement } from './movement.js';
import { hands, deadline } from './race.js';

const degree = Math.PI / 180;
const tau = 2 * Math.PI;
const track = 268;
const angle = degrees => (degrees - 90) * degree;

async function load(name) {
  const image = new Image();
  image.src = new URL('./' + name + '.webp', import.meta.url);
  await image.decode();
  return image;
}

function circle(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function arc(ctx, radius, from, to, color, width) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, angle(from), angle(to), from > to);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function gradient(ctx, radius, colors) {
  const g = ctx.createRadialGradient(-radius * .32, -radius * .43, 0, 0, 0, radius);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function spindle(ctx) {
  circle(ctx, 6, 9, 35, '#27160796');
  const polished = ['#fffadd', '#e5b95d', '#603617', '#e7a847', '#ffed9e', '#654017', '#201409'];
  circle(ctx, 0, 0, 34, gradient(ctx, 34, polished));
  circle(ctx, 0, 0, 25, '#362820');
  circle(ctx, 0, 0, 22, gradient(ctx, 23, ['#fffbde', '#e9a341', '#6d3007', '#f2be65']));
  circle(ctx, 0, 0, 14, '#39150a');
  circle(ctx, 0, 0, 12, gradient(ctx, 12, ['#ffc99c', '#ef3517', '#771304', '#310600', '#ca2714']));
  circle(ctx, -4, -6, 2.6, '#fffddf');
}

// Cache the raised metal and its soft contact shadow separately. The light
// stays at the upper left as the hand rotates underneath it.
function pointer(image, length, height, pivot) {
  const width = length + pivot;
  const plate = document.createElement('canvas');
  plate.width = (width + 26) * 2;
  plate.height = (height + 26) * 2;
  const ctx = plate.getContext('2d');
  ctx.scale(2, 2);
  ctx.shadowColor = '#190e04bd';
  ctx.shadowBlur = 10;
  ctx.drawImage(image, 13, 13, width, height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#1d100593';
  ctx.fillRect(0, 0, plate.width, plate.height);
  return (target, rotation) => {
    target.save();
    target.translate(6, 9);
    target.rotate(rotation);
    target.drawImage(plate, -pivot - 13, -height / 2 - 13, width + 26, height + 26);
    target.restore();
    target.save();
    target.rotate(rotation);
    target.drawImage(image, -pivot, -height / 2, width, height);
    target.restore();
  };
}

function lane(ctx, race, cue) {
  const { start, air } = race.tower;
  const a = race.angle;
  const run = race.distance % 360;
  if (race.lap === 2) arc(ctx, 303, 0, 360, '#146963', 6);
  if (run || race.phase === 'won') {
    const end = race.phase === 'won' ? start - 360 : start - run;
    arc(ctx, 303, start, end, race.lap === 1 ? '#146963' : '#c34b1c', 7);
    arc(ctx, 300, start, end, '#f9c04f', 1.8);
  }
  ctx.save();
  ctx.rotate(start * degree);
  for (let j = 0; j < 8; j++) {
    ctx.fillStyle = j % 2 ? '#1b322fe6' : '#fff8de';
    ctx.fillRect(-7, -302 + j * 8, 7, 8);
    ctx.fillStyle = j % 2 ? '#fff8de' : '#1b322fe6';
    ctx.fillRect(0, -302 + j * 8, 7, 8);
  }
  ctx.restore();
  if (race.phase === 'ready') {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((a - 16 - 7 * i) * degree);
      ctx.fillStyle = ['#144c4d', '#35605aba', '#38584d69'][i];
      ctx.beginPath();
      ctx.moveTo(13, -track - 17);
      ctx.lineTo(-2, -track);
      ctx.lineTo(13, -track + 17);
      ctx.lineTo(-1, -track + 17);
      ctx.lineTo(-16, -track);
      ctx.lineTo(-1, -track - 17);
      ctx.fill();
      ctx.restore();
    }
  }
  if (race.phase !== 'running') return;
  const inReach = hands.filter(hand => race.approach(hand) <= air);
  const pair = inReach.length >= 2;
  if (pair || cue === 'jump' || race.airborne) {
    const range = race.pace * (race.airborne || air);
    const color = pair || race.cleared.length >= 2 ? '#16cb966e' : '#ffba3775';
    arc(ctx, track, a, a - range, color, 72);
    arc(ctx, 232, a, a - range, '#ad6d22', 3);
  }
  // Glow around actual overlapping tips as well as projected multi-hand arcs.
  const second = race.handAngle(hands[0]);
  for (const hand of hands.slice(1)) {
    const other = race.handAngle(hand);
    const gap = Math.abs((second - other + 180) % 360 - 180);
    if (gap > 16 && !(pair && inReach.includes(hand))) continue;
    ctx.save();
    ctx.rotate(other * degree);
    ctx.translate(0, -track);
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 84);
    glow.addColorStop(0, '#ffffdb');
    glow.addColorStop(.38, '#ffca4299');
    glow.addColorStop(1, '#ffc03700');
    circle(ctx, 0, 0, 84, glow);
    ctx.restore();
  }
}

function runner(ctx, sprite, race, reduced) {
  const { angle: at, phase, age, distance, slowing, airborne } = race;
  const h = race.height;
  const size = 113 + h * (reduced ? 6 : 34);
  const frame = phase === 'tripped' ? 11 : airborne ? (h < .42 ? 9 : 10) :
    phase === 'running' ? 1 + Math.floor(distance * .5) % 8 : 0;
  const cell = sprite.height;
  ctx.save();
  ctx.rotate((at - 180) * degree);
  ctx.translate(0, track);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 50);
  shadow.addColorStop(0, '#301607a6');
  shadow.addColorStop(1, '#30160700');
  ctx.save();
  ctx.translate(0, 35);
  ctx.scale(1, .36 + h * .1);
  ctx.globalAlpha = 1 - h * .6;
  circle(ctx, 0, 0, 50, shadow);
  ctx.restore();
  if (phase === 'running' && !reduced) {
    for (let i = 0; i < 9; i++) {
      const u = (age * 2.8 + i * .374) % 1;
      const x = -20 - u * (slowing ? 52 : 105);
      const y = 26 - u * (i % 4) * 7 - u * u * 20;
      ctx.globalAlpha = (1 - u) * .87;
      circle(ctx, x, y, 4 - 2 * u, slowing ? '#c23313' : '#c58318');
      circle(ctx, x, y, 2.5 - u, '#ffed9d');
    }
    ctx.globalAlpha = 1;
  }
  ctx.translate(0, -h * (reduced ? 20 : 60));
  if (slowing) ctx.rotate(-.19);
  ctx.drawImage(sprite, frame * cell, 0, cell, cell, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function burst(ctx, race) {
  if (!race.lastJump?.saved) return;
  const dt = race.age - race.lastJump.at;
  if (dt > 1.45) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1.45 - dt) * 1.85);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const radius = 24 + Math.sqrt(dt) * (110 + i * 23 % 182);
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius + 87 * dt * dt - 50 * dt;
    const w = 1.5 + 3 * Math.abs(Math.sin(i * 3 + dt * 10));
    ctx.fillStyle = ['#fffad7', '#efae41', '#fff68c'][i % 3];
    ctx.fillRect(x - w, y - w, w * 2, w * 2);
    if (i % 3 === 0) {
      ctx.fillRect(x - w * 3, y, w * 6, 2);
      ctx.fillRect(x, y - w * 3, 2, w * 6);
    }
  }
  ctx.restore();
}

export async function createDial(canvas, mechanism) {
  const ctx = canvas.getContext('2d');
  const inner = mechanism.getContext('2d');
  const [second, minute, hour, courier, gears] = await Promise.all(
    ['second', 'minute', 'hour', 'courier', 'movement'].map(load));
  const movement = createMovement(gears);
  const pointers = [
    pointer(second, 414, 44, 35),
    pointer(minute, 362, 51, 25),
    pointer(hour, 312, 69, 31),
  ];
  let previous = -1;
  function resize() {
    const ratio = Math.min(2, devicePixelRatio);
    for (const surface of [canvas, mechanism]) {
      const side = Math.min(1440, Math.round(surface.clientWidth * ratio));
      if (side > 0 && side !== surface.width) surface.width = surface.height = side;
    }
    previous = -1;
  }
  function tick(seconds) {
    // Only the small skeleton window moves before the race starts.
    if (seconds >= previous && seconds - previous < 1 / 30) return;
    previous = seconds;
    const scale = mechanism.width / 410;
    inner.setTransform(scale, 0, 0, scale, mechanism.width / 2, mechanism.height / 2);
    movement(inner, seconds);
    arc(inner, 204, 0, 360, '#3d1f0ac9', 4);
  }
  function draw(race, animation, reduced, cue) {
    tick(animation);
    const scale = canvas.width / 860;
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    ctx.clearRect(-430, -430, 860, 860);
    lane(ctx, race, cue);
    for (let i = hands.length - 1; i >= 0; i--) {
      const hand = hands[i];
      pointers[i](ctx, angle(hand.start + Math.min(deadline, race.time) * hand.speed));
    }
    spindle(ctx);
    runner(ctx, courier, race, reduced);
    if (!reduced) burst(ctx, race);
  }
  resize();
  return { resize, draw, tick };
}
