import { danger, clamp } from './catch.js';
import { line, sprite, mix, smooth, shimmer } from './effects.js';
import { poses } from './art.js';

function dial(ctx, art, game, f) {
  const { w, h, unit, tall } = f;
  const radius = Math.min(unit * (tall ? .283 : .193), w * .31, h * .203);
  const start = Math.PI * 1.045;
  const span = Math.PI * .91;
  ctx.save();
  ctx.translate(w / 2, h + .035 * radius);
  ctx.scale(radius, radius);
  const arc = (a, b, r, weight, color) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, start + span * a, start + span * b);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  arc(0, 1, 1.17, .35, '#091923');
  arc(0, 1, 1.17, .312, '#dfac68');
  arc(0, 1, 1.17, .28, '#0d2932');
  arc(0, 1, 1.17, .159, '#163943');
  ctx.lineCap = 'butt';
  for (const [a, b, color] of [
    [0, .2, '#8cd9f8'], [.2, .56, '#46f9bd'], [.56, danger, '#ffce37'], [danger, 1, '#ff4629'],
  ]) {
    arc(a, b, 1.17, .119, color);
  }
  for (let i = 0; i <= 40; i++) {
    arc(i / 40, i / 40 + .003, i % 5 === 0 ? 1.16 : 1.125, i % 5 === 0 ? .15 : .06, '#0b2627c7');
  }
  sprite(ctx, art.spool, 0, 0, 2.095, game.turns * 1.15);
  ctx.rotate(start + span * game.tension);
  ctx.beginPath();
  ctx.moveTo(1.045, 0);
  ctx.lineTo(1.46, -.095);
  ctx.lineTo(1.46, .095);
  ctx.closePath();
  ctx.fillStyle = '#fff8cf';
  ctx.strokeStyle = '#04162a';
  ctx.lineWidth = .031;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function fins(ctx, image, f, time, power, t) {
  const { w, h, tall } = f;
  const width = Math.min(w * (tall ? .407 : .283), h * .53);
  ctx.save();
  for (let i = 0; i < 2; i++) {
    if (i) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const flutter = Math.sin(time * 2.5 + i) * .039 + power * .23 * Math.sin(time * 8 + i * 2);
    const x = w / 2 - Math.min(w * .148, h * .223);
    sprite(ctx, image, x, h + width * (.043 + .6 * t), width,
      -.048 + flutter - .29 * power, .8893, .8975);
  }
  ctx.restore();
}

export function dive(ctx, f, game, art, time, reduced, current) {
  const { w, h, lens, unit, tall } = f;
  const { phase, age, progress, reaction, warning } = game;
  const broken = phase === 'broken';
  const portrait = phase === 'focus' || phase === 'photo' || phase === 'throw';
  const retract = portrait ? (phase === 'focus' ? smooth(age / .39) : 1) : 0;
  const reeling = phase === 'reel';
  const toss = phase === 'throw' ? smooth(age / 1.05) : 0;
  const away = broken ? smooth(age / .84) : toss;
  const impact = reeling && !reduced ? (1 - smooth(reaction / .6)) : 0;
  const power = reduced || !reeling ? 0 : game.power;
  const pull = reduced || !reeling ? 0 : game.tension;
  const wriggle = warning && reeling ? Math.sin(time * 30) : 0;
  const angle = Math.sin(time * 2.5) * (.08 + pull * .137) + .078 * wriggle;
  const kicking = (warning && Math.sin(time * 13) > 0) || impact > .4;
  const pose = portrait ? 'wave' : reeling && kicking ? 'flail' : 'hooked';
  const { hand, span } = poses[pose];
  const size = mix((.168 + .269 * progress ** 1.45) * unit, .788 * lens, retract);
  const side = size * (1 - away * .92) / span;
  const swing = Math.sin(time * 1.48) * unit * (.087 + pull * .08);
  const across = phase === 'focus' ? game.offset * lens * .24 : 0;
  const x = w / 2 + mix(swing, across, retract) + away * w * .089;
  const depth = h * ((tall ? .36 : .39) + progress * .072);
  const y = mix(depth, h * .458, retract) - away * h * .263
    + Math.sin(time * 3.1) * .023 * unit + impact * .058 * unit * (game.escaped ? -1 : 1);
  const tilt = angle * (1 - retract) + .08 * Math.sin(time * 3) * retract + 2.8 * away;
  const hx = (hand[0] - .5) * side, hy = (hand[1] - .5) * side;
  const gripX = x + hx * Math.cos(tilt) - hy * Math.sin(tilt);
  const gripY = y + hx * Math.sin(tilt) + hy * Math.cos(tilt);

  if (!portrait) {
    const sag = .099 * unit * (1 - game.tension) ** 2;
    const bx = gripX - .5 * sag - size * .06;
    const by = mix(gripY, h, .39) + .45 * sag + away * h;
    const weight = Math.max(1.6, unit * .0033);
    if (!broken) line(ctx, gripX, gripY, bx, by, -.28 * sag, weight, game.hot);
    line(ctx, bx, by, w / 2, h, .23 * sag, weight + .7, game.hot);
    sprite(ctx, art.float, bx, by, .057 * unit,
      Math.atan2(gripX - bx, by - gripY) + Math.sin(time * 6) * .18);
  }
  if (reeling && warning) {
    const imminent = 1 - game.windup / game.tide.warning;
    ctx.save();
    ctx.lineWidth = Math.max(3, .008 * unit);
    ctx.strokeStyle = '#0f1d2dbb';
    ctx.beginPath();
    ctx.arc(x, y, .616 * size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = game.pulling ? '#ff572d' : '#ffde72';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, .616 * size, -Math.PI * .5, Math.PI * (1.5 - 2 * imminent));
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 1 - away * .68;
  sprite(ctx, art[pose], x, y, side, tilt);
  ctx.restore();
  shimmer(ctx, art.light, x - side * .64, y - side * .64, side * 1.28, side * 1.28, time);

  if (reeling) current.burst(ctx, x, y, unit * .32, reaction / .65);
  if (broken) current.burst(ctx, x, y, unit * .46, age / .75);
  if (phase === 'throw') current.burst(ctx, x, y, unit * .54, age);
  fins(ctx, art.fin, f, time, power, retract * .52 + away);
  if (reeling) dial(ctx, art, game, f);
}
