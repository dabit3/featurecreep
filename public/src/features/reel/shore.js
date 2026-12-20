import { splashAt, biteAt, clamp } from './catch.js';
import { line, sprite, shadow, splash, mix, smooth, shoal, shimmer } from './effects.js';
import { poses } from './art.js';

// The pole flexes to reach the bobber, but the cork always follows the hand socket.
function rod(ctx, art, hand, tip, size, bend) {
  const [x, y] = hand;
  const [tx, ty] = tip;
  const dx = tx - x, dy = ty - y;
  const gold = ctx.createLinearGradient(x, y, tx, ty);
  gold.addColorStop(0, '#311e1b');
  gold.addColorStop(.29, '#e59436');
  gold.addColorStop(.31, '#fff6ab');
  gold.addColorStop(.32, '#122435');
  gold.addColorStop(.69, '#245170');
  gold.addColorStop(.7, '#ff9145');
  gold.addColorStop(.72, '#112137');
  gold.addColorStop(.99, '#112137');
  gold.addColorStop(1, '#ffab24');

  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dx * .58 + bend, y + dy * .66, tx, ty);
  ctx.strokeStyle = '#101925';
  ctx.lineWidth = Math.max(3, size * .016);
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth *= .6;
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy * .66, dx * .58 + bend));
  ctx.lineWidth = size * .042;
  ctx.beginPath();
  ctx.moveTo(-size * .24, 0);
  ctx.lineTo(size * .19, 0);
  ctx.strokeStyle = '#281917';
  ctx.stroke();
  ctx.lineWidth *= .67;
  ctx.strokeStyle = '#b97239';
  ctx.stroke();
  sprite(ctx, art.spool, -.065 * size, -.048 * size, .139 * size);
  ctx.restore();
}

function fish(ctx, image, x, y, width, angle, time, left) {
  const height = width * image.height / image.width;
  ctx.save();
  ctx.translate(x, y);
  if (!left) ctx.scale(-1, 1);
  ctx.rotate(angle);
  ctx.translate(-.0294 * width, -.5256 * height);
  // A travelling wave gains amplitude toward the tail; the mouth stays planted.
  const pieces = 24;
  let y0 = 0;
  let x0 = 0;
  for (let i = 0; i < pieces; i++) {
    const k = .3 + .7 * i / (pieces - 1);
    const x1 = k * width;
    const y1 = height * (.036 * k + .138 * k ** 3) * Math.sin(time * 4.8 - k * 5);
    const strip = x1 - x0;
    const overlap = i === pieces - 1 ? 0 : .47;
    ctx.save();
    ctx.transform(1, (y1 - y0) / strip, 0, 1, x0, y0);
    ctx.drawImage(image, x0 / width * image.width, 0, (strip + overlap) / width * image.width,
      image.height, 0, 0, strip + overlap, height);
    ctx.restore();
    x0 = x1;
    y0 = y1;
  }
  ctx.restore();
}

export function shore(ctx, f, game, art, time, reduced) {
  const { x, y, w, h, height, target, surface, tall, unit } = f;
  const casting = game.phase === 'cast';
  const returning = game.phase === 'throw';
  const t = casting ? game.age : 0;
  const caught = smooth((t - biteAt) / .36);
  const swing = smooth(t / .18) - smooth((t - .27) / .21);
  const thrust = smooth((t - .16) / .27);
  const rising = 1 - (1 - clamp((t - .21) / (splashAt - .21))) ** 1.65;
  const landing = returning ? clamp((game.age - .99) / 1.03) : 1;
  const breath = Math.sin(time * 2.35);
  const bounce = returning ? Math.sin(Math.PI * clamp((game.age - 2.02) / .34)) : 0;
  const lift = height * .33 * caught ** 3;
  const centerX = mix(target, x, landing);
  const feetY = y - lift - (y - surface) * (1 - landing ** 2) - bounce * .1 * height;
  const rest = breath < -.72 ? 'idle' : 'angler';
  const pose = landing < 1 ? 'wave' : swing > .44 || t > .32 ? 'cast' : rest;
  const { foot, hand, span } = poses[pose];
  const side = height / span * (1 + .007 * breath);
  const lean = reduced ? 0 : .13 * swing - .065 * thrust - .13 * caught
    + .014 * breath + (landing < 1 ? -1.2 * (1 - landing) : 0);

  shoal(ctx, f, time);
  const pier = Math.max(w * (tall ? .9 : .55), h * .65);
  sprite(ctx, art.pier, x, y, pier, 0, .44, .288);
  const box = Math.min(w * .135, height * .51);
  const boxX = x + .16 * w;
  shadow(ctx, boxX, y - pier * .037, box * .68);
  sprite(ctx, art.tools, boxX, y - pier * .028, box, 0, .5, .94);
  shadow(ctx, x, y, height * (.47 - (1 - landing) * .25 - .11 * caught));

  const throwUp = smooth((game.age - .98) / .5);
  const restY = y - height * .71;
  const wind = Math.sin(time * 2.1) * .035 * height;
  const floatX = target + (wind + height * .068 * swing) * (1 - rising);
  const floatY = mix(restY + .37 * wind, surface, rising) - .041 * h * caught
    + (t > splashAt ? .005 * h * Math.sin((t - splashAt) * 14) : 0);
  const reach = tall ? 1.14 : .99 + .15 * thrust;
  const tip = [target + .11 * height * swing + wind * .46 + .07 * height * caught,
    y - height * (reach + swing * .23 + .14 * thrust + .11 * caught) + .4 * wind];
  if (landing === 1) {
    const hx = (hand[0] - foot[0]) * side, hy = (hand[1] - foot[1]) * side;
    const grip = [centerX + hx * Math.cos(lean) - hy * Math.sin(lean),
      feetY + hx * Math.sin(lean) + hy * Math.cos(lean)];
    rod(ctx, art, grip, tip, height, (-.09 * swing + .13 * caught) * height);
    line(ctx, ...tip, floatX, floatY, height * (.039 - .03 * rising), Math.max(1.3, unit * .0024));
    sprite(ctx, art.float, floatX, floatY, .107 * height, -wind / height * 2);
  }
  sprite(ctx, art[pose], centerX, feetY, side, lean, ...foot);

  const strike = smooth((t - .55) / (biteAt - .55));
  const swim = Math.sin(time * .78);
  const coast = tall ? target + .072 * w + .038 * w * swim : (.246 + .021 * swim) * w;
  const fishX = mix(coast, floatX, strike);
  const fishY = mix((tall ? .42 : .259) * h + unit * .016 * Math.cos(time * 1.05), floatY, strike);
  const idleWidth = tall ? Math.min(.31 * w, .169 * h) : Math.min(.207 * w, .357 * h);
  const fishWidth = mix(idleWidth, Math.min(.35 * w, .436 * unit), strike);
  fish(ctx, art.skyfish, fishX, fishY, fishWidth, .025 * swim - .19 * strike, time, tall);
  shimmer(ctx, art.light, fishX - fishWidth * (tall ? .12 : 1.25), fishY - fishWidth * .55,
    fishWidth * 1.4, fishWidth * .94, time);
  if (casting) {
    splash(ctx, art.spray, target, surface, unit * .48, (t - splashAt) / .87);
    splash(ctx, art.spray, floatX, floatY, unit * .67, (t - biteAt) / .87);
  }
  if (returning) splash(ctx, art.spray, target, surface, unit * .59, throwUp);
}
