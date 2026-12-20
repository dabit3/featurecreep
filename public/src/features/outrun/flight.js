import { clamp, moons } from './rescue.js';
import { amber, blue, ivory, TAU, ease, lerp, sprite, circle, cover, flash, glow, label, shade, streaks } from './optics.js';

export function projection({ x, y, w, h }) {
  const rx = Math.min(w * .4, h * .72);
  const ry = Math.min(h * .39, w * .56);
  return { cx: x + w / 2, cy: y + h / 2, rx, ry, size: Math.min(rx, ry) };
}

export function aimIn(field, x, y) {
  const { cx, cy, rx, ry } = projection(field);
  return { x: clamp((x - cx) / rx, -1, 1), y: clamp((y - cy) / ry, -1, 1) };
}

// Bake the wide glows once. A full-screen radial gradient for a moon very
// close to the camera can be several times larger than the display.
export function flightLayers(canvas, art, target) {
  const { width, height } = canvas;
  const tint = moons[target].tint;
  const sky = document.createElement('canvas');
  sky.width = width;
  sky.height = height;
  const ctx = sky.getContext('2d', { alpha: false });
  ctx.fillStyle = '#03070d';
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = .56;
  cover(ctx, art.stars, width, height);
  ctx.globalAlpha = 1;
  sprite(ctx, art.giant, width * .8, height * .025, Math.max(height * 1.04, width * .63));
  flash(ctx, width * .15, height * .33, width * .46, '#ffa862', .9);
  shade(ctx, width, height, [[0, '#01070ea8'], [.35, '#02091012'], [.66, tint + '13'], [1, '#01060dd4']]);

  const moon = document.createElement('canvas');
  moon.width = moon.height = 640;
  const disc = moon.getContext('2d');
  glow(disc, 320, 320, 320, tint, .47);
  sprite(disc, art.moons, 320, 320, 460, 0, target);

  const ground = document.createElement('canvas');
  ground.width = art.ridge.width;
  ground.height = art.ridge.height;
  const surface = ground.getContext('2d');
  surface.drawImage(art.ridge, 0, 0);
  surface.globalCompositeOperation = 'source-atop';
  shade(surface, ground.width, ground.height, [[.33, tint + '18'], [.54, tint + '47'], [1, '#03070dd9']]);
  return { sky, moon, ground, target };
}

function descent(ctx, layers, w, h, f, moving) {
  const variation = moving ? f.x * .04 : 0;
  const horizon = ease((f.descent - .51) * 2.2);
  const ground = ease((f.descent - .78) / .22);
  ctx.drawImage(layers.sky, 0, 0, w, h);
  if (ground < 1) {
    const x = (.38 - variation) * w;
    const y = h * (.48 + (moving ? ground * 1.4 : 0));
    const diameter = Math.min(w, h) * (.6 + (moving ? horizon * 2.3 : 0)) * (640 / 460);
    ctx.globalAlpha = 1 - ground;
    sprite(ctx, layers.moon, x, y, diameter);
    ctx.globalAlpha = 1;
  }
  if (moving && ground < 1) {
    streaks(ctx, w * (.5 - variation), h * (.44 - f.y * .03), Math.hypot(w, h) * .6,
      f.age * .32, 45 * (1 - ground), '#fff9ec9c');
  }
  if (!horizon) return;
  const scale = Math.max(1.14 * w, h * 1.84) * (moving ? 1 + ground * .1 : 1.1);
  ctx.save();
  if (!moving) ctx.globalAlpha = ground;
  ctx.translate(w * (.5 - variation * .7), h * (moving ? 1.25 - horizon * .84 : .41));
  ctx.rotate(moving ? -.016 * f.vx : 0);
  ctx.drawImage(layers.ground, -scale / 2, -scale * .22, scale, scale * .56);
  ctx.restore();
}

function skiff(ctx, art, x, y, width, bank, power, time) {
  const aperture = width * .044;
  const thrusters = [-.222, .223];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(1 - Math.abs(bank) * .24, 1);
  sprite(ctx, art.skiff, 0, -width * .025, width);
  for (const side of thrusters) {
    const ex = side * width;
    const ey = width * .082;
    ctx.save();
    ctx.translate(ex, ey);
    const burn = 1 + power * .7 + Math.sin(time * 33 + side) * .08;
    ctx.globalCompositeOperation = 'lighter';
    const plume = ctx.createLinearGradient(0, 0, 0, width * .68 * burn);
    plume.addColorStop(0, '#d4fbffe8');
    plume.addColorStop(.19, '#48baff97');
    plume.addColorStop(1, '#0471ff00');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(-aperture, 0);
    ctx.lineTo(-aperture * .38, width * .64 * burn);
    ctx.lineTo(aperture * .38, width * .64 * burn);
    ctx.lineTo(aperture, 0);
    ctx.fill();
    ctx.scale(1, 3.6 * burn);
    glow(ctx, 0, aperture, aperture * 2.1, '#068bfc', .75);
    ctx.restore();
    glow(ctx, ex, ey, aperture * 2.6, '#237cca', .65);
  }
  ctx.restore();
}

