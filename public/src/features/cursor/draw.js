import { dockRadius } from './courses.js';
import { HEIGHT, STAR_RADIUS, STAR_TILT, TAU, WIDTH, clamp, mineAt, nearest } from './geometry.js';
import { circle, engrave, glow, line } from './plate.js';

const cyan = '#81f9ed', gold = '#ffd064', red = '#ff775e';

async function load(name) {
  const img = new Image();
  img.src = new URL('./art/' + name, import.meta.url);
  await img.decode();
  return img;
}

// Rasterize the faceted SVGs once instead of repainting their gradients
// at each new angle. Keep enough detail for the high-DPI glass.
async function sprite(name) {
  const image = await load(name);
  const bitmap = document.createElement('canvas');
  bitmap.width = bitmap.height = 192;
  bitmap.getContext('2d').drawImage(image, 0, 0, 192, 192);
  return bitmap;
}

function path(c, poly) {
  c.beginPath();
  c.moveTo(poly[0].x, poly[0].y);
  for (const p of poly.slice(1)) c.lineTo(p.x, p.y);
  c.closePath();
}

function arrow(c, body, danger) {
  const [tip, , , tail] = body;
  const s = tail.y - tip.y;
  c.save();
  path(c, body);
  c.shadowColor = '#000e';
  c.shadowOffsetY = 3;
  c.shadowBlur = 5;
  c.fillStyle = '#fff';
  c.fill();
  c.shadowColor = 'transparent';
  // Keep the dark keyline wholly inside the colliding outline.
  c.clip();
  c.lineWidth = Math.max(5, s * .115);
  c.strokeStyle = '#02070c';
  c.stroke();
  c.lineWidth = Math.max(1.65, s * .035);
  c.strokeStyle = danger ? red : '#fff';
  c.stroke();
  c.restore();
}

function chunk(c, { poly, risky }) {
  const ink = risky ? '#ff876c' : '#7fdedc';
  c.save();
  path(c, poly);
  c.fillStyle = risky ? '#782e28' : '#24535f';
  c.fill();
  c.clip();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  const { x, y } = poly[0];
  for (let i = -140; i < 135; i += 7) {
    line(c, [[x - 30, y + i], [x + 145, y + i - 90]], ink + 'ac', 2);
  }
  c.restore();
}

function star(c, sprite, x, y, pulse, hint) {
  const r = STAR_RADIUS;
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, 49 + pulse * 4, '#ffbd25a0', '#ff970400');
  if (hint) {
    for (let i = 0; i < 4; i++) {
      c.rotate(TAU / 4);
      const a = 30 + pulse * 3;
      line(c, [[a - 14, a], [a, a], [a, a - 14]], gold, 3);
    }
  }
  c.rotate(STAR_TILT);
  c.drawImage(sprite, -r, -r, r * 2, r * 2);
  c.restore();
}

function mine(c, sprite, m, time, pulse, spinning) {
  const { x, y } = mineAt(m, time), { r } = m;
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, r * 1.95, '#fc3b1aab', '#f8321500');
  if (spinning) c.rotate(m.speed * time * 1.5);
  c.drawImage(sprite, -r, -r, r * 2, r * 2);
  glow(c, 0, 0, r * .6, 'rgba(255,182,97,' + (.22 + pulse * .17) + ')', '#ff330000');
  c.restore();
}

function dock(c, tip, pulse, first) {
  const r = dockRadius;
  c.save();
  c.translate(tip.x, tip.y);
  glow(c, 0, 0, r * 1.8, '#07cecd5c', '#06bdc700');
  if (first) {
    c.font = '800 19px "GC Mono", monospace';
    c.textAlign = 'center';
    c.fillStyle = cyan;
    c.fillText('START', 0, 72);
  }
  circle(c, 0, 0, r + pulse * 2, null, '#6fffea47', 1.5);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    c.beginPath();
    c.arc(0, 0, r, .32, 1.25);
    c.strokeStyle = cyan;
    c.lineWidth = 3;
    c.stroke();
    line(c, [[r - 5, 0], [r + 7, 0]], cyan, 2);
  }
  c.restore();
}

function impact(c, point, duration) {
  c.save();
  c.translate(point.x, point.y);
  glow(c, 0, 0, 66, '#ff6446bb', '#ff200000');
  const r = 31 + 20 * (1 - duration);
  circle(c, 0, 0, r, null, red, 2);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    line(c, [[r - 8, 0], [r + 13, 0]], '#fff', 2.4);
  }
  circle(c, 0, 0, 9, '#0b131a', '#fff', 2.5);
  circle(c, 0, 0, 3.4, '#fff');
  c.restore();
}

function burst(c, origin, ink, progress, count) {
  if (progress >= 1) return;
  c.save();
  c.translate(origin.x, origin.y);
  c.globalAlpha = 1 - progress;
  circle(c, 0, 0, 18 + progress * 46, null, ink, 2);
  for (let i = 0; i < count; i++) {
    c.rotate(TAU / count);
    const r = 12 + progress * (i % 2 ? 47 : 75);
    line(c, [[r, 0], [r + 13 - progress * 10, 0]], ink, 3);
  }
  c.restore();
}

