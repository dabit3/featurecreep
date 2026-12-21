import { clamp, distance, exit, mix, onRoute, surfaces } from './route.js';
import { eye, feed, needle, sparkle, stitches, tag } from './sewing.js';
import { drawWalker } from './people.js';
import { drawNeedle, drawSpool } from './tools.js';

export async function loadArt() {
  const art = {};
  await Promise.all(['bay', ...Object.keys(surfaces)].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  const c = document.createElement('canvas').getContext('2d');
  drawSpool(c, 80);
  drawNeedle(c, 90);
  for (let id = 0; id <= 8; id++) drawWalker(c, id, 42, 0, false);
  return art;
}

// Image registration relative to the leading corner of each surface.
const frames = {
  town: [-812, -420, 910, 910],
  wall: [-85, -101, 400, 536],
  loft: [-42, -84, 340, 274],
  garden: [-40, -101, 346, 279],
  pier: [-62, -297, 572, 572],
};
const fraction = x => x - Math.floor(x);
const noise = i => fraction(Math.sin(i * 121.237) * 4678.65);

function haze() {
  const cloud = document.createElement('canvas');
  cloud.width = 512;
  cloud.height = 192;
  const ctx = cloud.getContext('2d');
  ctx.scale(1, .65);
  for (let i = 0; i < 28; i++) {
    const x = 80 + 352 * noise(i), y = 115 + 60 * noise(i + 90);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 72 + noise(i + 70) * 36);
    g.addColorStop(0, '#fffff645');
    g.addColorStop(1, '#ecfaff00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 300);
  }
  return cloud;
}

function seabirds(ctx, w, h, time) {
  for (let i = 0; i < 5; i++) {
    const f = fraction(.15 + i * .234 + time * .027);
    const x = w * f, y = h * (.22 + Math.sin(f * 12 + i) * .08) + i * 9;
    const wing = 4 + Math.sin(time * 3 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - wing);
    ctx.quadraticCurveTo(x - 4, y - wing - 2, x, y);
    ctx.quadraticCurveTo(x + 4, y - wing - 2, x + 12, y - wing);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#29546783';
    ctx.stroke();
  }
}

function beacon(ctx, tile, time) {
  const x = tile.x + 299, y = tile.y - 208;
  const k = Math.sin(time * 1.6);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 51);
  glow.addColorStop(0, '#fffde2');
  glow.addColorStop(.15, '#ffdf8cbb');
  glow.addColorStop(1, '#ffdd7700');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 52, y - 52, 104, 104);
  ctx.fillStyle = '#fffac744';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 260 * k, y + 48);
  ctx.lineTo(x + 260 * k, y - 35);
  ctx.fill();
  sparkle(ctx, x, y, 12 + 8 * k);
}

