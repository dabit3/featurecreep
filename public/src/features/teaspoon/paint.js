import { width, height, along, clamp, LADLE } from './table.js';

const tau = Math.PI * 2;
const blue = '#163e85', red = '#cf351d', gold = '#eb9a11', green = '#138065';
const square = Math.PI / 2;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => 1 - (1 - t) ** 3;

export async function loadArt() {
  const names = ['spoon', 'ladle', 'knife', 'fork', 'compass', 'coffee', 'bowl', 'butter',
    'toast', 'jam', 'berry', 'spill'];
  const art = {};
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    art[name] = img;
  }));
  return art;
}

// Bake two shadow distances in table space so every piece shares one window light.
function model(img, w, h, depth, angle = 0, px = w / 2, py = h / 2) {
  const surface = document.createElement('canvas');
  const extent = Math.ceil(Math.hypot(Math.max(px, w - px), Math.max(py, h - py)) + 3 * depth);
  surface.width = surface.height = extent * 4;
  const c = surface.getContext('2d');
  c.scale(2, 2);
  c.translate(extent, extent);
  c.rotate(angle);
  c.imageSmoothingQuality = 'high';
  for (const [dist, shade] of [[depth, '#4323126e'], [depth * .23, '#311d1499']]) {
    c.shadowColor = shade;
    c.shadowBlur = dist * 1.35;
    c.shadowOffsetX = dist * 1.4;
    c.shadowOffsetY = dist * 1.9;
    c.drawImage(img, -px, -py, w, h);
  }
  return (ctx, x, y, rotation = 0, size = 1) => {
    ctx.save();
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);
    const r = extent * size;
    ctx.drawImage(surface, -r, -r, 2 * r, 2 * r);
    ctx.restore();
  };
}

function line(c, points, color, weight, fill) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (weight) {
    c.lineWidth = weight;
    c.strokeStyle = color;
    c.stroke();
  }
}

function circle(c, x, y, r, fill, stroke, weight = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = weight;
    c.stroke();
  }
}

function embroidery(c) {
  c.save();
  for (const [inset, weight] of [[7, 1.6], [12, 4], [21, 1.6]]) {
    if (inset === 21) c.setLineDash([6, 6]);
    c.beginPath();
    c.roundRect(inset, inset, width - inset * 2, height - inset * 2, 24 - inset / 2);
    c.strokeStyle = '#20519fb8';
    c.lineWidth = weight;
    c.stroke();
  }
  c.restore();
}

function rosette(c, [x, y], safe, t) {
  c.save();
  c.translate(x, y);
  c.rotate(.03);
  const tone = safe ? green : '#b8650b';
  circle(c, 0, 0, 35, safe ? '#8de9bd66' : '#ffe69b88', '#fffdf0', 5);
  c.setLineDash([4, 6]);
  circle(c, 0, 0, 35, null, tone, 2.7);
  c.setLineDash([]);
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = i * tau / 10 - square, r = i % 2 ? 13 : 27;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
  line(c, points, tone, 2.5, safe ? '#6fcd93' : '#ffc328');
  line(c, [[-14, -6], [-5, -7], [0, -19]], '#fff5ae', 3);
  if (safe) rays(c, 0, 0, 40, green, t);
  c.restore();
}

function rays(c, x, y, radius, color, t) {
  c.save();
  c.translate(x, y);
  for (let i = 0; i < 12; i++) {
    const length = 9 + Math.sin(t * 7 + i * 4) * 4;
    line(c, [[radius, 0], [radius + length, 0]], color, i % 2 ? 2 : 4);
    c.rotate(tau / 12);
  }
  c.restore();
}

function needle(c, [x, y], angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.shadowColor = '#471e0e98';
  c.shadowOffsetY = 3;
  c.shadowBlur = 4;
  line(c, [[-58, 0], [0, -11], [60, 0], [0, 11]], '#723519', 2, '#415979');
  c.shadowColor = 'transparent';
  line(c, [[-56, 0], [0, -10], [0, 0]], null, 0, '#d5e7ff');
  line(c, [[0, -11], [60, 0], [0, 11]], '#ab2106', 1.8, '#cd1407');
  line(c, [[0, -11], [60, 0], [0, 0]], null, 0, '#ff4d22');
  line(c, [[6, -9], [40, -3]], '#ff9970', 1);
  circle(c, 0, 0, 9, '#f5ae2b', '#694022', 2);
  circle(c, 0, 0, 5, '#704425', '#ffe7a0', 2);
  c.restore();
}

