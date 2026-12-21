import { clamp, mix, metres } from './route.js';
import { drawNeedle } from './tools.js';

function stroke(ctx, path, width, color) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke(path);
}

function silk(ctx, path, gauge) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.translate(0, gauge * .48);
  stroke(ctx, path, gauge * 1.24, '#46160860');
  ctx.translate(0, -gauge * .48);
  stroke(ctx, path, gauge, '#8c0b18');
  stroke(ctx, path, gauge * .72, '#ec2336');
  ctx.translate(0, -gauge * .15);
  stroke(ctx, path, gauge * .23, '#ffb165');
  ctx.setLineDash([gauge * .28, gauge * 1.22]);
  stroke(ctx, path, gauge * .42, '#ffe29e');
  ctx.restore();
}

function disc(ctx, p, radius, color) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function sparkle(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#fffce2';
  ctx.beginPath();
  ctx.moveTo(0, -1);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(.07, -.07, 1, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

// Project a row of punctures across the depth of each lip. Alternate
// overhand and underhand passes so only the working end has slack.
function puncture(link, i) {
  const right = i % 2 !== 0;
  const p = right ? link.b : link.a;
  const z = Math.floor(i / 2) / 4 - .5;
  return { x: p.x + (right ? 17 : -19) + z * (right && link.wall ? 17 : 7),
    y: p.y + 4 + z * (right && link.wall ? 55 : 27) };
}

export function stitches(ctx, link, progress) {
  const count = clamp(progress / .69, 0, 1) * 9;
  const loose = 1 - clamp((progress - .58) / .27, 0, 1);
  let tip = puncture(link, 0);
  const holes = [];
  for (let i = 0; i <= 9; ++i) {
    const p = puncture(link, i);
    holes.push(p);
    if (i > count) break;
    disc(ctx, p, 5, '#ffdc83');
    disc(ctx, p, 4, '#471312');
  }
  for (let i = 1; i < holes.length; i++) {
    const p = holes[i - 1], q = holes[i];
    const t = Math.min(1, count - i + 1);
    const sag = (i % 2 ? -1 : 1) * loose * (17 + 27 * (1 - t)) + 2 - link.tension;
    const y = mix(p.y, q.y, t) + 4 * t * (1 - t) * sag;
    tip = { x: mix(p.x, q.x, t), y };
    const path = new Path2D();
    path.moveTo(p.x, p.y);
    path.quadraticCurveTo(mix(p.x, q.x, .5 * t), mix(p.y, q.y, t * .5) + 2 * t * sag, tip.x, y);
    silk(ctx, path, 5.15);
  }
  if (progress >= .86) {
    const knot = new Path2D();
    knot.ellipse(tip.x, tip.y - 4, 7, 5, -.45, 0, Math.PI * 2);
    silk(ctx, knot, 4);
  }
  return tip;
}

export function eye(ctx, p, size, red, active, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(size, size);
  const center = { x: 0, y: 0 };
  const brass = ctx.createLinearGradient(0, -16, 3, 15);
  for (const [t, c] of [[0, '#ffffe7'], [.3, '#ffcd68'], [.59, '#ae5323'], [.92, '#ffcb68'], [1, '#fff3ae']]) {
    brass.addColorStop(t, c);
  }
  const pulse = .5 + .5 * Math.sin(time * 4);
  ctx.globalAlpha = .24 + pulse * .27;
  disc(ctx, center, (active ? 29 : 24) + pulse * 3, red ? '#ff3636' : '#ffe07c');
  ctx.globalAlpha = 1;
  if (active) {
    const circle = new Path2D();
    circle.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = time * -12;
    stroke(ctx, circle, 2, '#fffef2');
    ctx.setLineDash([]);
  }
  disc(ctx, { x: 0, y: 2 }, 17, '#34150d85');
  disc(ctx, center, 16, red ? '#b51625' : '#fffadd');
  disc(ctx, center, 14, red ? '#ff4b40' : brass);
  disc(ctx, center, 8.8, red ? '#831129' : '#542a10');
  disc(ctx, { x: 0, y: 1.4 }, 7.2, red ? '#dc1629' : '#104054');
  if (active) disc(ctx, center, 4, '#fff7de');
  sparkle(ctx, -9, -10, 3 + pulse * 4);
  ctx.restore();
}

export function tag(ctx, p, cost, active, affordable) {
  const x = p.x + 22, y = p.y;
  const path = new Path2D();
  path.roundRect(x, y - 14, 67, 29, 6);
  ctx.fillStyle = !affordable ? '#8d2635' : active ? '#a6212f' : '#10384a';
  ctx.fill(path);
  stroke(ctx, path, 1.5, active ? '#fff4db' : '#e5b465');
  ctx.fillStyle = '#fff5d8';
  ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(metres(cost), x + 33, y);
}

export function feed(ctx, leader, eyelet, scale, t) {
  const thread = new Path2D();
  thread.moveTo(leader.x - 14 * scale, leader.y - 30 * scale);
  thread.bezierCurveTo(leader.x + 4, leader.y + 12 * scale,
    eyelet.x - 9, eyelet.y - 21 * scale + Math.sin(t * 6) * 3, eyelet.x, eyelet.y);
  silk(ctx, thread, 2.6 * scale);
}

export function needle(ctx, from, tip, angle, length, t, taut) {
  const x = tip.x - length * Math.cos(angle), y = tip.y - length * Math.sin(angle);
  const strand = new Path2D();
  strand.moveTo(from.x, from.y);
  if (taut) strand.bezierCurveTo(from.x + 22, from.y - 14, x + 42, y - 35 + 8 * Math.sin(t * 3), x, y);
  else strand.bezierCurveTo(from.x + 86, from.y + 3, x + 48, y - 34 + 6 * Math.sin(t * 3), x, y);
  silk(ctx, strand, 3.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  drawNeedle(ctx, length, (t * .8) % 1);
  ctx.restore();
}
