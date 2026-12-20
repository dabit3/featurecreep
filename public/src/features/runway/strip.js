import { room, stoppingDistance } from './flight.js';
import { clamp, fract, glow } from './light.js';

const LIME = '#e1ff38', FROZEN = '#7fffee', FIRE = '#ff7749';

function construction(ctx, time, m, last) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, -m * 3, last, 9 * m);
  ctx.clip();
  // The unbuilt part of the bar is a translucent, hollow channel.
  const rail = Math.max(4, m);
  ctx.fillStyle = '#0b151bc9';
  ctx.fillRect(0, 2 * m - 1, last, rail + 2);
  ctx.strokeStyle = '#f1ffb8a6';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 2 * m, last - .5, rail);
  ctx.strokeStyle = '#dfff5a90';
  ctx.setLineDash([m * .65, m * .48]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(last, 0);
  ctx.stroke();
  for (let i = 1; i <= 53; i++) {
    const phase = fract(i * .38197 - time * (1 + i % 6 * .4));
    const x = m * 12 * phase;
    const y = (fract(i * .657) * 7 - 2) * m;
    const size = (.08 + i % 8 * .044) * m;
    ctx.globalAlpha = (1 - phase) ** 1.65;
    ctx.fillStyle = i % 3 ? '#f6ffb3' : '#dfff27';
    ctx.fillRect(x, y, size * 2.7, size);
  }
  ctx.restore();
}

// The artwork spans 48 m at 32 px/m. The tyre line sits at y=50,
// the illuminated channel at y=112. The clip is the collision boundary.
export function drawStrip(ctx, images, s, view) {
  const { w, h, ground, nose, m, reduced } = view;
  const end = nose + room(s) * m;
  const locked = s.locked || s.contact;
  const color = s.result && s.result !== 'landed' ? FIRE : s.locked ? FROZEN : s.contact ? '#fff6db' : LIME;
  const tile = 48 * m;
  const scale = m / 32;
  const top = Math.round(ground - 50 * scale);
  const time = reduced ? 0 : s.time;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, Math.max(0, end), h);
  ctx.clip();
  const offset = (nose - s.x * m) % tile;
  for (let x = offset - tile; x < Math.min(w, end); x += tile) {
    const left = Math.round(x), width = Math.round(x + tile) - left;
    const pier = left + 544 * scale;
    ctx.drawImage(images.pier, pier, top + 211 * scale, 448 * scale, 1120 * scale);
    // Continue the shaft down the canyon on tall screens.
    for (let y = top + 1331 * scale; y < h; y += 320 * scale) {
      ctx.drawImage(images.pier, 0, 800, 448, 320, pier, y - .5, 448 * scale, 320 * scale + .5);
    }
    ctx.drawImage(images.deck, left, top, width, 256 * scale);
    // Approach lights reflect across the brushed alloy rim.
    for (let i = 0; i < 4; i++) {
      const light = x + (i + .5) * tile / 4;
      ctx.fillStyle = '#fff8e8';
      ctx.fillRect(light - .24 * m, ground - 1.18 * m, .48 * m, .18 * m);
      glow(ctx, light, ground - 1.1 * m, 1.7 * m, 1.1 * m, '#ffd8a7bd');
    }
  }
  if (s.strip.id === 'noctis') {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#1c376144';
    ctx.fillRect(0, top, w, 8 * m);
    ctx.globalCompositeOperation = 'source-over';
  }
  const track = top + 112 * scale;
  const rail = Math.max(4, m);
  ctx.fillStyle = color;
  ctx.fillRect(0, track, w, rail);
  ctx.fillStyle = '#ffffffa0';
  ctx.fillRect(0, track, w, 1);
  ctx.fillStyle = color + '22';
  ctx.fillRect(0, track - 3, w, rail + 6);
  ctx.fillStyle = '#10202452';
  const interval = s.strip.length * m / 100;
  for (let x = end - fract(s.load) * interval; x > 0; x -= interval) {
    ctx.fillRect(x, track, 2, rail);
  }
  ctx.restore();
  if (end > w + m * 4) return;
  ctx.save();
  ctx.translate(end, ground);
  if (!locked && !s.result) construction(ctx, time, m, (100 - s.load) * s.strip.length * m / 100);
  ctx.fillStyle = color;
  ctx.fillRect(-.35 * m, -1.45 * m, .35 * m, 7.6 * m);
  if (!locked) {
    glow(ctx, 0, 1.5 * m, 4.5 * m, 6 * m, color + '88');
    ctx.fillStyle = '#fffebf';
    ctx.fillRect(-.13 * m, -1.5 * m, .2 * m, 7.65 * m);
  } else {
    glow(ctx, 0, 0, 2.8 * m, 2.8 * m, color + 'aa');
  }
  ctx.restore();
}

export function stripGauge(ctx, s, view) {
  const { nose, ground, w, h, m } = view;
  const distance = room(s);
  const end = nose + distance * m;
  const locked = s.locked || s.contact;
  const size = Math.max(11, Math.min(h / 55, w / 31, 20));
  const metres = distance < 10 ? distance.toFixed(1) : Math.floor(distance);
  const label = distance < 0 ? 'NO STRIP' : metres + ' m' + (end > w ? ' ›' : '');
  const enough = distance >= stoppingDistance(s);
  const color = !enough ? '#ffac82' : locked ? FROZEN : LIME;
  const width = size * 6.6;
  const x = Math.max(width / 2 + 5, Math.min(w - width / 2 - 5, end));
  const y = ground + 6.5 * m + size * .5;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0b1017e8';
  ctx.fillRect(-width / 2, 0, width, size * 1.8);
  ctx.fillStyle = color;
  ctx.fillRect(-width / 2, 0, width, 2);
  ctx.textAlign = 'center';
  ctx.font = '500 ' + size + 'px "Geist Mono", monospace';
  ctx.fillText(label, 0, size * 1.29);
  ctx.restore();
  // Where the nose wheel would come to rest at full braking force.
  if (s.height > 14 || s.speed < 2 || s.result) return;
  const marker = nose + stoppingDistance(s) * m;
  if (marker < w - 2 && marker < end) {
    ctx.save();
    ctx.globalAlpha = clamp((14 - s.height) / 5);
    ctx.translate(marker, ground + 2.47 * m);
    ctx.fillStyle = '#10151c';
    ctx.fillRect(-1, -m, 2, m * 2.2);
    ctx.beginPath();
    ctx.moveTo(-.58 * m, -1.55 * m);
    ctx.lineTo(.58 * m, -1.55 * m);
    ctx.lineTo(0, -.62 * m);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }
}