function crumbs(c, game, t, spill) {
  const { angle, plan } = game;
  const [x, y] = plan.toast;
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4, r = 92 + i ** 2 / 15;
    const d = t ? (t * 27 + i * 14) % 35 : 0;
    const s = r + d;
    const u = x + Math.cos(a) * s + Math.cos(angle) * d + spill * (i * 11 + 145);
    const v = y + Math.sin(a) * s + Math.sin(angle) * d + spill * (i % 3 - 1) * 36;
    if (u < 24 || v < 24 || u > width - 24 || v > height - 24) continue;
    c.globalAlpha = .8 - d / 55;
    circle(c, u, v, 1 + (i % 4) * .5, i % 2 ? '#a35516' : '#dea041', '#8e4519', .5);
  }
  c.globalAlpha = 1;
  if (game.phase !== 'play') return;
  c.save();
  c.translate(...plan.compass);
  c.rotate(angle);
  for (let i = 0; i < 28; i++) {
    const x = (i * 229 + t * 122) % 584 - 292;
    const y = i * 421 % 552 - 276;
    if (Math.abs(x) < 105 && Math.abs(y) < 106) continue;
    c.globalAlpha = Math.min(.23, (292 - Math.abs(x)) / 165);
    line(c, [[x - 12, y], [x + 11, y]], '#ae7943', 1.7);
    line(c, [[x + 5, y - 3], [x + 11, y], [x + 5, y + 3]], '#ae7943', 1.7);
  }
  c.restore();
}

function magnet(c, p, t) {
  const r = p.head + 10;
  const pulse = .5 + .5 * Math.sin(t * 4);
  circle(c, p.x, p.y, r + 6 + pulse * 4, '#f8671715', '#e2491b60', 3);
  circle(c, p.x, p.y, r, '#ffbf2926', '#fffdf0', 7);
  circle(c, p.x, p.y, r, null, red, 4);
}

function track(c, p, active, selected, hint, safe) {
  const tone = p.index === LADLE ? (safe ? green : '#b0630f') : active ? red : blue;
  const offset = !p.head && Math.abs(p.ux * p.dx + p.uy * p.dy) > Math.hypot(p.dx, p.dy) * .88 ? 33 : 0;
  const direction = p.position > .5 ? -1 : 1;
  const distance = Math.hypot(p.dx, p.dy) * (direction < 0 ? p.position : 1 - p.position);
  const start = p.head ? p.head + 7 : offset ? 0 : 22;
  c.save();
  c.translate(p.x, p.y + offset);
  c.rotate(Math.atan2(p.dy * direction, p.dx * direction));
  if (hint || selected) {
    line(c, [[0, 0], [distance, 0]], '#ffca3e80', 20);
    circle(c, distance, 0, 18, '#ffca3e9c', '#a75d14', 2);
  }
  c.globalAlpha = hint || selected || (safe && p.index === LADLE) ? 1 : .8;
  c.setLineDash([5, 8]);
  line(c, [[start, 0], [distance - 3, 0]], tone, 3.4);
  c.setLineDash([]);
  line(c, [[distance - 13, -10], [distance, 0], [distance - 13, 10]], tone, 4.5);
  c.restore();
}

function badge(c, p, active, selected, safe, compact) {
  const [x, y] = along(p, p.head ? p.head + 33 : 0);
  const r = compact ? 22 : 17;
  let tone = active ? red : blue;
  if (p.index === LADLE && !active) tone = safe ? green : '#9d530e';
  circle(c, x + 1, y + 2, r + 2, '#37170e66');
  circle(c, x, y, r, tone, '#fffbea', 3);
  if (selected) circle(c, x, y, r + 5, null, gold, 4);
  c.font = '700 ' + (compact ? 29 : 21) + 'px "Golos Text",sans-serif';
  c.fillStyle = '#fffef9';
  c.fillText(p.index + 1, x, y + .5);
}

function note(c, words, x, y, rotation, from, bend, end, tone) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.font = '34px "Gochi Hand",cursive';
  c.fillStyle = tone;
  c.fillText(words, 0, 0);
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo(...bend, ...end);
  c.strokeStyle = tone;
  c.lineWidth = 3.5;
  c.stroke();
  c.translate(...end);
  c.rotate(Math.atan2(end[1] - bend[1], end[0] - bend[0]));
  line(c, [[-14, -9], [0, 0], [-12, 9]], tone, 3.5);
  c.restore();
}

function berry(c, sprite, game, spill, reduced) {
  const { ball, plan, phase, time } = game;
  const t = phase !== 'won' ? 0 : reduced ? 1 : clamp(time / .54, 0, 1);
  const hop = Math.sin(Math.PI * t);
  const x = mix(ball.x, plan.bowl[0], ease(t)) + spill * 220;
  const y = mix(ball.y, plan.bowl[1], ease(t)) - hop * 36;
  const s = 1 + hop * .28 - t * .26;
  circle(c, x + 4, y + hop * 37 + 6, 22 * s, '#4b220c44');
  sprite(c, x, y, reduced ? 0 : ball.roll + t * 3, s);
  circle(c, x - 8, y - 12, 2.4, '#fbffffcc');
  if (t === 1) rays(c, ...plan.bowl, 87, gold, reduced ? 0 : time);
}

