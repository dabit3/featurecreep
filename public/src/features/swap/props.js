import { ease, glow, ground, line, mix, sparkle, sprite, unit } from './paint.js';

export function musicStand(ctx, art, { act, finale: t }, x) {
  const hit = act?.fell ? unit((t - 340) / 700) : 0;
  const fall = Math.min(1, hit * 1.36);
  const rebound = Math.sin(unit((hit - .74) / .26) * Math.PI);
  const tilt = -1.39 * fall ** 1.65 + .19 * rebound;
  const y = 7 - 18 * fall;
  glow(ctx, x - 93 * fall, 5, 53 + 108 * fall, 8, '#190607d9');
  sprite(ctx, art.stand, x, y, 216, tilt);
  if (!hit) return;
  for (let i = 0; i < 5; i++) {
    const f = unit((t - 405 - i * 53) / (1060 + i * 97));
    if (!f) continue;
    const distance = [-145, 84, -236, 181, -76][i];
    ctx.save();
    ctx.translate(x + distance * f + Math.sin(f * 9) * 17, -192 + f * 198 - Math.sin(f * Math.PI) * (97 + 17 * i));
    ctx.rotate((i - 2) * (1 - f) * 3.5 + i * .05);
    ctx.scale(1, (1 - f) * Math.cos(f * (12 + i)) + .15);
    ctx.fillStyle = '#fae4b4';
    ctx.fillRect(-20, -28, 40, 56);
    for (let bar = -20; bar < 26; bar += 12) {
      for (let j = 0; j < 5; j++) line(ctx, -16, bar + j * 1.6, 16, bar + j * 1.6, '#76553e', .51);
      for (let j = 0; j < 6; j++) {
        const pitch = bar + 3 + 3 * Math.sin(j * 3.14 + bar);
        ctx.fillStyle = '#472615';
        ctx.fillRect(j * 5 - 15, pitch, 2.3, 2);
      }
    }
    ctx.restore();
  }
}

export function apparatus(ctx, art, { act, exhibit, time, finale: t }, sway) {
  const { prop, duration, lead } = exhibit;
  const x = 49;
  const pace = unit(time / (duration - lead));
  const drop = act ? ease(t / 560) : 0;
  const nudge = time ? Math.sin(pace * Math.PI * 6) * pace : Math.sin(sway);
  let top = -134;
  let glassX = x;
  if (prop === 'balloon') {
    top += nudge * 12 + 38 * pace;
    glassX += Math.cos(sway) * 12;
    const balloonY = top - 96 - 412 * ease((t - 550) / 1300);
    const trayY = balloonY + 96;
    for (const dx of [-1, 1]) {
      line(ctx, glassX + 18 * dx, balloonY - 14, glassX + 24 * dx, trayY, '#ba874d', 1.7);
    }
    sprite(ctx, art.balloon, glassX, balloonY, 102);
    line(ctx, glassX - 28, trayY, glassX + 28, trayY, '#bb7333', 6);
    line(ctx, glassX - 28, trayY - 2, glassX + 28, trayY - 2, '#ffd88c', 2);
    glow(ctx, glassX, 0, 59, 11, '#34180d9c');
  } else if (prop === 'swan') {
    const pos = time ? Math.sin(pace * Math.PI * 3) * 53 : Math.sin(sway) * 15;
    const cx = x - 16 + pos + drop * 59;
    const lean = Math.sin(pace * 31) * .049;
    ground(ctx, art.swan, cx, 0, 194, 89);
    sprite(ctx, art.swan, cx, 0, 194, lean);
    glassX += pos + lean * 126;
    top = -126;
  } else {
    const wobble = Math.sin(t / 35) * drop * (1 - ease(t / 1300)) * .1
      + (prop === 'mouse' ? .027 * Math.sin(pace * 50) * ease((pace - .66) / .25) * (1 - drop) : 0);
    ground(ctx, art.pedestal, x, 0, 142, 54);
    sprite(ctx, art.pedestal, x, 0, 142, wobble);
    if (prop === 'pendulum') {
      const angle = time ? Math.cos(pace * Math.PI * 5) * .34 : .18 + nudge * .16;
      ctx.save();
      ctx.translate(x - 54, -346);
      ctx.rotate(angle + drop * .5);
      line(ctx, 0, 0, 0, 133, '#ad7133', 7);
      line(ctx, -1, 0, -1, 133, '#ffdf91', 1.5);
      sprite(ctx, art.pendulum, 0, 126, 81, 0, .5, 0);
      for (const [r, color] of [[11, '#814112'], [9, '#dcab57'], [6, '#71380d'], [3, '#ffe8ae']]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    } else {
      const cx = x + 87 - 53 * pace + 123 * drop;
      const cy = 9 - Math.abs(nudge * (time ? 7 : 1.4));
      glow(ctx, cx, 7, 45, 9, '#2d0b04da');
      ctx.save();
      ctx.translate(cx, cy);
      if (drop > .5) ctx.scale(-1, 1);
      sprite(ctx, art.mouse, 0, 0, 42, nudge * .069);
      ctx.restore();
    }
  }
  const slip = ease((pace - .83) / .17);
  return {
    glassX: glassX + 14 * slip, top,
    x: glassX + 52, y: -117,
    tilt: nudge * (time ? .081 : .016) + .3 * slip,
  };
}

function splash(ctx, x, impact, t) {
  const spread = ease((t - 1010) / 462);
  if (!spread) return;
  const width = (121 + impact * 40) * spread;
  glow(ctx, x, 12, width * 1.1, 23, '#813512bc');
  const pool = ctx.createLinearGradient(0, -3, 0, 32);
  pool.addColorStop(0, '#dbc5af');
  pool.addColorStop(.45, '#fffbeb');
  pool.addColorStop(1, '#e5c5a1');
  ctx.fillStyle = pool;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(i * 13) * width * .74, 11 + Math.sin(i * 14) * 9,
      width * (.16 + Math.cos(i * 31) * .1), 5 + i % 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 1; i < 72; i++) {
    const f = unit((t - 1010 - i * 3) / (305 + (i % 9) * 60));
    const arc = 4 * f * (1 - f);
    const dx = f * (86 + i * 2) * Math.sin(i * 71 + impact);
    const dy = (32 + i % 12 * 9) * arc;
    const r = (2.5 + i % 5) * (1 - .58 * f);
    ctx.fillStyle = i % 5 ? '#fff9e9' : '#f1d6bc';
    ctx.beginPath();
    ctx.ellipse(x + dx, 14 - dy + Math.sin(i ** 2) * 19, r, r * (arc * 1.37 + .38),
      Math.PI * (f - .5) * Math.sign(dx), 0, Math.PI * 2);
    ctx.fill();
  }
}

