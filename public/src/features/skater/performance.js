import { clamp } from './pressing.js';
import { backdrop, ellipse, geometry, glow, mix, surface } from './turntable.js';
import { grooves, sparkle } from './grooves.js';

function frost(ctx, g, blade, clock, intensity) {
  const { unit: u, rx, ry, cx, cy } = g;
  const dx = (blade.x - cx) / rx, dy = (blade.y - cy) / ry;
  const radius = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
  const trail = f => ({
    x: cx + rx * radius * Math.cos(angle + .82 * f),
    y: cy + ry * radius * Math.sin(angle + .82 * f),
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, blade.x, blade.y, 74 * u, 17 * u, '#88caff9c');
  ctx.lineCap = 'round';
  for (let i = 0; i < 25; i++) {
    const p = trail(i / 25), q = trail((i + 1) / 25);
    ctx.globalAlpha = (1 - i / 25) ** 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.lineWidth = 3.2 * u;
    ctx.strokeStyle = '#b6e3ff';
    ctx.stroke();
  }
  for (let i = 1; i <= 122; i++) {
    const f = (i * .618 + clock * (.6 + i % 9 * .09)) % 1;
    const at = trail(f * (i % 2 ? 1 : .47));
    const spray = i % 3 ? 12 : 64;
    const y = at.y - Math.sin(f * Math.PI) * u * (spray * (i * .159 % 1) * intensity - 4);
    ctx.globalAlpha = clamp((1 - f) * 1.35);
    if (i % 8 === 0) sparkle(ctx, at.x, y, u * (2 + 5 * Math.sin(f * Math.PI)), '#b3e4ff');
    else {
      ctx.fillStyle = '#b2d8ff';
      ctx.fillRect(at.x, y, u * (1 + i % 3), u * 1.3);
    }
  }
  ctx.restore();
}

function dancer(ctx, g, take, art, clock, reduced) {
  const { cx, cy, rx, ry, unit: u, home, portrait, h, w } = g;
  const t = take.time;
  const last = take.cuts.at(-1);
  const blade = home ? { x: cx - .06 * rx, y: cy + .78 * ry } :
    g.track(take.phase === 'cue' ? take.record.duration : t);
  const park = g.cue * g.cue * (3 - 2 * g.cue);
  const x = mix(blade.x, cx - rx * (portrait ? .315 : .48), park);
  const y = mix(blade.y, cy + ry * .18, park);
  const height = home ? Math.min(h * (portrait ? .295 : .58), w * (portrait ? .57 : .393))
    : Math.min(h * (portrait ? .325 : .373), w * .49) * (1 - .39 * park);
  const f = take.phase === 'skate' && !home && last ? (t - last.start) / take.record.leap : -1;
  const airborne = f > .12 && f < .91;
  const dip = f >= 0 && f < 1.16 && !airborne;
  const lift = airborne ? Math.sin(Math.PI * (f - .12) / .79) : 0;
  const spring = Math.sin(park * Math.PI);
  const jump = height * (lift * (reduced ? .17 : portrait ? .61 : .4) + spring * .28);
  const sprite = airborne ? art.leap : dip ? art.dip : art.glide;
  const sh = height * (airborne ? .815 : dip ? .833 : 1);
  const sw = sh * sprite.width / sprite.height;
  const px = (airborne ? .6076 : dip ? .6784 : .6565) * sw;
  const py = airborne ? .4355 * sh + height * (.53 + .085 * lift) : sh * .994;
  const tilt = reduced ? 0 : airborne ? .19 * (f - .48) : .042 * Math.sin(clock * 2.45);
  const yScale = dip ? 1 - .055 * Math.sin(f * Math.PI * 6) : 1 + .011 * Math.sin(clock * 3.1);
  const paint = () => {
    ctx.rotate(tilt);
    ctx.scale(1, yScale);
    ctx.drawImage(sprite, -px, -py, sw, sh);
  };
  ctx.save();
  ctx.globalAlpha = 1 - .76 * lift;
  glow(ctx, x + 19 * u, y - lift * 32 * u, height * .38, height * .078, '#060311ec');
  ctx.restore();
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.clip();
  ctx.translate(x, y + .47 * jump);
  ctx.transform(1, 0, .07, -.47, 0, 0);
  ctx.globalAlpha = .38 - lift * .2;
  paint();
  ctx.restore();
  if (park === 0 && !airborne) frost(ctx, g, { x, y }, clock, dip ? 2.2 : 1);
  if (airborne && !reduced) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 52; i++) {
      const age = (i * .618 + clock * 1.5) % 1;
      const z = Math.sin(Math.PI * age);
      const sx = x - height * (.45 * age + z * .35 * Math.sin(i * 8));
      const sy = y - z * height * (.11 + (i % 11) * .021) * lift;
      ctx.globalAlpha = (1 - age) * .88;
      sparkle(ctx, sx, sy, u * (i % 6 ? 1.6 : 4.9), '#bbecff');
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y - jump);
  paint();
  ctx.restore();
  if (!airborne && park === 0) {
    sparkle(ctx, x + sw * .064, y - 2, (6 + Math.sin(clock * 11) * 3) * u);
  }
}

