import { BERRIES, CLOSE, MINUTE, RAIL, arm, onHand } from './flight.js';

const TAU = 2 * Math.PI;
const clamp = n => Math.min(1, Math.max(n, 0));

export async function loadArt() {
  const files = ['bee.webp', 'wing.webp', 'berry1.webp', 'berry2.webp', 'berry3.webp', 'hour.svg', 'minute.svg'];
  const art = {};
  await Promise.all(files.map(async file => {
    const img = new Image();
    img.src = new URL('./art/' + file, import.meta.url);
    await img.decode();
    art[file.split('.')[0]] = img;
  }));
  art.metalwork = metalwork(art);
  return art;
}

function circle(ctx, x, y, r, paint) {
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function light(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#fffada';
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    ctx.quadraticCurveTo(x, y, x + r * dx, y + r * dy);
  }
  ctx.fill();
  ctx.restore();
}

function metal(ctx, r, stops) {
  const gradient = ctx.createRadialGradient(-.36 * r, -.48 * r, 0, 0, 0, r);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  circle(ctx, 0, 0, r, gradient);
}

const brass = [[0, '#ffffce'], [.25, '#ffe558'], [.58, '#b6650f'], [.85, '#69300e'], [1, '#ffd97f']];
const ruby = [[0, '#ffe5bc'], [.18, '#ff6151'], [.58, '#b10c18'], [.82, '#700716'], [1, '#d93725']];

function shadow(ctx, radius, height) {
  ctx.shadowColor = '#44150199';
  ctx.shadowOffsetX = radius * height * .6;
  ctx.shadowOffsetY = radius * height;
  ctx.shadowBlur = radius * height * .88;
}

// Rasterize the sockets, engraved hands and soft shadows once, not on every tick.
function metalwork(art) {
  function plate(width, top, bottom, depth, draw) {
    const pixels = 960;
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(width * pixels);
    layer.height = Math.ceil((top + bottom) * pixels);
    const ctx = layer.getContext('2d');
    ctx.setTransform(pixels, 0, 0, pixels, layer.width / 2, top * pixels);
    shadow(ctx, pixels, depth);
    draw(ctx);
    return target => target.drawImage(layer, -width / 2, -top, width, top + bottom);
  }
  const hour = plate(.28, .57, .23, .015, ctx => ctx.drawImage(art.hour, -.1, -.53, .2, .7));
  const minute = plate(.34, .94, .35, .027, ctx => {
    ctx.drawImage(art.minute, -.096, -.88, .192, 1.13);
    ctx.shadowColor = 'transparent';
    for (let row = 0; row < BERRIES / 2; row++) {
      const y = -arm(row);
      ctx.fillStyle = '#7f410e';
      ctx.fillRect(-RAIL, y - .01, 2 * RAIL, .02);
      ctx.fillStyle = '#fcc456';
      ctx.fillRect(-RAIL, y - .01, 2 * RAIL, .008);
      for (const x of [-RAIL, RAIL]) {
        circle(ctx, x, y, .024, '#733309');
        circle(ctx, x, y, .019, '#ecb34b');
        circle(ctx, x, y, .01, '#602609');
      }
    }
  });
  const fruit = [0, 1, 2].map(slot => plate(.26, .13, .16, .024, ctx => {
    berry(ctx, art, slot, 0, 0, .146 + .004 * slot, 0);
  }));
  return { hour, minute, fruit };
}

function berry(ctx, art, slot, x, y, size, tilt) {
  const img = art['berry' + (1 + slot % 3)];
  const w = size * img.width / img.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.drawImage(img, -w / 2, -size / 2, w, size);
  ctx.restore();
}

