import { SPLASH, clamp, duration, mix, smooth } from './journey.js';
import { actor, droplet, gleam, glow, oval, plate } from './paint.js';

const TAU = 2 * Math.PI;

function ring(ctx, x, y, radius, strength, ratio = .34) {
  if (strength <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ratio);
  ctx.globalAlpha = strength;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * (1 - .09 * i), 0, TAU);
    ctx.lineWidth = 1 + radius * .005;
    ctx.strokeStyle = '#bfeaff';
    ctx.stroke();
    ctx.translate(0, 2);
    ctx.strokeStyle = '#304879';
    ctx.stroke();
    ctx.globalAlpha *= .64;
  }
  ctx.restore();
}

// Sample the reflected disc in thin bands. Short capillary waves run over
// slower swells; the impulse at entry bends both sides of the reflection.
function moonlight(ctx, moon, r, time, impact) {
  ctx.save();
  ctx.scale(1, .76);
  const count = Math.min(136, Math.ceil(r * 1.08));
  const dy = r * 2 / count;
  const dh = moon.height / count;
  for (let i = 0; i < count; i++) {
    const v = i / count;
    const swell = Math.sin(27 * v + time * 1.6);
    const ripple = Math.sin(154 * v - time * 3.1) * Math.cos(98 * v - time);
    const wave = Math.sin(445 * v + time * 2.7);
    const front = Math.abs(v - .5) - impact * 1.5;
    const bend = impact > 0 ? Math.sin(front * 40) * Math.exp(-Math.abs(front) * 9) : 0;
    const offset = r * (.009 * swell + (.017 * ripple + .008 * wave) * (.5 + v));
    const sy = moon.height * (.004 * swell + .01 * ripple + .04 * bend);
    ctx.drawImage(moon, 0, i * dh + sy, moon.width, dh + .6,
      offset - r, i * dy - r, 2 * r, dy + .64);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const v = Math.sin(i * 56.67);
    const f = .5 + .5 * Math.sin(i * 176 + time * 2);
    const x = (.96 + .14 * Math.cos(36 * i + time)) * r * Math.sqrt(1 - v * v);
    ctx.globalAlpha = .8 * f * f;
    oval(ctx, i % 2 ? x : -x, v * r, r * (.04 + f * .09), .75, '#badfff');
  }
  ctx.restore();
}

function afloat(ctx, art, r, time) {
  const x = .99 * r;
  const y = .57 * r + 2 * Math.cos(time * 1.3);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 1.4) * .085 - .08);
  const size = Math.max(24, r * .202);
  ring(ctx, 0, 0, size * .65, .43);
  ctx.save();
  ctx.scale(1, -.56);
  ctx.globalAlpha = .44;
  ctx.drawImage(art.crane, -size * .5, -size * .74, size, size * .85);
  ctx.restore();
  ctx.drawImage(art.crane, -size * .5, -size * .74, size, size * .85);
  ctx.restore();
}

function sparkle(ctx, w, h, time, portrait) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const warm = i % 3 === 0;
    const x = w * (.5 + .46 * Math.sin(i * 183.3) + .017 * Math.sin(.5 * time + i));
    const y = h * (.48 + .39 * Math.cos(i * 99.1) + .012 * Math.cos(time + i));
    const flicker = .5 + .5 * Math.sin(time * (1.1 + i % 4 * .3) + i * 40);
    ctx.globalAlpha = .85 * flicker;
    if (warm) glow(ctx, x, y, 9, '#ff962566');
    oval(ctx, x, y, warm ? 1.6 : 1, warm ? 1.6 : 1, warm ? '#ffdc91' : '#d5f4ff');
    if (i % 7 === 2) gleam(ctx, x, y, 5 * flicker, '#d5f6ff');
  }
  const x = portrait ? .21 : .28;
  const y = portrait ? .49 : .34;
  ctx.globalAlpha = .38 + .14 * Math.sin(time);
  glow(ctx, w * x, h * y, .095 * w, '#ff983f70');
  ctx.restore();
}

function poolLayout(w, h) {
  const portrait = w <= .88 * h;
  return {
    portrait,
    x: w * (portrait ? .65 : .72),
    y: h * (portrait ? .716 : .708),
    radius: portrait ? Math.min(w * .286, h * .178) : Math.min(w * .204, h * .267),
    ledgeX: w * (portrait ? .25 : .437),
    ledgeY: h * (portrait ? .656 : .784),
    height: portrait ? Math.min(w * .31, h * .175) : Math.min(h * .278, w * .19),
  };
}

