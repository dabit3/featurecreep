import { animals, distance, radius, stemWidth } from './garden.js';
import { projection } from './morning.js';

const tau = 2 * Math.PI;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export async function artwork() {
  const images = {};
  await Promise.all([...animals.map(a => a.id), 'buxus', 'branch', 'shears'].map(async id => {
    const image = new Image();
    image.src = new URL('./art/' + id + (id === 'shears' ? '.svg' : '.webp'), import.meta.url);
    await image.decode();
    if (id === 'shears') {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 180;
      sprite.getContext('2d').drawImage(image, 0, 0, 180, 180);
      images[id] = sprite;
    } else images[id] = image;
  }));
  return images;
}

function trace(points) {
  const path = new Path2D();
  for (const p of points) path.lineTo(p.x, p.y);
  return path;
}

function circle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function glow(ctx, x, y, r, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  circle(ctx, x, y, r, light);
}

function guide(ctx, path, hedge, scale) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 4 / scale;
  ctx.strokeStyle = hedge ? '#123510bb' : '#181b3bbb';
  ctx.stroke(path);
  ctx.setLineDash([6 / scale, 5 / scale]);
  ctx.lineWidth = (hedge ? 1.8 : 2.6) / scale;
  ctx.strokeStyle = hedge ? '#fff3af' : '#ffedbc';
  ctx.stroke(path);
  ctx.restore();
}

function leafBurst(amount) {
  return Array.from({ length: amount }, () => ({
    vx: Math.random() * 350 - 175, vy: 35 + Math.random() * 200,
    size: 4 + Math.random() * 6, rot: Math.random() * tau,
    color: ['#b7ce35', '#719822', '#e0df59', '#446722', '#244817'][Math.floor(Math.random() * 5)],
  }));
}

function layer(canvas) {
  const surface = document.createElement('canvas');
  surface.className = 'sb-art';
  surface.setAttribute('aria-hidden', 'true');
  canvas.before(surface);
  return surface;
}

// The sun moves the whole shadow layer, not its individual branches.
// Only cuts and resizes need to rasterize the leaves and guides again.
function paintLayers(game, images, hedge, shadow, scale) {
  const { animal, shade } = game;
  const silhouette = trace(animal.outline);
  silhouette.closePath();
  const stems = new Path2D();
  for (const b of shade.attached) {
    stems.moveTo(b.stem.x, b.stem.y);
    stems.lineTo(b.x, b.y);
  }
  function paint(canvas, flip, draw) {
    const ctx = canvas.getContext('2d');
    const k = canvas.width / 900;
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, flip ? -k : k, 450 * k, flip ? 495 * k : 0);
    draw(ctx);
    if (shade.buds.length) guide(ctx, silhouette, flip, scale);
    ctx.restore();
  }
  paint(hedge, true, ctx => {
    ctx.save();
    ctx.scale(1, .1);
    glow(ctx, -10, 0, animal.id === 'fox' ? 210 : 275, '#261808ee');
    ctx.restore();
    for (const b of shade.attached) {
      ctx.save();
      ctx.translate(b.stem.x, b.stem.y);
      ctx.scale(1, -1);
      ctx.rotate(Math.atan2(b.stem.y - b.y, b.x - b.stem.x));
      ctx.drawImage(images.branch, -23, -36, distance(b.stem, b) + 48, 72);
      ctx.restore();
    }
    ctx.save();
    ctx.scale(1, -1);
    const r = radius + 9;
    for (const b of shade.buds) {
      ctx.drawImage(images.buxus, b.x - r, -b.y - r, 2 * r, 2 * r);
    }
    ctx.drawImage(images[animal.id], -animal.width / 2, -animal.height, animal.width, animal.height);
    ctx.restore();
  });
  paint(shadow, false, ctx => {
    ctx.lineCap = 'round';
    ctx.lineWidth = stemWidth;
    ctx.strokeStyle = ctx.fillStyle = '#25243e';
    ctx.stroke(stems);
    for (const b of shade.buds) circle(ctx, b.x, b.y, radius, '#25243e');
    ctx.fillStyle = '#30324e';
    ctx.fill(silhouette);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const wash = ctx.createLinearGradient(0, 0, 0, 490);
    wash.addColorStop(0, '#100f22c0');
    wash.addColorStop(1, '#45508042');
    ctx.fillStyle = wash;
    ctx.fillRect(-450, 0, 900, 490);
    ctx.restore();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#e5b768a6';
    ctx.stroke(stems);
  });
}

