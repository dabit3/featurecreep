import { EARTH, LAND, SPARKS, clamp, duration, mix, smooth } from './journey.js';
import { actor, droplet, fade, gleam, glow, oval, plate } from './paint.js';

const TAU = Math.PI * 2;

export function starlight(dust, w, h) {
  const ctx = plate(w, h);
  const width = Math.max(w * 1.04, h * 1.4);
  const height = Math.max(h, width * .56);
  ctx.drawImage(dust, (w - width) * .5, (h - height) * .55, width, height);
  const haze = ctx.createLinearGradient(0, 0, 0, h);
  haze.addColorStop(0, '#010921c9');
  haze.addColorStop(.29, '#00174930');
  haze.addColorStop(.57, '#0b388061');
  haze.addColorStop(.96, '#163b7a');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);
  return ctx.canvas;
}

function sky(ctx, art, w, h, time, drop) {
  ctx.drawImage(art.sky, 0, 0, w, h);
  const shift = Math.sin(time * .036) * w * .016;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 39; i++) {
    const x = w * (.5 + .49 * Math.sin(i * 3.719)) + shift * 1.2;
    const y = h * ((.5 + .499 * Math.cos(i * 836.2) + drop * .9) % 1);
    const size = 1.7 + 1.1 * Math.sin(i + time * 1.97);
    ctx.globalAlpha = .32 * size;
    if (drop) oval(ctx, x, y, .8, size * (1 + drop * 8), '#b2dfff');
    else gleam(ctx, x, y, size, '#ebf9ff');
  }
  ctx.restore();
}

function surface(ctx, art, w, h, scale, drop) {
  // Sun just at the horizon. The ridge occludes the lower half of the bloom.
  const width = Math.max(w * 1.22, h * 1.95);
  const height = width * .308;
  const top = -height * .26 + drop * h * .55;
  const x = scale * .99;
  const y = top + height * .103;
  glow(ctx, x, y, scale * .61, '#f37d408a');
  glow(ctx, x, y, scale * .22, '#ffb651ce');
  glow(ctx, x, y, scale * .095, '#fff4bc');
  ctx.fillStyle = '#101a2e';
  ctx.fillRect(-width / 2, top + height * .65, width, h * 1.4);
  ctx.drawImage(art.ridge, -width / 2, top, width, height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, scale * .27, '#ff68263e');
  ctx.translate(x, y);
  ctx.scale(1, .046);
  glow(ctx, 0, 0, scale * .41, '#ff9332c2');
  ctx.restore();
}

export function descent(w, h, age) {
  const progress = clamp(age / LAND);
  const ground = groundLevel(h);
  const y = mix(h * .307, ground, progress * (.42 + .58 * progress));
  const squash = smooth((age - LAND + .035) / .07);
  const height = Math.min(h, w * 1.41) * mix(.18, .38, progress) * mix(1.06, .71, squash);
  return { progress, y: y - ground, height };
}

function landing(ctx, art, w, h, scale, age, drop) {
  const { progress, y, height } = descent(w, h, age);
  const x = -.35 * scale;
  const spread = clamp((age - LAND) * 1.6);
  ctx.save();
  ctx.translate(x, drop * h * .55);
  ctx.scale(1, .26);
  ctx.globalAlpha = progress ** 4;
  glow(ctx, 0, 0, height * .95, '#020512');
  ctx.restore();
  actor(ctx, progress === 1 ? art.land : art.fall, x, y, height, -.15 * (1 - progress));
  if (!spread || spread === 1) return;
  ctx.save();
  ctx.globalAlpha = Math.sin(spread * Math.PI) * .63;
  for (let i = 0; i < 36; i++) {
    const dx = height * Math.sin(234 * i) * Math.sqrt(spread) * 1.06;
    const dy = -height * (.27 + .24 * Math.cos(i * 362)) * 4 * spread * (1 - spread);
    glow(ctx, x + dx, dy, height * (.06 + .16 * spread), '#b0c3eadd');
  }
  ctx.restore();
}

export function portrait(w, h) {
  // Frame the eye and the lifted tear together, cropping only the back of the helmet.
  const zoom = h * (w < h ? 1.05 : 1.34);
  const width = zoom * .806;
  const x = Math.min(0, Math.max(.1 * w - width * .516, w * .49 - width * .695));
  const y = (h - zoom) * .62;
  const r = Math.min(w, h) * .18;
  const pearl = Math.min(w - r * 1.22, x + width * .695 + r * 1.42);
  return { zoom, width, x, y, r, pearl };
}

