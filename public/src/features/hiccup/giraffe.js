const clamp = n => Math.max(0, Math.min(1, n));
const mix = (a, b, f) => a + (b - a) * f;
export const ease = n => n * n * (3 - 2 * n);

function face(ctx, sprite, ears) {
  // Pivot just the free part of each ear. Keep the roots attached to the skull.
  if (ears < .001) return ctx.drawImage(sprite, 0, 0);
  ctx.drawImage(sprite, 0, 0, 680, 140, 0, 0, 680, 140);
  ctx.drawImage(sprite, 0, 316, 680, 344, 0, 316, 680, 344);
  ctx.drawImage(sprite, 203, 140, 293, 176, 203, 140, 293, 176);
  for (const side of [-1, 1]) {
    const pivot = side < 0 ? 205 : 494;
    const edge = side < 0 ? 0 : pivot;
    const size = side < 0 ? pivot : 680 - pivot;
    ctx.save();
    ctx.translate(pivot, 265);
    ctx.transform(1, -side * ears * .27, 0, 1, 0, 0);
    ctx.drawImage(sprite, edge, 140, size, 176, edge - pivot, -125, size, 176);
    ctx.restore();
  }
}

function neck(ctx, torso, { base, top, size, direction, stretch, inhale, pull }) {
  const dx = base.x - top.x;
  const dy = base.y - top.y;
  const scale = size / 680;
  const count = 24;
  const bow = stretch * Math.min(Math.abs(dx) * .3, size * .45);
  const chest = 1.12 + .12 * inhale;
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(direction * scale * chest, scale * (1.12 + pull));
  ctx.drawImage(torso, 0, 370, 680, 643, -340, -14, 680, 643);
  ctx.restore();

  const line = t => {
    const curve = Math.sin(t * Math.PI);
    return {
      x: top.x + dx * (t + (1 - t) * t * t) - curve * direction * size * .058 * (1 - t),
      y: top.y + dy * t - bow * curve * (1 - t),
    };
  };
  // Lay the coat across the tangent of the neck, rather than shearing
  // horizontal slices almost flat when Pippin reaches a side window.
  let a = line(0), previousAngle;
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count;
    const b = line((i + 1) / count);
    const width = direction * scale * mix(.97 - .34 * stretch, chest, t);
    const angle = Math.atan2(a.x - b.x, b.y - a.y);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const seam = 1 + 110 * Math.abs(width * Math.sin(angle - (previousAngle ?? angle)));
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.scale(width, 1);
    ctx.drawImage(torso, 0, i * 16, 680, 17, -313 - 26 * t, -seam, 680, length + seam + 1);
    ctx.restore();
    previousAngle = angle;
    a = b;
  }
}

export function pose(view, state, target, time, still, meal) {
  const { w, h, mobile } = view;
  const { shot, aim, phase } = state;
  const direction = aim >= .5 ? 1 : -1;
  const won = phase === 'won';
  const size = Math.min(w * .352, h * .348);
  const inhale = phase === 'aim' ? ease(clamp(1 - state.remaining / .85)) : 0;
  const idle = !still && !shot ? Math.sin(time * 3.9) : 0;
  const progress = shot ? clamp(shot.age / shot.impact) : 0;
  const through = shot?.kind === 'window';
  const past = shot ? shot.age - shot.impact : 0;
  const pull = through ? ease(clamp((past - .12) / .82)) : 0;
  const spring = 1 - Math.pow(1 - progress, 3);
  const recoil = !through && past > 0 ? ease(clamp((past - .06) / .46)) : 0;
  const stretch = (spring - recoil) * (shot?.kind === 'short' ? .5 : 1);
  const center = !won && Math.abs(aim - .5) < .038 && !shot && !meal;
  const base = {
    x: mix(w * (won ? .25 : .5), target.x, pull * .93),
    y: mix(h * (.774 + mobile * .037), target.y, pull * .95) + size * (.008 * idle - .055 * inhale),
  };
  const x = won ? w * (.25 + mobile * .15) : w * (.5 + (aim - .5) * .31);
  const y = h * (.524 + (won ? -.11 : .076) * mobile) + size * (.014 * idle + .065 * inhale);
  const glance = center ? 0 : direction;
  const depth = shot?.depth || 1;
  const width = size * (1 + .04 * inhale) * (1 - stretch * (.35 + depth * .11) - pull * .19);
  const bounce = !still && past > 0 && !through ? Math.sin(past * 20) * Math.exp(-5 * past) : 0;
  const top = {
    x: mix(x, target.x, stretch) - glance * width * (.105 + .11 * stretch),
    y: mix(y, target.y + width * .06, stretch) - bounce * size * .15,
  };
  return {
    base, top, direction: won ? 1 : direction, center, size: size * (1 - pull * .75),
    width, stretch, pull, inhale, idle, bounce, meal,
  };
}

export function drawGiraffe(ctx, art, state, p, time, still) {
  const { shot } = state;
  const { top, width, direction, stretch, center, inhale, idle, meal } = p;
  const blinking = !still && time % 4.65 < .12;
  const faceArt = center ? art.front : shot && shot.age < .57 ? art.hick
    : meal > 0 ? art.chew : blinking ? art.blink : art.pippin;
  const chew = !still && meal > 0 ? Math.sin(meal * 29) : 0;
  const tilt = -.36 * Math.abs(state.aim - .5) + .02 * idle + .045 * chew;
  const ears = still || center || shot ? 0 : Math.max(0, inhale + idle * .1);
  ctx.save();
  ctx.globalAlpha = 1 - ease(clamp((p.pull - .6) / .4));
  neck(ctx, art.torso, p);
  ctx.translate(top.x, top.y);
  ctx.rotate(direction * (tilt - .14 * stretch + .22 * p.bounce + .12 * inhale));
  ctx.scale(direction * width / 680, width * (1 - .05 * inhale + .03 * chew) / 680);
  ctx.translate(center ? -340 : -290, -491);
  face(ctx, faceArt, ears);
  ctx.restore();
}
