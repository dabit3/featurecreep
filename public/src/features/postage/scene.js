import { buffer, Globe, join, R, ringAt, road, seam } from './globe.js';
import { offset } from './delivery.js';

const PI = Math.PI;
const side = 952;
const rim = 413;
const stripeY = [151, -12, -176];
const brass = ['#7b4523', '#f8ca6d', '#fff4be', '#be7132', '#ebbf67', '#804123'];
const green = '#008d66';
const caps = [['village', 'beacon'], ['forest', 'summit'], ['office', 'canal']];

export async function loadArt() {
  const art = {};
  const names = ['carrier', 'postbox', 'plane', 'cloud', 'boat', 'light', 'trees',
    'coast', 'hill', 'alps', 'winter', 'dusk', 'stamp1', 'stamp2', 'stamp3', ...caps.flat()];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function circle(x, y, radius) {
  const path = new Path2D();
  path.arc(x, y, radius, 0, 2 * PI);
  return path;
}

function line(c, path, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(path);
}

function gradient(c, x, y, dx, dy, colors) {
  const paint = c.createLinearGradient(x, y, dx, dy);
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
  return paint;
}

function draw(c, img, x, y, w, h = w * img.height / img.width) {
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}

function shade(c, x, y, w, h, alpha = .72) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(30, 12, 4, ' + alpha + ')');
  shadow.addColorStop(1, 'rgba(30, 12, 4, 0)');
  c.fillStyle = shadow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function star(c, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = color;
  c.fill(new Path2D('M0 -1 Q.07 -.08 .8 0 Q.07 .08 0 1 Q-.07 .08 -.8 0 Q-.07 -.08 0 -1'));
  c.restore();
}

function bezel(c) {
  const edge = circle(0, 0, rim);
  c.fillStyle = '#562f14';
  c.shadowColor = '#371605aa';
  c.shadowBlur = 22;
  c.shadowOffsetX = 12;
  c.shadowOffsetY = 20;
  c.fill(edge);
  c.shadowColor = 'transparent';
  line(c, edge, '#47240f', 22);
  line(c, edge, gradient(c, -240, -340, 250, 360, brass), 18);
  line(c, circle(0, 0, rim + 7), '#fff5c17d', 2);
  line(c, circle(0, 0, rim - 5), '#704022', 2);
  c.setLineDash([2, 8]);
  line(c, edge, '#8a5329', 7);
  c.setLineDash([]);
  for (let i = 0; i < 12; i++) {
    const x = rim * Math.cos(i * PI / 6);
    const y = rim * Math.sin(i * PI / 6);
    const screw = circle(x, y, 6);
    c.fillStyle = gradient(c, x, y - 6, x, y + 6, brass);
    c.fill(screw);
    line(c, screw, '#693912', 1.5);
    const slot = new Path2D();
    slot.moveTo(x - 3, y + 3);
    slot.lineTo(x + 3, y - 3);
    line(c, slot, '#562d16', 2);
  }
  for (const [x, y, size] of [[-395, -299, 22], [397, -260, 18], [321, 348, 19], [-307, 357, 13]]) {
    star(c, x, y, size, '#b37e36');
  }
}

// Wrap the painted hilltops around the ends of the mechanism.
function shore(c, image, y, w, h, curve) {
  const count = 180;
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const offset = curve * (u * 2 - 1) ** 2;
    c.drawImage(image, u * image.width, 0, image.width / count, image.height,
      (u - .5) * w, y + offset - h, w / count + 1, h);
  }
}

function islands(c, art, index) {
  const [south, north] = caps[index];
  c.save();
  c.clip(circle(0, 0, R));
  shade(c, 4, -269, 390, 55, .62);
  shore(c, art[north], -244, 633, 142, -19);
  shade(c, -2, 331, 305, 82, .63);
  shore(c, art[south], 352, 607, 132, -65);
  if (!index) {
    draw(c, art.light, -230, -318, 80);
    draw(c, art.trees, 127, 288, 35);
  }
  draw(c, art.boat, 68, 369, 49);
  c.restore();
}

function brassRails(c) {
  for (let i = 0; i < 4; i++) {
    const rail = seam(i);
    line(c, rail, '#061e28ac', 16);
    line(c, rail, '#643a21', 11);
    line(c, rail, gradient(c, -R, 0, R, 0, brass), 7);
    c.save();
    c.translate(0, -3);
    line(c, rail, '#fff4bf', 2);
    c.restore();
  }
}

