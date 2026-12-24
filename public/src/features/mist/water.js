import { clamp, onLake } from './lake.js';
import { drawStrider, feet } from './strider.js';

const tau = Math.PI * 2;
const gold = '#ffdf97';
const pearl = '#bdecff';

export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;

export async function loadArt() {
  const art = {};
  await Promise.all(['fog', 'lily', 'bloom', 'reeds', 'log', 'stone'].map(async name => {
    const image = new Image();
    image.src = artUrl(name);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function surface(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function pool(colors) {
  const c = surface(192);
  const glow = c.createRadialGradient(96, 96, 0, 96, 96, 96);
  for (const [stop, color] of colors) glow.addColorStop(stop, color);
  c.fillStyle = glow;
  c.fillRect(0, 0, 192, 192);
  return c.canvas;
}

function shine(c, x, y, r, color) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * .09, y - r * .12, x + r * .79, y);
  c.quadraticCurveTo(x + r * .09, y + r * .12, x, y + r);
  c.quadraticCurveTo(x - r * .09, y + r * .12, x - r * .79, y);
  c.quadraticCurveTo(x - r * .09, y - r * .12, x, y - r);
  c.fillStyle = color;
  c.fill();
}

function reflection(color) {
  const star = surface(180);
  star.translate(90, 90);
  star.shadowBlur = 18;
  star.shadowColor = color;
  star.save();
  star.rotate(Math.PI / 4);
  shine(star, 0, 0, 38, color);
  star.restore();
  shine(star, 0, 0, 78, color);
  shine(star, 0, 0, 57, '#fffef1');
  const blurred = surface(180);
  blurred.filter = 'blur(10px)';
  blurred.drawImage(star.canvas, 0, 0);
  return { star: star.canvas, blurred: blurred.canvas };
}

function ring(c, x, y, rx, ry, color, width = 1, portion = 1) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, -Math.PI / 2, tau * portion - Math.PI / 2);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function fade(c, x, y, image, radius, aspect = 1) {
  c.drawImage(image, x - radius, y - radius * aspect, radius * 2, radius * 2 * aspect);
}

function starLight(c, art, game, star, i, t) {
  const f = game.field;
  const { x, y } = onLake(f, star);
  const caught = star.caught, lit = game.count === 5;
  const color = caught && !lit ? pearl : gold;
  const { star: sprite, blurred } = caught && !lit ? art.blue : art.gold;
  const rough = game.churn;
  const pulse = Math.sin(t * 2.7 + i * 4);
  const size = Math.max(.63, f.size);
  const r = size * (caught && !lit ? 14 : 33 + 1.6 * pulse);
  const glint = y - r * .25;
  c.save();
  c.globalAlpha = .86 - .35 * rough;
  fade(c, x, glint, caught && !lit ? art.ice : art.sun, r * 2.7);
  c.globalAlpha = .65 - .25 * rough;
  ring(c, x, y + r * .29, r * 1.12, r * .31, color);
  c.globalAlpha *= .65;
  ring(c, x, y + r * .29, r * (1.42 + .05 * pulse), r * .45, color);
  for (let j = 0; j < 17; j++) {
    const phase = j * 23 + i * 14 + t * 3;
    const wave = Math.sin(phase) * (rough * .64 + .14);
    const width = (.17 + .19 * Math.cos(phase * 2) ** 2) * r * (1.6 - j / 13);
    c.globalAlpha = (1 - j / 17) * .85;
    c.fillStyle = j % 2 ? color : '#fffffa';
    c.fillRect(x + wave * r - width / 2, y + r * (.27 + j * .088), width, Math.max(1, size * 1.36));
  }

  // Slice only the reflected light. Each strip rides a different wave front.
  if (rough > .055) {
    for (let j = 0; j < 20; j++) {
      const shift = rough * r * (.55 * Math.sin(t * 17 + i + j * 1.3) + .27 * Math.sin(t * 11 + j * .75));
      const top = glint + (j / 10 - 1) * r;
      c.globalAlpha = .95 - rough * .67;
      c.drawImage(sprite, 0, j * 9, 180, 9, x - r + shift, top, 2 * r, r / 10 + .5);
      c.globalAlpha = rough;
      c.drawImage(blurred, 0, j * 9, 180, 9, x - 1.5 * r + shift, top, 3 * r, r / 10 + .5);
    }
  } else {
    c.globalAlpha = 1;
    fade(c, x, glint, sprite, r);
  }
  for (let j = 0; j < 5; j++) {
    const angle = j * 2.5 + i;
    c.globalAlpha = (.58 + .42 * Math.sin(j + t * 4)) * (1 - rough);
    shine(c, x + r * Math.cos(angle) * 1.15, glint + r * Math.sin(angle) * .87, r * .145, '#fffada');
  }
  c.restore();
}

function guide(c, game, target, t) {
  const f = game.field;
  if (game.phase !== 'playing') return;
  if (game.near) {
    const { x, y } = onLake(f, game.near);
    ring(c, x, y, f.radius, f.radius, '#fffbc588', 2);
    ring(c, x, y, f.radius, f.radius, gold, 4, game.near.charge);
    return;
  }
  if (target) {
    const p = onLake(f, target), s = onLake(f, game.skater);
    c.save();
    c.beginPath();
    c.moveTo(s.x, s.y);
    c.lineTo(p.x, p.y);
    c.setLineDash([2, 9]);
    c.lineDashOffset = -t * 32;
    c.lineWidth = 2;
    c.strokeStyle = '#cffbffb3';
    c.stroke();
    c.restore();
    ring(c, p.x, p.y, f.radius, f.radius, pearl, 2);
    return;
  }
  if (game.speed > .08 || (game.count && game.count < 5)) return;
  const goal = game.count === 5 ? f.dock :
    game.stars.reduce((a, b) => game.distance(a) < game.distance(b) ? a : b);
  const { x, y } = onLake(f, goal);
  const radius = f.radius * (1.13 + .09 * Math.sin(t * 4));
  c.save();
  c.shadowColor = '#081432';
  c.shadowBlur = 5;
  ring(c, x, y, radius, radius, gold, 2);
  c.translate(x, y - radius - 4);
  c.beginPath();
  c.moveTo(-10, -9);
  c.lineTo(0, 0);
  c.lineTo(10, -9);
  c.strokeStyle = gold;
  c.lineWidth = 4;
  c.stroke();
  c.restore();
}

function catchLabel(c, spark, field, reduced) {
  const size = clamp(field.size, .78, 1.3);
  c.save();
  c.globalAlpha = reduced ? 1 : Math.min(1, (1 - spark.age) * 5);
  c.translate(spark.x, spark.y - (field.radius + 24 * size) - (reduced ? 0 : 16 * spark.age));
  c.scale(size, size);
  c.beginPath();
  c.roundRect(-42, -17, 84, 34, 17);
  c.fillStyle = '#071939ee';
  c.fill();
  c.strokeStyle = gold;
  c.lineWidth = 1.5;
  c.stroke();
  shine(c, -23, 0, 11, gold);
  c.fillStyle = '#fff3ca';
  c.font = '600 19px Lakeside, sans-serif';
  c.textAlign = 'center';
  c.fillText(spark.count + ' / 5', 10, 6);
  c.restore();
}

function constellation(c, game, t) {
  const f = game.field;
  const route = game.count === 5 ? [...game.stars, f.dock] : game.stars;
  c.save();
  for (let i = 1; i < route.length; i++) {
    const lit = game.count === 5 || (route[i].caught && route[i - 1].caught);
    const a = onLake(f, route[i - 1]), b = onLake(f, route[i]);
    c.globalAlpha = (1 - game.churn * .91) * (lit ? .95 : .29);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.setLineDash(lit ? [] : [3, 7]);
    c.lineWidth = lit ? 1.7 : 1;
    c.strokeStyle = lit ? gold : pearl;
    c.stroke();
    if (lit) {
      const u = (t * .44 + i * .3) % 1;
      shine(c, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 6 * f.size, '#ffffee');
    }
  }
  c.restore();
}

function obstacles(c, art, game, t) {
  const f = game.field;
  for (const obstacle of game.obstacles) {
    const { x, y } = onLake(f, obstacle);
    const img = art[obstacle.type];
    const w = img.width * f.size / 3.8, h = img.height * f.size / 3.8;
    const base = obstacle.type === 'reeds' ? .9 : obstacle.type === 'stone' ? .73 : .57;
    const top = y - base * h + Math.sin(t * 1.6 + x) * f.size;
    c.save();
    c.fillStyle = '#00042099';
    c.beginPath();
    c.ellipse(x, y + h * .21, w / 2, h * .32, 0, 0, tau);
    c.fill();
    ring(c, x, y + h * .23, w * .56, h * .34, '#a0deee69');
    c.globalAlpha = .22;
    c.translate(0, top + h * 1.32);
    c.scale(1, -.36);
    c.drawImage(img, x - w / 2, 0, w, h);
    c.restore();
    c.drawImage(img, x - w / 2, top, w, h);
  }
}

function currents(c, game, t) {
  const f = game.field;
  if (!game.basin.current) return;
  c.save();
  for (let i = 0; i < 46; i++) {
    const y = (i * .6723) % 1;
    const velocity = game.current(y);
    const p = onLake(f, { x: (i * .426 + .12 * Math.sin(y * 9 - Math.PI / 2 + t * .38) + 1) % 1, y });
    c.fillStyle = '#c4f6ff55';
    c.fillRect(p.x, p.y, velocity * .45, 1);
    c.fillStyle = '#deffffbc';
    c.fillRect(p.x + velocity * .45, p.y, 2, 1.5);
  }
  c.restore();
}

function moonlight(c, art, game, t) {
  const f = game.field, size = f.size;
  const moon = f.tall ? (game.index === 1 ? .197 : .164) : (game.index === 2 ? .244 : .298);
  c.save();
  c.fillStyle = '#fff1bd';
  for (let j = 0; j < 42; j++) {
    const lantern = j % 2;
    const theta = t * (1.5 + j % 4) + j * 23;
    const x = (lantern ? (f.tall ? .81 : .84) : moon) * f.w;
    const y = f.top + (j / 55 + (lantern ? .12 : -.08)) * f.height;
    const offset = (19 * Math.sin(j * 14) + 4 * Math.sin(theta)) * size;
    c.globalAlpha = (.27 + .26 * Math.cos(theta)) * (1 - j / 42);
    c.fillRect(x + offset, y, (6 + 5 * Math.sin(theta)) * size, size);
  }
  for (let i = 0; i < 18; i++) {
    const offset = .07 + .064 * Math.sin(i * 873) + .012 * Math.cos(t * .41 + i);
    const x = (i % 2 ? 1 - offset : offset) * f.w;
    const y = f.top + (.64 + .33 * Math.sin(i * 2.75) + .035 * Math.sin(t * .63 + i)) * f.height;
    c.globalAlpha = .54 + .43 * Math.sin(i * 127 + t * 1.9);
    fade(c, x, y, art.sun, 13 * size);
    shine(c, x, y, 2.8 * size, '#fff9a7');
  }
  c.restore();
}

function mist(c, fog, art, game, trail, t) {
  const f = game.field;
  const { width, height } = fog.canvas;
  fog.clearRect(0, 0, width, height);
  // Crossfade layers of windblown cloud on a low-resolution alpha surface.
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3);
    const x = (i % 3) * .49 - .45 + .14 * Math.sin(t * .12 + i * 4);
    const y = row * .265 - .085 + .08 * Math.cos(t * .09 + i * 7);
    fog.globalAlpha = game.basin.fog * (.53 + .16 * Math.cos(t * .15 + i));
    fog.drawImage(art.fog, x * width, y * height, width * .89, height * (.55 + row * .11));
  }
  fog.globalCompositeOperation = 'destination-out';
  const factor = width / f.w;
  for (const mark of trail) {
    fog.globalAlpha = clamp(1 - mark.age / 3.4, 0, 1) ** 2;
    fade(fog, mark.x * factor, (mark.y - f.top) * factor, art.hole, mark.r * factor);
  }
  const { x, y } = onLake(f, game.skater);
  fog.globalAlpha = .96;
  fade(fog, x * factor, (y - f.top) * factor, art.hole, Math.max(game.clearRadius, 110 * f.size) * factor);
  fog.globalCompositeOperation = 'source-over';
  c.drawImage(fog.canvas, 0, f.top, f.w, height / factor);
}