function spray(ctx, x, y, time, strength) {
  ctx.fillStyle = '#fff8dd';
  for (let i = 0; i < 35; i++) {
    const p = fraction(time * .34 + i * .1651);
    const r = 1 + noise(i) * 2;
    ctx.globalAlpha = Math.sin(p * Math.PI) * strength;
    ctx.fillRect(x + noise(83 + i) * 164 - 80 + p * 42, y - p * 190, r, r);
  }
  ctx.globalAlpha = 1;
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.mist = haze();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.celebration = 0;
    this.resize();
  }

  resize() {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.ratio = Math.min(2.5, devicePixelRatio, Math.sqrt(2800000 / (this.w * this.h)));
    this.canvas.width = Math.round(this.w * this.ratio);
    this.canvas.height = Math.round(this.h * this.ratio);
    this.camera = null;
  }

  project({ x, y }) {
    const c = this.camera;
    return { x: (x - c.x) * c.scale + this.w * .5, y: (y - c.y) * c.scale + this.h * .49 };
  }

  focus(run, layout, leader, dt) {
    const { w, h } = this;
    const crossing = run.mode === 'cross' || run.mode === 'landing';
    const n = run.seams.length;
    let x, y, scale;
    if (crossing) {
      const { a, b } = layout.links.at(-1);
      const wall = layout.links.at(-1).wall;
      const home = run.mode === 'landing';
      scale = Math.min(w / (home ? 490 : 475), h / (wall ? 478 : 382), 1.91);
      x = home ? b.x + 93 : leader.x + 30;
      y = leader.y - 36;
      if (run.travel === run.floor) {
        x = (a.x + b.x) / 2;
        y -= wall ? 40 : 0;
      }
      if (this.reduced.matches) {
        x = b.x + 70;
        y = (b.y + layout.route[n].y) / 2 - 20;
        scale = Math.min(scale, w / 580, h / 570);
      }
    } else {
      const sewing = run.mode === 'sewing';
      const a = sewing ? layout.links.at(-1).a : exit(layout.route[n]);
      const pins = sewing ? [layout.links.at(-1).b] : run.options;
      const right = Math.max(...pins.map(p => p.x));
      const top = Math.min(a.y, ...pins.map(p => p.y)), bottom = Math.max(a.y, ...pins.map(p => p.y));
      const limit = Math.min(w / (right - a.x + 225), h * .64 / (bottom - top + 159));
      const overview = clamp(w / 1450, .8, 1.68);
      scale = Math.min(limit, h / 540, sewing && !this.reduced.matches ? Math.max(1.2, overview) : overview);
      x = (a.x + right) / 2 + clamp((w / scale - 610) * .18, 0, 164);
      y = (top + bottom) / 2 - 25;
      if (w < 500 && !sewing) {
        // Leave room for the price tag and, at the first gap, the entire queue.
        const margin = Math.min(101, w / 3);
        const left = n ? 110 : 32 - run.walkers.at(-1);
        scale = Math.min(scale, (w - margin) / (right - a.x + left));
        if (w < h) {
          scale = Math.min(scale, Math.max(96, h - 400) / Math.max(1, bottom - top));
          y = Math.max(y, bottom - (h * .51 - 235) / scale);
        }
        x = right - (w / 2 - margin) / scale;
      }
    }
    const c = this.camera || { x, y, scale };
    const k = this.reduced.matches ? 1 : 1 - Math.exp(-dt * (crossing ? 5.7 : 6.8));
    this.camera = { x: mix(c.x, x, k), y: mix(c.y, y, k), scale: mix(c.scale, scale, k) };
  }

  background(t) {
    const { ctx, w, h, art, camera } = this;
    const size = Math.max(w * 1.12, h * 2.14);
    const move = clamp(camera.x * .05, -.018 * w, .095 * w);
    ctx.drawImage(art.bay, (w - size) * .5 + w * .04 - move, h * .395 - size * .273, size, size * .56);
    ctx.fillStyle = '#fffce5';
    for (let i = 1; i < 105; i++) {
      const v = noise(i + 20);
      const pulse = Math.cos(i * 31 + t * 2.2) ** 8;
      const x = w * (.18 + (noise(i) - .5) * (.22 + v * .7)) - move;
      const y = h * (.43 + .57 * v);
      ctx.globalAlpha = pulse;
      ctx.fillRect(x, y, (3 + v * 10) * pulse, 1 + 1.5 * v);
      if (i % 6 === 0) sparkle(ctx, x, y, 7 * pulse);
    }
    ctx.globalAlpha = 1;
    seabirds(ctx, w, h, t);
  }

  draw(run, dt, aim) {
    const { ctx, w, h, ratio } = this;
    const layout = run.layout();
    const { links, route, points } = layout;
    const leader = onRoute(points, run.travel);
    this.celebration = run.result === 'safe' ? this.celebration + dt : 0;
    const t = this.reduced.matches ? 0 : run.time + this.celebration;
    this.focus(run, layout, leader, dt);
    const { x, y, scale } = this.camera;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.background(t);
    ctx.save();
    ctx.translate(w * .5 - x * scale, h * .49 - y * scale);
    ctx.scale(scale, scale);
    for (let i = layout.islands.length - 1; i >= 0; i--) {
      for (const tile of layout.islands[i]) {
        const [left, top, width, height] = frames[tile.kind];
        if (tile.x + left > x + w / scale / 2 || tile.x + left + width < x - w / scale / 2) continue;
        if (i <= links.length && tile !== route[i]) {
          if (i !== links.length || run.mode !== 'sewing') continue;
          ctx.globalAlpha = Math.max(0, 1 - run.progress * 2);
        }
        ctx.drawImage(this.art[tile.kind], tile.x + left, tile.y + top, width, height);
        ctx.globalAlpha = 1;
        if (tile.kind === 'pier') beacon(ctx, tile, t);
        if (tile.kind !== 'town') spray(ctx, tile.x - 58, tile.y + height * .77, t, .77);
      }
    }
    let workingTip;
    for (const link of links) {
      const progress = link === links.at(-1) ? run.progress : 1;
      workingTip = stitches(ctx, link, progress);
      if (progress < 1 && progress > .68) {
        const p = (progress - .68) / .32;
        for (let i = 0; i < 12; i++) {
          sparkle(ctx, link.b.x - 20 + (noise(i) - .5) * 200 * p, link.b.y - 90 * p * noise(i + 71), 7 * (1 - p));
        }
      }
    }
    for (let i = run.walkers.length - 1; i >= 0; i--) {
      const at = run.walkers[i];
      const p = i ? onRoute(points, at) : leader;
      const height = i ? 39 + i % 3 * 3 : 61;
      ctx.save();
      ctx.translate(p.x, p.y - (i % 2) * 3);
      ctx.rotate(p.angle);
      ctx.fillStyle = '#45190955';
      ctx.beginPath();
      ctx.ellipse(6, .5, height * .39, height * .074, .05, 0, Math.PI * 2);
      ctx.fill();
      if (run.moving[i] < 0) ctx.scale(-1, 1);
      drawWalker(ctx, i, height, run.moving[i] ? at * .17 : t * 2 + i, !!run.moving[i],
        run.result === 'safe' || i > 0 && i <= run.saved);
      if (!i) {
        ctx.translate(-14, -30);
        ctx.rotate(-.32);
        drawSpool(ctx, 20, run.spool, t);
      }
      ctx.restore();
    }
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = .32 + .12 * (i % 2);
      const left = fraction(i * .3 + t * .013 - x * .00019) * 1.5 - .5;
      ctx.drawImage(this.mist, w * left, h * (.68 + .09 * Math.sin(i)), w * .7, h * .38);
    }
    ctx.globalAlpha = 1;
    if (run.mode === 'choose' || run.mode === 'sewing') {
      const source = run.mode === 'choose' ? exit(route[links.length]) : links.at(-1).a;
      feed(ctx, this.project(leader), this.project(source), scale, t);
    }
    this.targets = [];
    this.origin = null;
    if (run.mode === 'choose') {
      this.origin = this.project(exit(route[links.length]));
      const chosen = aim.index;
      const size = clamp(scale, .87, 1.15);
      this.targets = run.options.map(pin => ({ ...this.project(pin), cost: pin.cost }));
      const target = this.targets[chosen];
      const from = this.origin;
      const tip = aim.drag || target || from;
      eye(ctx, from, size, true, !aim.held, t);
      for (const [i, p] of this.targets.entries()) {
        const active = i === chosen;
        eye(ctx, p, size, false, active, t);
        tag(ctx, p, p.cost, active, p.cost <= run.thread);
      }
      const angle = tip === from ? 2.1 + .055 * Math.sin(t * 2) : 1.02;
      needle(ctx, from, tip, angle, 97 * size, t, aim.held);
    } else if (run.mode === 'sewing') {
      const from = this.project(links.at(-1).a);
      const tip = this.project(workingTip);
      const a = 1.51 + Math.cos(run.progress * 41) * .78;
      needle(ctx, from, tip, a, 90 * (1 - clamp((run.progress - .8) * 5, 0, 1)), t, true);
    } else if (run.result === 'safe') {
      const p = this.project(leader);
      const burst = this.reduced.matches ? .52 : Math.min(1.4, this.celebration);
      for (let i = 0; i < 72; i++) {
        ctx.fillStyle = ['#ffd254', '#b62439', '#fff7cd', '#0c7580'][i % 4];
        const x = p.x - 80 + (noise(i) - .5) * 510 * burst;
        const y = p.y - 40 - (230 + noise(i + 89) * 330) * burst + 290 * burst * burst;
        ctx.fillRect(x, y, 3 + 3 * Math.cos(i + 10 * burst), 6);
      }
    }
  }

  hit(p) {
    if (!this.origin) return null;
    const pins = [this.origin, ...this.targets];
    let best = 37, index = null;
    for (let i = 0; i < pins.length; i++) {
      const pt = pins[i];
      const dx = p.x - pt.x, dy = p.y - pt.y;
      if (i && dx > 19 && dx < 94 && Math.abs(dy) < 21) return i - 1;
      const d = distance(p, pt);
      if (d < best) { best = d; index = i - 1; }
    }
    return index;
  }
}