function stonePattern(c) {
  const tile = buffer(60, 48);
  tile.fillStyle = '#a47749';
  tile.fillRect(0, 0, 60, 48);
  const stone = ['#f5d89d', '#f8e6b5', '#efce93', '#ffebc1', '#e6c488'];
  for (let y = 0; y < 4; y++) {
    for (let x = -1; x < 3; x++) {
      const l = 20 * x + y % 2 * 10;
      tile.fillStyle = stone[(x + 1 + y * 3) % stone.length];
      tile.beginPath();
      tile.roundRect(l + .5, y * 12 + 1, 19, 10, 2);
      tile.fill();
      tile.fillStyle = '#fff4d6';
      tile.fillRect(l + 2, y * 12 + 1, 15, 2);
    }
  }
  return c.createPattern(tile.canvas, 'repeat');
}

function lane(route, i, angle) {
  const path = new Path2D();
  let depth = 0;
  for (let j = 0; j <= 36; j++) {
    const p = road(route, i, j / 36, angle);
    if (p.depth < 0) continue;
    path.lineTo(p.x, p.y);
    depth = Math.max(depth, p.depth);
  }
  return { path, depth };
}

function bridge(c, game, i, angle, pattern, ready) {
  for (const a of [angle, angle - Math.sign(angle || 1) * PI]) {
    const { path, depth } = lane(game.route, i, a);
    if (!depth) continue;
    const w = Math.sqrt(depth);
    c.save();
    c.globalAlpha = Math.min(1, w * 2.8);
    c.translate(2, 6);
    line(c, path, '#28150abf', 71 * w);
    c.translate(-2, -6);
    line(c, path, '#592f18', 70 * w);
    line(c, path, ready ? '#00c887' : '#e4a342', 63 * w);
    line(c, path, ready ? '#aeffcd' : '#ffeda5', 56 * w);
    line(c, path, '#81502c', 49 * w);
    // Move the cobblestone joints along with the road.
    const mid = road(game.route, i, .5, a);
    pattern.setTransform(new DOMMatrix().translate(mid.x, mid.y).scale(w, 1));
    line(c, path, pattern, 42 * w);
    c.restore();
  }
}

function socket(c, point, lit) {
  const { x, y } = point;
  const path = circle(x, y, 19);
  c.fillStyle = lit ? '#44ef9a' : '#513119';
  c.fill(path);
  line(c, path, '#422414', 7);
  line(c, path, gradient(c, x, y - 20, x, y + 20, brass), 5);
  c.fillStyle = lit ? '#fffdda' : '#ffd177';
  c.fill(circle(x, y, 8));
}

function gate(c, i, state, active) {
  const y = stripeY[i];
  const x = Math.sqrt((R - 5) ** 2 - y ** 2);
  const lit = state === 'ready' || state === 'pinned';
  const fill = lit ? green : state === 'miss' ? '#b12e19' : active ? '#ac431c' : '#143f51';
  const medallion = circle(x, y, 39);
  shade(c, x + 6, y + 8, 57, 52);
  c.fillStyle = fill;
  c.fill(medallion);
  line(c, medallion, '#442210', 10);
  line(c, medallion, gradient(c, x, y - 40, x, y + 40, brass), 7);
  if (active || lit) line(c, circle(x, y, 46), lit ? '#adffd3' : '#fff9d5', 4);
  c.font = '800 48px "National Park", sans-serif';
  c.textAlign = 'center';
  c.fillStyle = '#fff9dc';
  if (state === 'pinned') {
    const tick = new Path2D();
    tick.moveTo(x - 17, y);
    tick.lineTo(x - 5, y + 13);
    tick.lineTo(x + 19, y - 14);
    line(c, tick, '#fff9dc', 8);
  } else c.fillText(state === 'miss' ? '×' : i + 1, x, y + 16);
}

function postmark(c, text, color) {
  c.save();
  c.rotate(-.23);
  c.globalAlpha = .88;
  c.lineJoin = 'round';
  line(c, circle(0, 0, 55), color, 4);
  line(c, circle(0, 0, 47), color, 2);
  for (const dy of [-16, 0, 16]) {
    const wave = new Path2D();
    wave.moveTo(47, dy);
    wave.bezierCurveTo(84, dy - 19, 88, dy + 17, 126, dy - 6);
    line(c, wave, color, 3);
  }
  c.fillStyle = '#fff2cc';
  c.fillRect(-61, -15, 122, 30);
  c.strokeStyle = color;
  c.lineWidth = 3;
  c.strokeRect(-61, -15, 122, 30);
  c.fillStyle = color;
  c.textAlign = 'center';
  c.font = '400 21px "Special Elite", monospace';
  c.fillText(text, 0, 9, 111);
  star(c, 0, -31, 11, color);
  star(c, 0, 31, 11, color);
  c.restore();
}