function arm(ctx, g, take, art) {
  const { cx, cy, rx, ry, home, w, portrait, unit: u } = g;
  const pivot = { x: Math.min(w - u * 72, cx + rx * .83), y: cy - ry * .91 };
  const contact = g.track(take.time);
  const travel = clamp((g.cue - .14) / .72);
  const progress = travel * travel * (3 - 2 * travel);
  const restX = home ? cx + Math.min(w * .185, rx * .58) : cx + rx * (portrait ? .45 : .62);
  const restY = cy + ry * (home ? .41 : .6);
  const lift = g.listening && contact.cut ? Math.sin(contact.f * Math.PI) : 0;
  const drop = u * (22 * (1 - progress) + 62 * Math.sin(progress * Math.PI) + 7 * lift);
  const tip = { x: mix(restX, contact.x, progress), y: mix(restY, contact.y, progress) - drop };
  const dx = tip.x - pivot.x, dy = tip.y - pivot.y;
  const size = Math.hypot(dx, dy) / Math.hypot(500, 270);
  const angle = Math.atan2(dy, dx) - Math.atan2(270, -500);
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.clip();
  ctx.translate(pivot.x + 20 * u, pivot.y + 45 * u);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-320, 60, -440, 56, -487, 210);
  for (const width of [82, 64, 46, 29]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = '#06031627';
    ctx.stroke();
  }
  ctx.restore();
  glow(ctx, pivot.x, pivot.y + 65 * u, 130 * u, 62 * u, '#02000afc');
  ctx.drawImage(art.pivot, pivot.x - 80 * u, pivot.y - 90 * u, 280 * u, 240 * u);
  glow(ctx, tip.x + 9 * u, tip.y + drop, 76 * u, 17 * u, '#090516f7');
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.drawImage(art.arm, -560, -40, 600, 320);
  ctx.restore();
  glow(ctx, tip.x, tip.y, 25 * u, 18 * u, '#ffab4ede');
  sparkle(ctx, tip.x, tip.y, u * (6 + 14 * lift));
}

export function performanceView(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let base;
  return (take, home, seconds, reduced) => {
    if (!base || base.home !== home || base.w !== canvas.clientWidth || base.h !== canvas.clientHeight) {
      base = backdrop(canvas, art, home);
    }
    const clock = reduced ? 0 : seconds;
    const g = geometry(base, take, clock, reduced);
    ctx.setTransform(base.dpr, 0, 0, base.dpr, 0, 0);
    surface(ctx, g, art, take.record, clock);
    if (!home) grooves(ctx, g, take, clock);
    arm(ctx, g, take, art);
    dancer(ctx, g, take, art, clock, reduced);
  };
}