function beacon(c, art, game, t) {
  const f = game.field;
  const { x, y } = onLake(f, f.dock);
  const lit = game.count === 5;
  c.save();
  c.globalAlpha = (lit ? .95 : .56) + .05 * Math.sin(t * 5);
  fade(c, f.lantern.x, f.lantern.y, art.sun, (lit ? 102 : 46) * f.size);
  if (lit) {
    fade(c, x, y, art.sun, 94 * f.size);
    for (let i = 0; i < 3; i++) {
      const phase = (i / 3 + t * .48) % 1;
      c.globalAlpha = 1 - phase;
      ring(c, x, y, (38 + phase * 43) * f.size, (14 + phase * 24) * f.size, gold, 2);
    }
    c.globalAlpha = 1;
    shine(c, x, y, 27 * f.size, '#fffcd6');
  }
  c.restore();
}

function ripple(c, wave, size) {
  c.save();
  const reach = wave.large ? 142 : 41;
  const r = (6 + wave.age * reach) * size;
  for (let i = 0; i < (wave.large ? 3 : 2); i++) {
    const radius = r - i * 10 * size;
    if (radius <= 0) continue;
    c.globalAlpha = (1 - wave.age) ** 1.65 * wave.strength;
    ring(c, wave.x, wave.y + 2, radius, radius * .56, '#021137', 2);
    ring(c, wave.x, wave.y, radius, radius * .56, '#bbf6ff', 1.3);
  }
  c.restore();
}