function pin(c, art, i, stamp, age) {
  c.save();
  c.translate(-243, stripeY[i] + 5);
  c.rotate([-.14, .05, -.08][i]);
  const scale = 1 + .52 * Math.max(0, 1 - age / .14) ** 2;
  c.scale(scale, scale);
  shade(c, 5, 9, 135, 84);
  draw(c, art['stamp' + (i + 1)], 0, 0, 143);
  if (age > .09) {
    c.translate(42, 8);
    postmark(c, stamp.ok ? stamp.perfect ? 'PERFECT' : 'PINNED' : 'MISSED', stamp.ok ? '#082d42' : '#9c1208');
  }
  if (stamp.ok && age < .68) {
    const t = age / .68;
    for (let j = 0; j < 10; j++) {
      const d = 80 + t * 90;
      star(c, Math.cos(j * 2.4) * d, Math.sin(j * 2.4) * d, (1 - t) * 21, '#fff1a3');
    }
  }
  c.restore();
}

function peel(c, art, { i }, age) {
  if (age > .7) return;
  c.save();
  c.translate(-243, stripeY[i] + 5);
  if (age < .33) {
    const t = age / .33;
    c.save();
    c.translate(90 * t * t, -98 * t);
    c.rotate(.55 * t);
    c.scale(1 - t, Math.cos(PI * t));
    draw(c, art['stamp' + (i + 1)], 0, 0, 143);
    c.restore();
  }
  c.globalAlpha = Math.min(1, (.7 - age) * 4);
  c.font = '800 48px "National Park", sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 9;
  c.strokeStyle = '#fff6d8';
  c.fillStyle = '#a72518';
  c.strokeText('−2s', 0, 12 - age * 80);
  c.fillText('−2s', 0, 12 - age * 80);
  c.restore();
}

function postbox(c, art, game, goal, after) {
  const open = Math.floor(8 * (1 - game.time / game.route.limit));
  const frame = game.result ? Math.min(11, open + Math.floor(after * 38)) : open;
  const x = goal.x + 10;
  const y = goal.y + 3;
  shade(c, x + 6, y - 5, 88, 27);
  c.drawImage(art.postbox, frame % 4 * 320, Math.floor(frame / 4) * 320, 320, 320,
    x - 82, y - 164, 164, 164);
}

function courier(c, art, game, time, title) {
  const i = Math.min(2, Math.floor(game.progress));
  const { x, y } = road(game.route, i, game.progress - i);
  const start = Math.max(0, 1 - game.progress * 4);
  const end = Math.max(0, game.progress * 4 - 11);
  const dir = game.route.joins[i + 1] > game.route.joins[i] ? 1 : -1;
  // Stand alongside the box rather than covering its opening.
  const px = x - dir * (22 * start + 100 * end);
  const py = y + 64 * start + 39 * end;
  const size = (title ? 196 : 153 + 18 * start) - 16 * end;
  const frame = game.speed && !game.toss ? 1 + Math.floor(game.progress * 19) % 8 : 0;
  if (game.connected === 3) {
    const goal = join(game.route, 3);
    const dock = new Path2D();
    dock.ellipse(goal.x - dir * 99, goal.y + 39, 58, 21, 0, 0, 2 * PI);
    c.fillStyle = gradient(c, 0, goal.y + 18, 0, goal.y + 60, brass);
    c.fill(dock);
    line(c, dock, '#5d331b', 5);
  }
  shade(c, px + 6, py, size * .41, size * .11);
  c.save();
  c.translate(px, py);
  c.scale(dir * size / 240, size / 240);
  c.translate(-120, -236);
  if (game.toss) c.clip(new Path2D('M0 0H168V118L182 125V131L176 135V147H164V240H0Z'));
  c.drawImage(art.carrier, frame % 3 * 240, Math.floor(frame / 3) * 240, 240, 240,
    0, frame ? 0 : -2 + Math.sin(3 * time) * 2, 240, 240);
  c.restore();
  if (game.toss > 0 && game.toss < 1) {
    const t = game.toss;
    const k = 1 - .55 * t;
    c.save();
    c.translate(x - dir * 55 * (1 - t), y - 25 - 57 * t - Math.sin(t * PI) * 86);
    c.rotate(-.2 + .6 * Math.sin(t * PI));
    c.drawImage(art.carrier, 167, 96, 65, 54, -33 * k, -27 * k, 65 * k, 54 * k);
    c.restore();
  }
}