export function shore(art, w, h, dpr) {
  const { portrait, x, y, radius } = poolLayout(w, h);
  const ctx = plate(Math.round(w * dpr), Math.round(h * dpr));
  ctx.scale(dpr, dpr);
  ctx.drawImage(portrait ? art.cove : art.pool, 0, 0, w, h);
  ctx.translate(x, y);
  ctx.scale(1, .76);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, radius * 1.85, '#3285df99');
  glow(ctx, 0, 0, radius * 1.18, '#d9ffff8a');
  return ctx.canvas;
}

export function paintPool(ctx, art, w, h, time, game, earth, reduced) {
  const { portrait, x, y, radius: r, ledgeX, ledgeY, height } = poolLayout(w, h);
  const jump = game.phase === 'jump';
  const age = !jump ? 0 : reduced ? .53 : game.age;
  const impact = age - SPLASH;
  const dive = smooth(impact / (duration.jump - SPLASH));
  const open = smooth((impact - .16) / (duration.jump - SPLASH - .16));
  const radius = Math.hypot(w, h / .76) * .55 * open;
  const carried = game.ending === 'tear';
  const cx = mix(x, w / 2, dive);
  const cy = mix(y, h / 2, dive);
  ctx.save();
  ctx.translate(cx, cy);
  const zoom = 1 + dive * dive * 1.42;
  ctx.scale(zoom, zoom);
  ctx.translate(-x, -y);
  ctx.drawImage(art.shore, 0, 0, w, h);

  sparkle(ctx, w, h, time, portrait);
  ctx.save();
  ctx.translate(x, y);
  if (carried) {
    ctx.save();
    ctx.translate(0, r * (.04 + .017 * Math.cos(time * 2)));
    glow(ctx, 0, 0, r * 1.6, '#7bcfffaf');
    earth(ctx, 0, 0, r * .713, time);
    droplet(ctx, art, r * .87, time);
    ctx.restore();
  } else if (radius < r * 1.3 * zoom) {
    moonlight(ctx, art.silver, r, time, impact);
  }
  for (let i = 0; i < 6; i++) {
    const t = (time * .54 + i * .37) % 1;
    const dx = Math.sin(i * 37) * r * 1.16;
    const dy = Math.cos(i * 18) * r * .71;
    ring(ctx, dx, dy, r * .38 * t, Math.sin(t * Math.PI) * .49);
  }
  ring(ctx, 0, 0, r * (1.19 + .023 * Math.sin(time)), .25);
  afloat(ctx, art, r, time);
  ctx.restore();

  const leap = clamp((age - .11) / (SPLASH - .11));
  const rise = 4 * leap * (1 - leap);
  const px = mix(ledgeX, x, leap);
  const py = mix(ledgeY, y, leap) - rise * height * .74;
  const crouch = Math.sin(Math.PI * clamp(age / .16));
  const size = height * (1 - crouch * .12 + rise * .11) * (leap ? .96 : 1);
  const sprite = leap ? art.leap : art.stand;
  const angle = leap ? .18 * Math.sin(leap * 4) : .006 * Math.sin(time * 1.1);
  if (impact < .19) {
    ctx.save();
    const surface = mix(ledgeY, y, leap);
    ctx.translate(px, surface);
    ctx.scale(1, .34);
    ctx.globalAlpha = (1 - rise) * .83;
    glow(ctx, 0, 0, height * .38, '#02091b');
    ctx.restore();

    if (leap) {
      ctx.save();
      ctx.translate(px, surface);
      ctx.scale(1, -.55);
      ctx.globalAlpha = .35 * (1 - clamp(impact * 7));
      actor(ctx, sprite, 0, -height * rise * .74, size, angle);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, Math.max(surface + 1, py + 1));
    ctx.clip();
    actor(ctx, sprite, px, py + height * Math.max(0, impact) * 6, size, angle);
    ctx.restore();
  }
  if (impact > 0 && impact < .5) {
    const a = clamp(impact / .5);
    ring(ctx, x, y, r * (a * 1.35 + .08), 1 - a);
    ctx.save();
    const spread = r * (.32 + 1.4 * Math.sqrt(a));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.sin(Math.PI * Math.sqrt(a));
    ctx.drawImage(art.splash, x - spread, y - spread * .62, 2 * spread, 1.12 * spread);
    ctx.restore();
  }
  ctx.restore();

  // Open the splashed water onto the actual next scene, not a white cut.
  if (open) {
    const portal = new Path2D();
    portal.ellipse(cx, cy, radius, radius * .76, 0, 0, TAU);
    ring(ctx, cx, cy, radius * 1.03, 1 - open, .76);
    ctx.strokeStyle = '#edffff';
    ctx.lineWidth = 3;
    ctx.stroke(portal);
    return portal;
  }
}