const dishes = [
  ['bowl', 0, 117, 12, .38], ['toast', -.23, 288, -34, 1.15], ['butter', .17, 185, 15, -.87],
  ['coffee', .24, 174, 19, 1.1], ['jam', 0, 279, -33, -1.38],
];

function breakfast(c, models, game, spill, art) {
  const { plan } = game;
  if (spill) {
    c.save();
    c.translate(...plan.coffee);
    c.scale(Math.sign(spill), 1);
    const w = Math.abs(spill) * 327;
    c.drawImage(art.spill, w * -.72, -65, w, 152);
    c.restore();
    for (let i = 0; i < 16; i++) {
      const x = plan.jam[0] + spill * (i * 15 + 23);
      const y = plan.jam[1] + Math.sin(i * 2) * i * 3;
      circle(c, x, y, 2 + i % 5, '#b2150cd9');
    }
  }
  for (const [name, rotation, dx, dy, twist] of dishes) {
    const [x, y] = plan[name];
    const slide = spill > 0 ? Math.min(dx, 913 - x) : Math.min(dx, x - 50);
    models[name](c, x + slide * spill, y + dy * spill, rotation + twist * spill);
  }
}

export function setting(canvas, art) {
  const c = canvas.getContext('2d');
  const models = {
    compass: model(art.compass, 168, 195, 11, 0, 84, 111),
    bowl: model(art.bowl, 164, 164, 15),
    toast: model(art.toast, 180, 180, 10),
    coffee: model(art.coffee, 170, 136, 23, 0, 68),
    butter: model(art.butter, 169, 95, 10),
    berry: model(art.berry, 52, 52, 7),
    jam: model(art.jam, 94, 94, 17),
  };
  let course, pieces, compact;

  function resize() {
    const size = canvas.clientWidth;
    compact = size < 540;
    const scale = clamp(size * devicePixelRatio / width, .65, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.lineJoin = c.lineCap = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
  }

  function paint(game, input, reduced, hint) {
    if (course !== game.course) {
      course = game.course;
      pieces = game.pieces.map(p => {
        const img = art[p.kind];
        return model(img, p.length * img.width / img.height, p.length, 5, p.angle - square, undefined, p.offset);
      });
    }
    const { plan, phase, time, braced, lock } = game;
    const t = reduced ? 0 : time;
    const progress = reduced ? 1 : clamp((time - .1) / .63, 0, 1);
    const side = course === 2 ? -1 : 1;
    const spill = phase !== 'spill' ? 0 : side * (ease(progress) + .09 * Math.sin(progress * tau));
    c.clearRect(0, 0, width, height);
    c.save();
    if (phase === 'spill' && !reduced) c.translate(6 * Math.sin(t * 54) * (1 - progress), 0);
    embroidery(c);
    crumbs(c, game, t, spill);
    rosette(c, plan.star, braced, t);
    breakfast(c, models, game, spill, art);
    for (const p of game.pieces) {
      const { index } = p;
      const drift = index === LADLE ? 0 : spill * (76 + index * 24);
      const selected = index === input.highlight;
      if (phase === 'play') track(c, p, index === lock, selected, index === hint, braced);
      if (index === lock) magnet(c, p, t);
      pieces[index](c, p.x + drift, p.y, drift * .005, input.dragging === index ? 1.05 : 1);
      if (phase === 'play') badge(c, p, index === lock, selected, braced, compact);
    }
    models.compass(c, ...plan.compass);
    needle(c, plan.compass, game.angle);
    berry(c, models.berry, game, spill, reduced);
    if (phase === 'play' && !course && !game.moves) {
      note(c, 'Slide me!', 122, 313, -.14, [0, 20], [5, 69], [73, 70], red);
      note(c, 'Home', 808, 262, -.12, [43, -7], [79, -12], [67, -56], blue);
    }
    if (phase === 'spill' && (time > .57 || reduced)) {
      c.save();
      c.translate(...plan.compass);
      c.rotate(-.1);
      c.font = '71px "Gochi Hand",cursive';
      c.strokeStyle = '#fff7e6';
      c.lineWidth = 11;
      c.strokeText('Oops!', 0, 136);
      c.fillStyle = red;
      c.fillText('Oops!', 0, 136);
      c.restore();
    }
    c.restore();
  }
  return { resize, paint };
}