function visor(ctx, art, w, h, ground, scale, game, reduced, lift) {
  const cheek = game.phase === 'cheek';
  const shut = game.closing;
  const t = reduced ? .81 : cheek ? game.age : 0;
  const fade = shut ? smooth(game.eyes * 3)
    : cheek ? smooth(t / .25) * (1 - smooth((t - 1.24) / .54)) : lift;
  const { zoom, width, x, y } = portrait(w, h);
  const eyeX = x + .516 * width;
  const eyeY = y + .448 * zoom;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.drawImage(art.visor, x, y, width, zoom);
  if (shut) {
    ctx.globalAlpha = smooth(game.eyes * 3 - .45);
    ctx.drawImage(art.blink, x + width * 760 / 1856, y + zoom * 878 / 2304,
      width * 550 / 1856, zoom * 226 / 2304);
  }
  ctx.restore();
  if (!cheek) return;

  const fall = smooth((t - .9) / .87);
  const trail = clamp(t / 1.24);
  const px = mix(eyeX - Math.sin(trail * Math.PI) * width * .043, w / 2 + scale * game.x, fall);
  const py = mix(eyeY + Math.pow(trail, 2) * zoom * .152, ground - game.radius * scale, fall);
  const size = mix((.004 + smooth(t * 2) * .014) * zoom, game.radius * scale, fall);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(eyeX, eyeY);
  ctx.quadraticCurveTo(eyeX - .025 * width, eyeY + (py - eyeY) * .47, px, py);
  const trailLight = ctx.createLinearGradient(eyeX, eyeY, px, py);
  trailLight.addColorStop(0, '#d6ffff19');
  trailLight.addColorStop(.58, '#c6f7ff8a');
  trailLight.addColorStop(1, '#a9d5ff38');
  ctx.strokeStyle = trailLight;
  ctx.globalAlpha = 1 - fall;
  ctx.lineWidth = size * .143;
  ctx.stroke();
  ctx.restore();
  glow(ctx, px, py, size * 2.3, '#367ef396');
  ctx.drawImage(art.drop, px - size, py - size * 2, size * 2, size * 3);
  gleam(ctx, px - size * .53, py - size * .6, size * .39, '#fffde5');
}

function glints(ctx, game, scale, time, opacity, reduced) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < SPARKS.length; i++) {
    const caught = game.picked.find(item => item.i === i);
    const x = (caught ? caught.x : game.spark(i)) * scale;
    const y = -.084 * scale;
    if (caught) {
      const t = (game.elapsed - caught.time) / .53;
      if (reduced || t > 1) continue;
      for (let j = 0; j < 15; j++) {
        const dx = Math.sin(j * 43) * t * .25;
        const dy = -.28 * Math.abs(Math.cos(j * 367)) * t + t * t * .12;
        gleam(ctx, x + scale * dx, y + scale * dy, scale * .017 * (1 - t), '#ffd482');
      }
    } else {
      const r = Math.max(8, scale * .044) * (1 + .12 * Math.sin(time * 2.6 + i));
      glow(ctx, x, y, r * 3.7, '#ff6d18bd');
      glow(ctx, x, y, r * 1.8, '#ffc733');
      gleam(ctx, x, y, r, '#fff7d6');
      oval(ctx, x, 0, r * .92, r * .08, '#ffbe73');
    }
  }
  ctx.restore();
}

function track(ctx, scale, time, game) {
  ctx.save();
  ctx.scale(scale, scale);
  const shadow = ctx.createLinearGradient(-1.08, 0, 1.08, 0);
  for (const stop of [0, .05, .95, 1]) {
    shadow.addColorStop(stop, stop === 0 || stop === 1 ? 'transparent' : '#00091fbe');
  }
  ctx.fillStyle = shadow;
  ctx.fillRect(-1.08, .003, 2.16, .014);
  ctx.fillStyle = game.charged ? '#ffdb8a' : '#c1e8ff';
  ctx.fillRect(-1, 0, 2, .0038);
  for (const dx of [-1, 1]) {
    glow(ctx, dx, 0, .081, '#70cfffde');
    gleam(ctx, dx, 0, .021, '#feffff');
  }
  for (let i = 0; i < 36; i++) {
    const x = Math.sin(i * 721 + .5);
    const y = .012 * Math.sin(i * 47) + .002 * Math.sin(time + i);
    ctx.globalAlpha = .5 + .5 * Math.cos(time + i * 974);
    ctx.fillRect(x, y, .006, .003);
  }
  ctx.restore();
}