// If a drag starts on the arrow itself, keep a magnified copy visible
// in the opposite corner. Sampling the plate preserves the true clearances.
function loupe(view, body, danger) {
  const { ctx: c, ratio, sx, sy } = view;
  const { width, height } = c.canvas;
  const tip = view.orient(body[0]), s = body[3].y - body[0].y;
  const x = (tip.x + s * .4) * sx, y = (tip.y + s * .45) * sy;
  const diameter = Math.max(105, s * 1.55) * sx;
  const r = Math.min(53 * ratio, width * .16, height * .2);
  const inset = r + 10 * ratio;
  const u = x > width / 2 ? inset : width - inset;
  const v = y > height / 2 ? inset : height - inset;
  const left = clamp(x - diameter / 2, 0, width - diameter);
  const top = clamp(y - diameter / 2, 0, height - diameter);
  c.save();
  c.resetTransform();
  circle(c, u, v, r + ratio, '#111922', cyan, 2 * ratio);
  circle(c, u, v, r - ratio);
  c.clip();
  c.drawImage(c.canvas, left, top, diameter, diameter, u - r, v - r, r * 2, r * 2);
  // Render the tip at the loupe's own resolution, even on a 1× display.
  const zoom = 2 * r / diameter;
  c.translate(u - r - left * zoom, v - r - top * zoom);
  c.scale(sx * zoom, sy * zoom);
  if (view.tall) c.transform(0, 1, 1, 0, 0, 0);
  arrow(c, body, danger);
  c.restore();
}

export class DraftingTable {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.plate = document.createElement('canvas');
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.effects = [];
  }

  async load() {
    [this.slate, this.star, this.mine] = await Promise.all([
      load('slate.webp'), sprite('star.svg'), sprite('mine.svg'),
      document.fonts.load('700 16px "GC Mono"'),
    ]);
  }

  resize(course) {
    const box = this.canvas.getBoundingClientRect();
    this.tall = box.height > box.width;
    const ratio = this.ratio = Math.min(2.5, devicePixelRatio);
    this.lastPhase = null;
    this.canvas.width = this.plate.width = Math.round(box.width * ratio);
    this.canvas.height = this.plate.height = Math.round(box.height * ratio);
    const base = this.plate.getContext('2d', { alpha: false });
    this.sx = this.plate.width / (this.tall ? HEIGHT : WIDTH);
    this.sy = this.plate.height / (this.tall ? WIDTH : HEIGHT);
    base.scale(this.sx, this.sy);
    if (this.tall) base.transform(0, 1, 1, 0, 0, 0);
    engrave(base, course, this.slate, this.tall);
  }

  orient(p) {
    return this.tall ? { x: p.y, y: p.x } : p;
  }

  point(e) {
    const rect = this.canvas.getBoundingClientRect();
    return this.orient({
      x: (e.clientX - rect.left) / rect.width * (this.tall ? HEIGHT : WIDTH),
      y: (e.clientY - rect.top) / rect.height * (this.tall ? WIDTH : HEIGHT),
    });
  }

  effect(event, pos) {
    if (!this.motion.matches) {
      this.effects.push({ event, pos, start: performance.now() });
    }
  }

  draw(game, { hint, docked, finger }, now) {
    const c = this.ctx, lost = game.phase === 'lost';
    const animate = !this.motion.matches && !lost && game.phase !== 'won';
    if (game.phase !== 'running' && game.phase === this.lastPhase && this.lastTip === game.tip && this.lastHint === hint &&
      this.lastMotion === animate && !this.effects.length && (!animate || now - this.lastDraw < 33)) return;
    this.lastDraw = now;
    this.lastPhase = game.phase;
    this.lastTip = game.tip;
    this.lastHint = hint;
    this.lastMotion = animate;
    const pulse = animate ? Math.sin(now / 375) : 0;
    const body = game.body;
    c.drawImage(this.plate, 0, 0);
    c.save();
    c.imageSmoothingQuality = 'medium';
    c.scale(this.sx, this.sy);
    if (this.tall) c.transform(0, 1, 1, 0, 0, 0);
    for (const s of game.course.stars) {
      if (!game.stars.includes(s)) star(c, this.star, s.x, s.y, pulse, hint && s === game.nextStar);
    }
    for (const piece of game.chunks) chunk(c, piece);
    let proximity = Infinity;
    for (const m of game.course.mines) {
      mine(c, this.mine, m, game.time, pulse, animate);
      const p = mineAt(m, game.time);
      proximity = Math.min(proximity, nearest(body, p).distance - m.r);
      for (const piece of game.chunks) {
        if (piece.risky) proximity = Math.min(proximity, nearest(piece.poly, p).distance - m.r);
      }
    }
    if (lost) {
      c.fillStyle = '#040d18a6';
      c.fillRect(0, 0, WIDTH, HEIGHT);
      if (game.contact.chunk) chunk(c, game.contact.chunk);
      mine(c, this.mine, game.contact.mine, game.time, 0, false);
    }
    if (docked) {
      c.save();
      if (this.tall) c.transform(0, 1, 1, 0, 0, 0);
      dock(c, this.orient(game.tip), pulse, game.phase === 'ready' && !game.time && !game.history.length);
      c.restore();
    }
    if (finger && nearest(body, finger).distance * this.sx < 42 * this.ratio) {
      loupe(this, body, proximity < 19);
    }
    arrow(c, body, proximity < 19);
    if (this.motion.matches) this.effects.length = 0;
    this.effects = this.effects.filter(e => now - e.start < 520);
    let duration = 1;
    for (const { event, pos, start } of this.effects) {
      const progress = Math.max(0, (now - start) / 520);
      if (event === 'hit') duration = progress;
      if (!lost || event === 'hit') {
        const color = event === 'shed' ? cyan : event === 'hit' ? red : gold;
        burst(c, pos, color, progress, event === 'hit' ? 24 : 12);
      }
    }
    if (lost) impact(c, game.contact.point, duration);
    c.restore();
    return proximity;
  }
}