function flight(c, art, time) {
  c.save();
  c.translate(-343 + 13 * Math.sin(.61 * time), -318 + 7 * Math.cos(time));
  c.rotate(.03 * Math.sin(time));
  draw(c, art.plane, 0, 0, 190);
  c.restore();
  draw(c, art.cloud, 336 - 18 * Math.sin(.36 * time), -275, 158);
  draw(c, art.cloud, -360 + 16 * Math.sin(.34 * time), 255, 146);
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.art = art;
    this.c = canvas.getContext('2d');
    this.stone = stonePattern(this.c);
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }

  layout(index) {
    const size = Math.min(1240, Math.ceil(this.canvas.clientWidth * Math.max(1.25, devicePixelRatio)));
    if (this.index === index && this.canvas.width === size) return;
    this.index = index;
    this.canvas.width = this.canvas.height = size;
    this.globe = new Globe(this.art, index, Math.min(850, Math.ceil(size * .84)));
    const layer = paint => {
      const c = buffer(size);
      c.scale(size / side, size / side);
      c.translate(side / 2, side / 2);
      paint(c);
      return c.canvas;
    };
    this.base = layer(bezel);
    this.overlay = layer(c => {
      islands(c, this.art, index);
      brassRails(c);
      draw(c, this.globe.light.canvas, 0, 0, R * 2);
    });
    this.c.scale(size / side, size / side);
    this.c.translate(side / 2, side / 2);
    this.c.lineJoin = 'round';
  }

  hit(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - .5) * side;
    const y = ((event.clientY - rect.top) / rect.height - .5) * side;
    for (let i = 0; i < stripeY.length; i++) {
      const gy = stripeY[i];
      if (Math.hypot(x - Math.sqrt((R - 5) ** 2 - gy ** 2), y - gy) < 59) return i;
    }
    return ringAt(x, y);
  }

  paint(game, title, clock, after) {
    const c = this.c;
    const still = this.motion.matches;
    const time = still ? 0 : clock;
    const angles = game.rings.map((r, i) => {
      if (title) return [-.36, .44, -.19][i] + time * [.17, -.094, .124][i];
      if (still || !r.stamp?.ok) return r.angle;
      const settle = Math.max(0, 1 - (game.elapsed - r.stamp.at) / .12);
      return r.angle + r.stamp.error * settle ** 2;
    });
    const { route } = game;
    c.clearRect(-side / 2, -side / 2, side, side);
    draw(c, this.base, 0, 0, side);
    this.globe.draw(c, angles);
    c.save();
    c.clip(circle(0, 0, R));
    if (!title && game.next >= 0) {
      const { path } = lane(route, game.next, 0);
      c.setLineDash([13, 11]);
      line(c, path, '#432f21c4', 16);
      line(c, path, '#fff8b5', 9);
      c.setLineDash([]);
    }
    game.rings.forEach((ring, i) => {
      bridge(c, game, i, offset(angles[i]), this.stone, !title && game.aligns(i));
    });
    c.restore();
    draw(c, this.overlay, 0, 0, side);
    for (let i = 0; i < 4; i++) {
      const lit = !title && ((i < 3 && game.aligns(i)) || (i > 0 && game.aligns(i - 1)));
      socket(c, join(route, i), lit);
    }
    postbox(c, this.art, game, join(route, 3), still ? 1 : after);
    if (!title) {
      game.rings.forEach(({ stamp }, i) => {
        if (stamp) pin(c, this.art, i, stamp, still ? 1 : game.elapsed - stamp.at);
        gate(c, i, game.state(i), game.next === i);
      });
      if (!still && game.peeled) peel(c, this.art, game.peeled, game.elapsed - game.peeled.at);
    }
    courier(c, this.art, game, time, title);
    flight(c, this.art, time);
    if (game.result) {
      const won = game.result === 'delivered';
      c.save();
      c.translate(84, 61);
      const scale = 2.15 + (still ? 0 : Math.max(0, 1 - after / .22) ** 2);
      c.scale(scale, scale);
      postmark(c, won ? 'DELIVERED' : 'CLOSED', won ? '#083e52' : '#9d2312');
      c.restore();
      if (won && !still && after < 2.2) {
        for (let i = 0; i < 52; i++) {
          const t = after * .8;
          const angle = i * 2.4;
          const r = (i % 7 * 69 + 120) * t;
          star(c, Math.cos(angle) * r, Math.sin(angle) * r - 445 * t + 464 * t * t,
            15 + i % 3 * 5, i % 2 ? '#fff6bf' : '#ffcf54');
        }
      }
    }
  }
}