function skater(c, art, game, t, reduced) {
  const f = game.field, s = game.skater;
  const { x, y } = onLake(f, s);
  const size = Math.max(.615, f.size) * (game.phase === 'ready' ? 1.18 : 1);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.rotate(s.heading);
  fade(c, 0, 0, art.ice, 96);
  const stroke = reduced ? 0 : Math.min(1, game.stroke);
  if (!reduced) {
    for (const [fx, fy] of feet(stroke)) {
      const phase = (t * .58 + Math.abs(fx) * .04) % 1;
      c.globalAlpha = .55 * (1 - phase);
      ring(c, fx, fy, 5 + phase * 13, 3 + phase * 9, pearl);
    }
  }
  c.globalAlpha = 1;
  drawStrider(c, stroke, t);
  c.restore();
}

export function makeLakeView(canvas, lake, light, art) {
  const c = canvas.getContext('2d');
  const fog = surface(1);
  art.gold = reflection('#ffcb5c');
  art.blue = reflection('#94ecff');
  art.hole = pool([[0, '#000'], [.48, '#000'], [1, '#0000']]);
  art.ice = pool([[0, '#71eaff96'], [.4, '#37c5ff82'], [1, '#2189dc00']]);
  art.sun = pool([[0, '#fffbe9'], [.12, '#ffdc8cbb'], [.38, '#ffac404d'], [1, '#ffae2300']]);
  let waves = [], trail = [], sparks = [], time = 0;
  let lastTrail = 0;

  function resize(game) {
    const f = game.field;
    const ratio = Math.min(devicePixelRatio, 2, 2200 / Math.max(f.w, f.h));
    canvas.width = Math.round(f.w * ratio);
    canvas.height = Math.round(f.h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    fog.canvas.width = Math.round(f.w * .46);
    fog.canvas.height = Math.round((f.h - f.top) * .46);
    const name = game.basin.art + (f.tall ? '-tall' : '');
    lake.style.backgroundImage = 'url("' + artUrl(name) + '")';
    waves = [];
    trail = [];
    sparks = [];
  }

  function event(game, name, star) {
    const { x, y } = onLake(game.field, star || game.skater);
    if (name === 'star' || name === 'won') sparks.push({ x, y, age: 0, count: game.count });
    if (name === 'stroke' || name === 'bump' || name === 'star') {
      waves.push({ x, y, age: 0, large: true, strength: name === 'stroke' ? game.stroke : .87 });
    }
    if (name !== 'stroke') return;
    const size = Math.max(.615, game.field.size);
    const a = game.skater.heading;
    for (const [fx, fy] of feet(Math.min(1, game.stroke))) {
      waves.push({
        x: x + (fx * Math.cos(a) - fy * Math.sin(a)) * size,
        y: y + (fx * Math.sin(a) + fy * Math.cos(a)) * size,
        age: 0, strength: .84,
      });
    }
  }

  function draw(game, dt, reduced, target) {
    time += dt;
    const t = reduced ? 0 : time;
    const f = game.field;
    c.clearRect(0, 0, f.w, f.h);
    light.style.opacity = ((game.elapsed / game.basin.seconds) ** 3).toFixed(3);
    const { x, y } = onLake(f, game.skater);
    if (game.speed > .09 && time - lastTrail >= .065) {
      trail.push({ x, y, age: 0, r: game.clearRadius });
      lastTrail = time;
    }
    trail = trail.filter(p => (p.age += dt) < 3.4);
    waves = waves.filter(p => (p.age += dt * (p.large ? .86 : 1.43)) < 1);
    sparks = sparks.filter(p => (p.age += dt) < 1);
    moonlight(c, art, game, t);
    currents(c, game, t);
    obstacles(c, art, game, t);
    mist(c, fog, art, game, trail, t);
    constellation(c, game, t);
    beacon(c, art, game, t);
    game.stars.forEach((star, i) => starLight(c, art, game, star, i, t));
    if (!reduced) for (const wave of waves) ripple(c, wave, f.size);
    skater(c, art, game, t, reduced);
    guide(c, game, target, t);
    if (!reduced) {
      for (const spark of sparks) {
        c.globalAlpha = 1 - spark.age;
        const r = 90 * f.size * Math.sqrt(spark.age);
        for (let j = 0; j < 18; j++) {
          shine(c, spark.x + Math.cos(j * 2.4) * r, spark.y + Math.sin(j * 2.4) * r - 36 * spark.age, (5 + j % 6) * f.size, gold);
        }
      }
      c.globalAlpha = 1;
    }
    if (game.phase === 'playing') for (const spark of sparks) catchLabel(c, spark, f, reduced);
  }
  return { resize, draw, event };
}