export class Courtyard {
  constructor(canvas, images) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = images;
    this.shadow = layer(canvas);
    this.shadow.style.opacity = '.89';
    this.hedge = layer(canvas);
    this.flashes = [];
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.w = width;
    this.h = height;
    const dpr = Math.min(width > 720 ? 1.5 : 2, devicePixelRatio);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sx = Math.min(width / 960, height / 628);
    this.sy = Math.min(height / 978, this.sx * 1.28);
    this.base = { x: width * .47, y: height * .516 };
    this.size = clamp(this.sx * 27, 16, 32);
    const k = clamp(Math.ceil(this.sx * devicePixelRatio), 1, 2);
    for (const surface of [this.shadow, this.hedge]) {
      surface.width = k * 900;
      surface.height = k * 530;
    }
    this.shade = null;
  }

  cast(p) {
    return { x: this.base.x + this.sx * (p.x + this.sun.tilt * p.y),
      y: this.base.y + this.sy * this.sun.length * p.y };
  }

  ground(p) {
    const y = (p.y - this.base.y) / (this.sy * this.sun.length);
    return { x: (p.x - this.base.x) / this.sx - this.sun.tilt * y, y };
  }

  nearest(game, p, touch) {
    const hit = game.shade.buds.map(b => ({ bud: b, d: distance(this.cast(b), p) }))
      .sort((a, b) => a.d - b.d)[0];
    if (hit && hit.d < Math.max(this.size * .78, touch ? 21 : 12)) return hit.bud;
    const b = game.closest(this.ground(p));
    return b && distance(b, this.ground(p)) <= radius ? b : null;
  }

  effect(name, b) {
    if (name === 'cut') {
      this.flashes.push({ bud: b, time: 0, leaves: leafBurst(26) });
    } else if (name !== 'complete' && name !== 'stranded') {
      this.flashes = [];
    }
  }

  draw(game, dt, hint, hover) {
    if (!this.sx || !this.sy) return;
    const { ctx, sx, sy, base } = this;
    const reduced = this.motion.matches;
    const left = base.x - 450 * sx;
    if (this.shade !== game.shade) {
      this.shade = game.shade;
      paintLayers(game, this.images, this.hedge, this.shadow, Math.max(.48, sx));
      this.hedge.style.transform = `matrix(${sx},0,0,${sy},${left},${base.y - 495 * sy})`;
    }
    this.sun = projection(game.elapsed);
    const { tilt, length } = this.sun;
    this.shadow.style.transform = `matrix(${sx},0,${sx * tilt},${sy * length},${left},${base.y})`;
    ctx.clearRect(0, 0, this.w, this.h);
    const drawn = game.phase === 'shaped' || game.phase === 'won';

    for (const f of this.flashes) this.spill(f, reduced);
    this.flashes = this.flashes.filter(f => (f.time += dt) < (reduced ? .18 : .82));
    if (game.phase === 'noon' || drawn) return;

    const suggested = hint && game.hint();
    if (suggested) {
      this.hintRoute ??= {};
      if (this.hintRoute.shade !== game.shade || this.hintRoute.bud !== suggested) {
        this.hintRoute = { shade: game.shade, bud: suggested, routes: game.shade.routes(suggested) };
      }
      const path = this.hintRoute.routes(game.player);
      if (path?.length) {
        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffe592';
        ctx.stroke(trace(path.map(p => this.cast(p))));
        ctx.restore();
      }
    }
    for (const bud of game.shade.buds) {
      if (suggested === bud || hover === bud || game.target === bud) {
        const p = this.cast(bud);
        glow(ctx, p.x, p.y, this.size * 1.85, '#ffbc34ea');
        const x = base.x + sx * bud.x, y = base.y - sy * bud.y;
        glow(ctx, x, y, this.size * 1.6, '#fff69edb');
        ctx.beginPath();
        ctx.ellipse(x, y, radius * sx, radius * sy, 0, 0, tau);
        ctx.strokeStyle = '#fff3a6';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    const player = this.cast(game.player);
    const hot = game.heat || game.phase === 'burned';
    const size = this.size * 2.3;
    ctx.save();
    ctx.translate(player.x, player.y);
    if (hot) glow(ctx, 0, 0, size, '#ff7737');
    ctx.beginPath();
    ctx.arc(0, 0, this.size * .78, 0, tau);
    ctx.strokeStyle = hot ? '#ff844d' : '#fffcec';
    ctx.lineWidth = 1.65;
    ctx.stroke();
    const last = this.flashes.at(-1);
    const swing = !reduced && last ? Math.max(0, .26 - last.time) : 0;
    ctx.rotate(-.62 + swing * 1.9);
    ctx.shadowColor = '#100d18';
    ctx.shadowOffsetY = 2;
    ctx.shadowBlur = 4;
    ctx.drawImage(this.images.shears, -size / 2, -.1 * size, size, size);
    ctx.restore();
  }

  spill(f, reduced) {
    const { ctx, sx, sy, base } = this;
    const p = this.cast(f.bud);
    const life = 1 - f.time / .82;
    const x = base.x + sx * f.bud.x;
    const y = base.y - sy * f.bud.y;
    ctx.save();
    ctx.globalAlpha = life;
    glow(ctx, p.x, p.y, this.size * 4, '#fff597');
    glow(ctx, x, y, this.size * 2.4, '#ffef8c');
    if (!reduced) {
      const ray = ctx.createLinearGradient(x, y, p.x, p.y);
      ray.addColorStop(0, '#fff5b8c0');
      ray.addColorStop(.35, '#fff5b82a');
      ray.addColorStop(.95, '#fff5b87d');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(p.x - this.size, p.y);
      ctx.lineTo(p.x + this.size, p.y);
      ctx.fill();
      ctx.save();
      ctx.translate(p.x, p.y);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(tau / 12);
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(0, -this.size * (1 + (i % 3)) * (1.8 - life));
        ctx.lineTo(2, 0);
        ctx.fillStyle = '#fff9c9';
        ctx.fill();
      }
      ctx.restore();
      for (const leaf of f.leaves) {
        ctx.save();
        ctx.translate(x + sx * leaf.vx * f.time, y + sy * (490 * f.time - leaf.vy) * f.time);
        ctx.rotate(leaf.rot + f.time * 9);
        ctx.fillStyle = leaf.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, leaf.size * sx, leaf.size * sx / 2, 0, 0, tau);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