function hands(ctx, art, g, radius, home, reduced) {
  const time = g.hand;
  const angle = time * MINUTE;
  const motion = g.motion;
  const swinging = motion && !reduced ? (g.minutes - g.hand) * .045 : 0;
  ctx.save();
  ctx.rotate((5 + time / 60) * Math.PI / 6);
  art.metalwork.hour(ctx);
  ctx.restore();

  // Where the next tooth will catch, engraved just inside the brass rim.
  const next = !home && !g.result && g.nearest();
  if (next) {
    const end = Math.min(CLOSE, g.minutes + next.cost) * MINUTE;
    const outer = .826;
    ctx.save();
    ctx.rotate(-Math.PI / 2);
    ctx.strokeStyle = '#bd172b';
    ctx.lineWidth = .014;
    ctx.setLineDash([.012, .014]);
    ctx.beginPath();
    ctx.arc(0, 0, outer, g.minutes * MINUTE, end);
    ctx.stroke();
    ctx.rotate(end);
    ctx.beginPath();
    ctx.moveTo(.79, 0);
    ctx.lineTo(.851, -.024);
    ctx.lineTo(.851, .024);
    ctx.closePath();
    ctx.fillStyle = '#aa1025';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(angle);
  art.metalwork.minute(ctx);
  ctx.restore();
  ctx.save();
  shadow(ctx, radius, .023);
  circle(ctx, 0, 0, .097, '#582305');
  ctx.shadowColor = 'transparent';
  metal(ctx, .094, brass);
  circle(ctx, 0, 0, .067, '#582006');
  metal(ctx, .064, brass);
  metal(ctx, .042, ruby);
  ctx.restore();

  for (const fruit of g.fruit) {
    const { slot } = fruit;
    const lean = (slot % 2 ? .15 : -.13) + .05 * Math.cos(slot * 2);
    let { x, y } = fruit;
    let t = 1;
    if (motion?.type === 'drop' && motion.slot === slot && !reduced) {
      t = clamp(motion.age / .22);
      x += (motion.origin.x - x) * (1 - t);
      y += (motion.origin.y - y) * (1 - t) - .29 * Math.sin(t * Math.PI);
    }
    ctx.save();
    ctx.translate(x, y);
    if (next && next.slot === slot && !g.falling) {
      ctx.strokeStyle = '#fff6bf';
      ctx.lineWidth = .009;
      ctx.beginPath();
      ctx.arc(0, 0, .076, 0, TAU);
      ctx.stroke();
    }
    ctx.rotate(lean + swinging);
    if (t < 1) {
      const lift = 1 + .55 * Math.sin(t * Math.PI);
      ctx.scale(lift, lift);
    }
    art.metalwork.fruit[slot % 3](ctx);
    ctx.restore();
  }
}

function courier(ctx, art, g, radius, time, home, reduced) {
  const b = g.bee;
  const speed = Math.hypot(b.vx, b.vy);
  const w = home ? .46 : .197;
  const h = w * art.bee.height / art.bee.width;
  const flutter = reduced ? 0 : Math.sin(time * (g.falling ? 9 : 72));
  const bob = reduced ? 0 : Math.sin(time * 4) * w * .057;
  ctx.save();
  if (home) ctx.translate(-.68 + Math.sin(time * 1.65) * .045, .34 + bob);
  else ctx.translate(b.x, b.y + bob);
  ctx.scale(b.facing, 1);
  if (!reduced) ctx.rotate(g.falling ? .47 : Math.min(.38, b.vy * .12) + Math.sin(3 * time) * .04);
  const ww = w * .66;
  const wh = ww * art.wing.height / art.wing.width;
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.translate(w * (i ? -.12 : -.04), -h * .2);
    ctx.rotate(.33 - i * .44 + flutter * .46);
    ctx.globalAlpha = .9;
    ctx.drawImage(art.wing, -ww, -wh, ww, wh);
    ctx.restore();
  }
  shadow(ctx, radius, home ? .067 : .035);
  ctx.scale(1 + speed * .025, 1 - speed * .024);
  ctx.drawImage(art.bee, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function feedback(ctx, art, g, radius, reduced) {
  const m = g.motion;
  if (!m || m.age > .84) return;
  const drop = m.type === 'drop';
  const t = m.age / .84;
  const { x, y } = m.origin;
  ctx.save();
  if (!reduced) {
    if (!drop && m.age < .28) {
      const u = m.age / .28;
      berry(ctx, art, m.slot, x + (g.bee.x - x) * u, y - .21 * Math.sin(Math.PI * u) +
        (g.bee.y - y) * u, .195 * (1 - u), u * 3);
    }
    const p = drop ? onHand(m.slot, g.hand) : m.origin;
    const q = clamp((m.age - (drop ? .22 : 0)) / .54);
    for (let i = 0; i < 14; i++) {
      const a = 2.4 * i;
      const d = .045 + Math.sqrt(q) * (.13 + i * .011);
      const px = p.x + Math.cos(a) * d;
      const py = p.y + Math.sin(a) * d + q * q * .16;
      circle(ctx, px, py, .012 * (1 - q), i % 2 ? '#d0222a' : '#eb981a');
      if (i % 3 === 0) light(ctx, px, py, .043 * (1 - q), 1 - q);
    }
  }
  ctx.globalAlpha = clamp((1 - t) * 5);
  ctx.translate(Math.min(.72, Math.max(-.72, x)), Math.max(-.88, y - .16 - (reduced ? 0 : .19 * t)));
  const size = Math.max(15, radius * .084);
  ctx.scale(1 / radius, 1 / radius);
  ctx.font = size + 'px Calistoga, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * .2;
  ctx.strokeStyle = '#fffbde';
  ctx.fillStyle = drop ? '#075847' : '#a00c22';
  const label = (drop ? '−' : '+') + Math.abs(m.delta) + ' min';
  ctx.strokeText(label, 0, 0);
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export class Dial {
  trail = [];
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.art = art;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.resize();
    new ResizeObserver(() => {
      this.resize();
      if (this.last) this.draw(...this.last);
    }).observe(canvas);
  }

  resize() {
    const width = this.canvas.clientWidth;
    if (!width) return;
    const pixels = Math.min(2000, Math.round(width * Math.min(devicePixelRatio, 2)));
    if (this.canvas.width !== pixels || this.canvas.height !== pixels) {
      this.canvas.width = this.canvas.height = pixels;
      this.ctx.imageSmoothingQuality = 'medium';
    }
    this.radius = pixels / 2.4;
  }

  draw(game, elapsed, home) {
    this.last = [game, elapsed, home];
    const { ctx, art, radius } = this;
    const reduced = this.reduced.matches;
    const time = reduced ? 0 : elapsed;
    const half = this.canvas.width / 2;
    ctx.setTransform(radius, 0, 0, radius, half, half);
    ctx.clearRect(-1.21, -1.21, 2.42, 2.42);
    if (!reduced) {
      // Sunlit flour just in front of the case, drifting up the warm side of the shop.
      for (let i = 0; i < 42; i++) {
        const x = (i * .618 % 1) * 2.3 - 1.15 + Math.cos(time * .53 + i) * .034;
        const y = 1.16 - (i * .371 + time * (.024 + i % 4 * .009)) % 2.32;
        if (x * x + y * y < .77) continue;
        ctx.globalAlpha = .4 + .32 * Math.cos(time * 1.8 + i);
        circle(ctx, x, y, .0023 + i % 5 * .001, '#fff3ba');
      }
      ctx.globalAlpha = 1;
    }
    hands(ctx, art, game, radius, home, reduced);
    if (!reduced) {
      const b = game.bee;
      if (home || elapsed - this.trail.at(-1)?.t > .4) this.trail.length = 0;
      if (!home && Math.hypot(b.vx, b.vy) > .18) this.trail.push({ x: b.x, y: b.y, t: elapsed });
      while (this.trail.length && elapsed - this.trail[0].t > .27) this.trail.shift();
      for (const dot of this.trail) {
        const strength = 1 - (elapsed - dot.t) / .27;
        circle(ctx, dot.x, dot.y, .026 * strength, '#ffbe3555');
        light(ctx, dot.x, dot.y, .034 * strength, strength);
      }
      for (let i = 0; i < 5; i++) {
        const phase = time * 1.8 + i * 7;
        const a = TAU * i / 5 + .47;
        light(ctx, .943 * Math.sin(a), -.943 * Math.cos(a), .08, Math.max(0, Math.sin(phase)) ** 18);
      }
    }
    courier(ctx, art, game, radius, time, home, reduced);
    if (!home) feedback(ctx, art, game, radius, reduced);
  }
}
