import { ease, glow, ground, line, mix, sprite, unit } from './paint.js';

// Lock the bow to the bridge; the two different sleeves pivot at the elbow.
function stroke(ctx, art, height, beat, goalie) {
  const elbow = goalie ? [-.31, -.532] : [-.136, -.554];
  const bridge = goalie ? [.018, -.706] : [.074, -.665];
  const angle = .55 + .08 * Math.cos(beat);
  const reach = (goalie ? .2 : .14) + .08 * Math.sin(beat);
  const x = (bridge[0] - Math.sin(angle) * reach) * height;
  const y = (bridge[1] + Math.cos(angle) * reach) * height;
  const dx = x - elbow[0] * height;
  const dy = y - elbow[1] * height;
  const length = Math.hypot(dx, dy) * 1.12;
  const thick = height * (goalie ? .094 : .05);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  line(ctx, 0, 7, 0, -height * .45, '#3a1007', 4.4);
  line(ctx, 0, 7, 0, -height * .45, '#bb5929', 2.2);
  line(ctx, 4, 4, 4, -height * .45, '#ffe7be', 1.5);
  line(ctx, 0, -height * .45, 4, -height * .45, '#ffc888', 3);
  line(ctx, 1, 10, 1, 1, '#251607', 5);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.drawImage(goalie ? art.soloArm : art.fiddleArm, -length * .94, -thick * .5, length, thick);
  ctx.restore();
}

function standing(ctx, art, pose, x, height, lean, bounce, beat) {
  ground(ctx, art[pose], x, 2, height, 96, lean);
  ctx.save();
  ctx.translate(x, 2);
  ctx.transform(1, 0, -lean, 1 + bounce / height, 0, 0);
  sprite(ctx, art[pose], 0, 0, height);
  if (pose === 'violinist' || pose === 'solo') stroke(ctx, art, height, beat, pose === 'solo');
  ctx.restore();
}

function exchange(ctx, art, x, t) {
  const arc = unit(t / 630);
  const lift = Math.sin(Math.PI * arc);
  const cx = mix(-x + 58, x + 12, arc);
  const cy = -223 - 103 * lift;
  glow(ctx, cx, cy, 88, 62, '#ffc55c63');
  sprite(ctx, art.fiddle, cx, cy, 52, .15 + arc * 2 * Math.PI, .5, .5);
  if (t < 245) {
    const toss = t / 245;
    sprite(ctx, art.glove, mix(x + 96, -x + 178, toss),
      mix(-162, -138, toss) - 110 * Math.sin(toss * Math.PI),
      61, -5 * toss, .5, .5);
  }
}

export function partner(ctx, art, { act, exhibit, time, finale: t }, x, sway) {
  const beat = time / (exhibit.duration - exhibit.lead - exhibit.margin) * 8 * Math.PI;
  if (!act || act.missed || t < 100) {
    const flinch = act ? ease(t / (act.missed ? 900 : 100)) : 0;
    standing(ctx, art, 'goalie', x, 322, .02 * Math.sin(sway) - flinch * .075,
      Math.cos(sway * 2) * 2 - flinch * 13);
  } else if (t < 720) {
    const lean = Math.sin((t - 100) / 620 * Math.PI);
    standing(ctx, art, 'catch', x, 319, -.088 * lean, 10 * lean);
    exchange(ctx, art, x, t - 100);
  } else if (act.bow && t > 1620 && (act.finished || t < 2160)) {
    const dip = ease((t - 1620) / 310) - .42 * ease((t - 1940) / 420);
    standing(ctx, art, 'bow', x, 288, -.15 * dip + .065, 14 - 35 * dip);
  } else if (act.finished) {
    const prepare = ease((t - 1430) / 190);
    standing(ctx, art, 'solo', x, 334, .043 * Math.sin(t / 190) - .08 * prepare,
      3 * Math.cos(t / 70) - 30 * prepare, beat + t / 107);
  } else {
    const jolt = Math.exp(-Math.max(0, t - 720) / 285);
    standing(ctx, art, 'discord', x, 333, jolt * Math.cos(t / 34) * .08, jolt * 16, 0);
  }
}

function stride(ctx, art, x, y, height, angle, bare = false) {
  glow(ctx, x, 2, 109, 16, '#1c0b08d4');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (bare) {
    // The glove is still in flight. Only draw the sleeve and an open hand.
    const arm = art.fiddleArm;
    ctx.drawImage(arm, arm.width * .75, 0, arm.width * .25, arm.height,
      height * .315, -height * .5, height * .11, height * .075);
    ctx.beginPath();
    ctx.rect(-height, -height, height * 1.334, height * 1.1);
    ctx.rect(0, -height * .3, height, height * .4);
    ctx.clip();
  }
  sprite(ctx, art.launch, 0, 0, height);
  ctx.restore();
  return {
    x: x + height * (.45 * Math.cos(angle) + .46 * Math.sin(angle)),
    y: y + height * (.45 * Math.sin(angle) - .46 * Math.cos(angle)),
  };
}

export function soloist(ctx, art, { act, exhibit, time, finale: t }, x, sway, target) {
  const beat = time / (exhibit.duration - exhibit.lead - exhibit.margin) * 8 * Math.PI;
  if (!act || t < 100 || (act.missed && t < 1100)) {
    const dip = act ? unit(t / 100) : 0;
    standing(ctx, art, 'violinist', -x, 347, .014 * Math.sin(sway) + .019 * Math.sin(beat) + .035 * dip,
      2.5 * Math.sin(sway) - 18 * dip, time ? beat : sway * 1.4);
  } else if (t < 460 && !act.missed) {
    const push = ease((t - 100) / 360);
    stride(ctx, art, -x + 70 * push, -48 * push, 270 - 19 * push, push * .24, t < 345);
  } else if (t < 1390 && !act.missed) {
    // Hang in the spotlight for a beat just as the glove meets the glass.
    const leap = ease((t - 460) / 400);
    const land = ease((t - 1130) / 260);
    const reach = mix(-x + 204, target.x + (act.saved ? 0 : -48), leap);
    const hand = mix(reach, act.saved ? 25 : -38, land);
    const high = mix(-135, target.y, leap) - 46 * Math.sin(leap * Math.PI) + land * (act.saved ? -8 : 52);
    glow(ctx, hand - 138, 3, 169, 16, '#281007bb');
    sprite(ctx, art.dive, hand, high, 203, -.17 + leap * .28 - land * (act.saved ? .37 : .18), .9, .39);
    return { x: hand, y: high };
  } else if (act.saved && t < 1640) {
    const pull = ease((t - 1390) / 250);
    return stride(ctx, art, mix(-97, -x * .68, pull), 0, 270 + 26 * pull, -.35 * pull);
  } else {
    const land = ease((t - (act.missed ? 1100 : act.saved ? 1640 : 1390)) / 340);
    const endX = act.saved ? -x * .68 : -x * .72;
    const bounce = Math.sin(land * Math.PI);
    standing(ctx, art, act.saved ? 'grace' : 'miss', endX + (1 - land) * (act.saved ? 21 : 52),
      act.saved ? 335 : 257, -.06 * bounce, -17 * bounce - (act.saved ? 16 : 82) * (1 - land));
  }
}