function pickup(ctx, art, x, y, shipX, shipY, width, f, time) {
  const tow = ease(f.tow / 1.17);
  const size = width * .61;
  const podX = x - width * .55;
  ctx.save();
  ctx.translate(podX, y + size * .46);
  ctx.scale(1, .2);
  ctx.fillStyle = '#03050699';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * .69, size * .54, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  sprite(ctx, art.pod, podX, y + size * .09, size * .93, -.27);
  flash(ctx, podX - size * .1, y - size * .23, size * .84, '#ff561b', .76 + .23 * Math.sin(time * 6));
  if (f.lock && tow < 1) {
    ctx.save();
    ctx.globalAlpha = f.lock;
    ctx.fillStyle = '#76e9ff54';
    ctx.beginPath();
    ctx.moveTo(shipX, shipY);
    ctx.lineTo(x - size * .37, y + size * .36);
    ctx.lineTo(x + size * .37, y + size * .36);
    ctx.fill();
    ctx.strokeStyle = '#cafbff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(shipX, shipY);
    ctx.stroke();
    glow(ctx, x, y, size, blue, f.lock * .55);
    ctx.restore();
  }
  if (tow < 1) {
    sprite(ctx, art.drifter, lerp(x, shipX, tow), lerp(y, shipY, tow),
      size * .81 * (1 - tow * .66), -.53);
  }
}

function approachRing(ctx, x, y, rx, ry, f, moving) {
  const color = f.aligned ? blue : amber;
  const r = f.tolerance * Math.min(rx, ry);
  if (!f.final) {
    const radius = r * (moving ? .28 / (1.28 - f.progress) : 1);
    glow(ctx, x, y, radius * 1.6, color, .28);
    circle(ctx, x, y, radius, color, 2);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      circle(ctx, x, y, radius, ivory, 4, .075, a - .037);
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx / Math.min(rx, ry), ry / Math.min(rx, ry));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = color + '16';
  ctx.fill();
  circle(ctx, 0, 0, r, '#02080fc2', 5);
  circle(ctx, 0, 0, r, color + '80', 2);
  circle(ctx, 0, 0, r, color, 3.5, TAU * (f.final ? f.lock : 1 - f.progress));
  ctx.restore();
  for (let i = 0; i < 4; i++) {
    const a = TAU * i / 4;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(x + dx * (rx * f.tolerance - 6), y + dy * (ry * f.tolerance - 6));
    ctx.lineTo(x + dx * (rx * f.tolerance + 5), y + dy * (ry * f.tolerance + 5));
    ctx.lineWidth = 2;
    ctx.strokeStyle = ivory;
    ctx.stroke();
  }
}

export function renderFlight(ctx, art, layers, w, h, field, f, moving) {
  const { cx, cy, rx, ry, size } = projection(field);
  const time = moving ? f.age : 0;
  const shipX = cx + f.x * rx;
  const width = clamp(size * .78, 72, 218);
  const lift = ease(f.lock * 1.18);
  const shipY = cy + f.y * ry - width * lift * .71;
  const { x, y } = f.beacon;
  const targetX = cx + x * rx;
  const targetY = cy + y * ry;
  descent(ctx, layers, w, h, f, moving);

  if (f.final) pickup(ctx, art, targetX, targetY, shipX, shipY, width, f, time);
  if (!f.towing) {
    if (!f.aligned) {
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.lineDashOffset = -time * 18;
      ctx.strokeStyle = '#fff5e4bd';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(shipX, shipY);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
      ctx.restore();
    }
    approachRing(ctx, targetX, targetY, rx, ry, f, moving);
  }
  const bank = moving ? .18 * f.vx : 0;
  const pull = moving ? ease((f.tow - 1.1) / .8) : 0;
  skiff(ctx, art, shipX, shipY - pull * h * .52, width * (1 - pull * .86),
    bank, Math.hypot(f.vx, f.vy) * .32 + pull, time);
  if (f.flash > 0 && moving) {
    circle(ctx, shipX, shipY, width * (.62 + (1 - f.flash) ** 2 * 3),
      'rgba(182,242,255,' + f.flash ** 2 + ')', 2);
  }
  const color = f.aligned ? blue : ivory;
  const message = f.towing ? 'PILOT SECURED' : f.final ? 'LIFT ' + Math.floor(f.lock * 100) + '%'
    : (f.aligned ? 'ON COURSE' : 'BEACON ' + (f.caught + 1)) + '  ' + (f.duration - f.leg).toFixed(1) + 's';
  const above = targetY - ry * f.tolerance - 19;
  const tagY = above < field.y + 12 || f.final ? targetY + ry * f.tolerance + 19 : above;
  label(ctx, message, clamp(targetX, 79, w - 79), tagY, color, w < 520 ? 11 : 13);
}