function pour(ctx, x, y, rotation, miss) {
  const rimX = x + 59 * Math.sin(rotation);
  const rimY = y - 59 * Math.cos(rotation);
  const width = 15 * Math.sin(Math.PI * miss);
  ctx.save();
  ctx.lineCap = 'round';
  for (const [shift, weight, color] of [[0, 1, '#e4d1ae'], [-2, .65, '#fffcea']]) {
    ctx.beginPath();
    ctx.moveTo(rimX, rimY + shift);
    ctx.quadraticCurveTo(rimX + 21, rimY + 4, rimX + 32, Math.min(13, rimY + 143 * miss));
    ctx.strokeStyle = color;
    ctx.lineWidth = width * weight;
    ctx.stroke();
  }
  ctx.restore();
}

export function milk(ctx, art, { act, finale: t, time }, target, sway, grip) {
  const { glassX, top, x, y, tilt } = target;
  const fall = ease((t - 230) / 660);
  let cx = mix(glassX, x, fall);
  let cy = mix(top, y, fall) - Math.sin(fall * Math.PI) * 11;
  let rotation = tilt + fall * .62;
  if (act?.saved) {
    if (t >= 1640) return;
    rotation *= 1 - ease((t - 700) / 230);
    if (t >= 1130) {
      cx = grip.x;
      cy = grip.y;
    }
  } else if (act) {
    const miss = unit((t - 694) / 399);
    const bounce = Math.sin(unit((t - 1093) / 396) * Math.PI);
    cx += 22 * miss + 31 * ease((t - 1093) / 500);
    cy = mix(cy, -5, miss ** 2) - 29 * bounce;
    rotation = mix(rotation, 1.57, miss) + .52 * bounce;
    splash(ctx, x + 26, time / 4000, t);
    if (miss > 0 && miss < 1) pour(ctx, cx, cy, rotation, miss);
    if (miss > 0) {
      glow(ctx, cx, 17, 49, 9, '#401606c4');
      sprite(ctx, art.empty, cx, cy, 64, rotation);
      ctx.save();
      ctx.globalAlpha = 1 - ease(miss * 1.5);
      sprite(ctx, art.glass, cx, cy, 64, rotation);
      ctx.restore();
      return;
    }
  }
  glow(ctx, cx, cy - 30, 64, 69, '#ffe39342');
  sprite(ctx, art.glass, cx, cy, 64 - 26 * ease((t - 1330) / 310), rotation);
  const flare = act?.saved ? Math.sin(unit((t - 820) / 510) * Math.PI) : Math.max(0, Math.sin(sway * 1.5)) ** 6;
  if (flare > .01) sparkle(ctx, cx + 14 + Math.sin(rotation) * 62, cy - 58, flare * 12);
}
