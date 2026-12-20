import { clamp, ease, fract, glow } from './light.js';
import { room } from './flight.js';

// Coordinates in the aligned 1040 × 456 gear series.
const PLANE = 1040;
const NOSE = 854.1, MAIN = 389.6, GROUND = 429.6;
const ENGINE = [21, 278];
// The side render looks down by seven degrees. Level the two near tyres.
const LEVEL = .0225357;

function jet(ctx, plume, x, y, radius, power, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  const length = (3 + power * 12) * (1 + .055 * Math.sin(time * 39));
  const spread = 1.7 + power * .75 + .08 * Math.cos(time * 31);
  ctx.drawImage(plume, -length, -spread, length + .2, 2 * spread);
  glow(ctx, -.45, 0, length * .9, 2.1, '#ff6b207c');
  glow(ctx, -.3, 0, 2.1, 1.25, '#fffac7');
  ctx.restore();
}

function beacon(ctx, x, y, time, color) {
  const light = Math.pow(Math.max(0, Math.cos(5 * time)), 20);
  ctx.fillStyle = color;
  ctx.fillRect(x - 4, y - 3, 8, 6);
  if (light > .04) {
    ctx.save();
    ctx.globalAlpha *= light;
    glow(ctx, x, y, 47, 40, color);
    glow(ctx, x, y, 100, 10, '#fffde3b0');
    ctx.restore();
  }
}

export function flyby(ctx, images, x, y, width, time) {
  const hero = images['skiff-hero'];
  const scale = width / hero.width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.024 + .013 * Math.sin(time * .9));
  ctx.scale(scale, scale);
  ctx.translate(-hero.width / 2, -hero.height / 2);
  ctx.save();
  ctx.translate(147, 566);
  ctx.rotate(.24);
  jet(ctx, images.plume, 0, 0, 73, .95, time);
  jet(ctx, images.plume, 108, -76, 65, .7, time);
  ctx.restore();
  ctx.drawImage(hero, 0, 0);
  glow(ctx, 147, 566, 257, 252, '#ff763963');
  beacon(ctx, 1166, 597, time, '#ff4a1a');
  ctx.restore();
}

function shadow(ctx, s, { ground, nose, m, w }, scale, sprite) {
  const proximity = clamp(1 - s.height / 22);
  if (!proximity) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, ground - 1.3 * m, Math.min(w, Math.max(0, nose + room(s) * m)), m * 2.72);
  ctx.clip();
  ctx.globalAlpha = proximity * proximity;
  glow(ctx, nose - (6 + s.height * .77) * m, ground, 15 * m, 2.3 * m, '#0d0609ef');
  for (const x of [nose, nose - (NOSE - MAIN) * scale]) {
    glow(ctx, x, ground, 2.1 * m, .44 * m, '#080408');
  }
  ctx.translate(nose, ground);
  ctx.scale(scale, -scale);
  ctx.globalAlpha *= .17;
  ctx.rotate(LEVEL);
  ctx.drawImage(sprite, -NOSE, -GROUND - s.height * m / scale);
  ctx.restore();
}

function smoke(ctx, rubber, s, x, y, m) {
  const hard = s.contact.sink / 13;
  ctx.save();
  for (let i = 0; i < 25; i++) {
    const age = s.roll - i * (.01 + hard * .016);
    if (age < 0 || age > 1.2) continue;
    const size = m * (.6 + 4.1 * age) * (.8 + fract(i * .644));
    const trail = x - age * m * (17 + fract(i * .39) * 16);
    const rise = y - m * (.25 + age * (1 + fract(i * .716) * 5));
    ctx.globalAlpha = (.18 + hard * .41) * (1 - age / 1.2);
    ctx.drawImage(rubber, trail - size * 1.5, rise - size, size * 3, size * 2);
  }
  ctx.restore();
}

export function drawSkiff(ctx, images, s, view, outro) {
  const { nose, ground, m, v, entry, reduced } = view;
  const clock = reduced ? 0 : s.time - s.entry;
  const overshot = s.result === 'overrun' || s.result === 'short';
  const slip = overshot && !reduced ? outro : 0;
  const gear = Math.round(6 * clamp((26 - s.height) / 12));
  const sprite = images['skiff-' + gear];
  const scale = m * 20.84 / PLANE;
  const descent = s.height * v;
  const bounce = s.contact && !reduced ? Math.sin(Math.PI * clamp(s.roll * 4)) * s.contact.sink * .047 : 0;
  const shrink = reduced ? 0 : s.result === 'cooked' ? ease(clamp(outro * 1.5)) : 0;
  const wheelY = ground - descent - bounce * m + slip ** 2 * 31 * m;
  const wheelX = nose + slip * s.speed * .7 * m;
  const pitch = -s.pitch * Math.PI / 180 * clamp(s.height / 2) + slip ** 2;
  if (slip < .3) shadow(ctx, s, view, scale, sprite);
  ctx.save();
  ctx.translate(wheelX - entry * m * 12, wheelY - entry * m * 3);
  ctx.scale(scale, scale);
  ctx.rotate(LEVEL);
  ctx.translate(520 - NOSE, 278 - GROUND);
  ctx.rotate(pitch);
  const zoom = (1 - .85 * entry) * (1 - shrink);
  ctx.scale(zoom, zoom);
  ctx.translate(-520, -278);
  if (!s.contact && !s.locked) jet(ctx, images.plume, ...ENGINE, 45, s.entry || s.lifting ? 1 : .16, clock);
  ctx.drawImage(sprite, 0, 0, PLANE, 456);
  if (!s.contact && !s.locked) glow(ctx, ...ENGINE, 150, 91, s.lifting ? '#ff7c329c' : '#ff7c3255');
  if (s.locked && s.contact && s.speed > 0) {
    glow(ctx, MAIN, 417, 78, 54, '#ff6514bd');
    glow(ctx, NOSE, 413, 43, 40, '#ff671978');
  }
  beacon(ctx, 565, 201, clock, '#ff5039');
  beacon(ctx, 244, 327, clock + .12, '#ff4e28');
  ctx.restore();
  if (s.contact && !reduced && !slip && s.roll < 2) {
    smoke(ctx, images.rubber, s, nose - (NOSE - MAIN) * scale, ground, m);
  }
}