function contact(ctx, x, radius) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(1, .22);
  glow(ctx, -radius * .56, 0, radius * 2, '#00091cfa');
  glow(ctx, radius * .36, 0, radius * .91, '#95ebffe0');
  oval(ctx, 0, 0, radius * .26, radius * .15, '#f5ffff');
  ctx.restore();
}

function lens(ctx, art, game, x, y, r, time, reduced) {
  const pulse = reduced ? 0 : Math.max(0, 1 - (game.elapsed - game.impact) * 3.15);
  const shake = .105 * pulse * Math.sin(pulse * 12);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 - shake, 1 + shake);
  ctx.drawImage(art.lens, -r, -r, r * 2, r * 2);
  const angle = game.x * 2.6;
  for (let i = 0; i < game.picked.length; i++) {
    const a = angle + i * TAU / 3;
    const gx = Math.cos(a) * r * .82;
    const gy = Math.sin(a) * r * .82;
    glow(ctx, gx, gy, r * .23, '#ffaf3feb');
    gleam(ctx, gx, gy, r * .078, '#fffacf');
  }
  gleam(ctx, -r * .581, -r * .702, r * (.082 + .038 * Math.sin(time * 3)), '#fffcf2');
  if (game.settle > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.08, -TAU / 4, TAU * (game.settle - .25));
    ctx.strokeStyle = '#ffdf84';
    ctx.lineWidth = Math.max(2.3, .036 * r);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

const groundLevel = h => h * (h < 500 ? .626 : .677);

export function paintLunar(ctx, art, w, h, time, game, earth, reduced) {
  const scale = Math.min(w * .397, h * .66);
  const ground = groundLevel(h);
  const landingNow = game.phase === 'fall' || game.phase === 'jump';
  const cheek = game.phase === 'cheek';
  const caught = game.phase === 'catch' && !reduced ? game.age : 0;
  const age = reduced ? LAND + .19 : game.phase === 'jump' ? 0 : game.age;
  const drop = landingNow ? 1 - smooth(age / LAND) : 0;
  const focus = game.focus;
  const lift = smooth((caught - .18) / .92);
  const teach = cheek ? smooth((age - 1.23) / .56) : 1 - lift;
  const tear = game.center;
  const level = game.tilt * (1 - lift);
  sky(ctx, art, w, h, time, drop);
  ctx.save();
  ctx.translate(w / 2, ground + lift * h * .17);
  ctx.rotate(level);
  surface(ctx, art, w, h, scale, drop);
  if (landingNow) landing(ctx, art, w, h, scale, age, drop);
  else if (teach) {
    ctx.globalAlpha = teach;
    const size = scale * .164;
    const ax = -.68 * scale;
    const ay = -.077 * scale;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(1, .22);
    glow(ctx, -size * .32, 0, size * .88, '#050817');
    ctx.restore();
    actor(ctx, art.stand, ax, ay, size, -level * .49);
    track(ctx, scale, time, game);
    glints(ctx, game, scale, time, teach, reduced);
    contact(ctx, game.x * scale, game.radius * scale);
  }
  ctx.restore();
  if (lift) visor(ctx, art, w, h, ground, scale, game, reduced, lift);

  // The planet stays in celestial coordinates while the ground tilts under it.
  const planet = game.planet;
  const { r, pearl } = portrait(w, h);
  const high = h * .506 + Math.sin(time * 3) * r * .022;
  const py = mix(ground + tear.y * scale, high, lift);
  const px = mix(w / 2 + tear.x * scale, pearl, lift);
  const size = mix(game.radius * scale, r, lift);
  const ex = mix(w / 2 + planet.x * scale, pearl, lift);
  const ey = mix(ground + mix(-ground * .47, planet.y * scale, focus), high, lift);
  const radius = mix(mix(Math.min(h * .148, w * .156), EARTH * scale, focus), r * .815, lift);
  glow(ctx, ex, ey, radius * 1.58, '#49bdff84');
  if (!landingNow && !cheek) glow(ctx, px, py, size * 1.48, game.fits ? '#ffab2f80' : '#3093ff77');
  earth(ctx, ex, ey, radius, time);
  if (!landingNow && !cheek) {
    ctx.save();
    ctx.globalAlpha = 1 - lift;
    if (lift < 1) lens(ctx, art, game, px, py, size, time, reduced);
    if (lift) {
      ctx.globalAlpha = lift;
      ctx.translate(px, py);
      droplet(ctx, art, size, time);
    }
    ctx.restore();
  }
  if (cheek || game.closing) visor(ctx, art, w, h, ground, scale, game, reduced, lift);
  if (caught) fade(ctx, w, h, smooth(1 - (duration.catch - caught) / .26));
}
