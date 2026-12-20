import { createEarth } from './earth.js';
import { smooth } from './journey.js';
import { fade } from './paint.js';
import { paintPool, shore } from './pool.js';
import { paintLunar, starlight } from './lunar.js';

export async function loadArt() {
  const assets = ['pool', 'cove', 'silver', 'lens', 'drop', 'splash', 'crane', 'dust', 'ridge',
    'visor', 'blink', 'earth', 'stand', 'leap', 'fall', 'land'];
  return Object.fromEntries(await Promise.all(assets.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + (name === 'crane' ? '.svg' : '.webp'), import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.art = art;
    this.earth = createEarth(art.earth);
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2700000 / (w * h)));
    if (this.w === w && this.h === h && this.dpr === dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Both backgrounds are visible through the splash; prepare them before takeoff.
    this.art.shore = shore(this.art, w, h, dpr);
    this.art.sky = starlight(this.art.dust, this.canvas.width, this.canvas.height);
  }

  draw(game, time, reduced) {
    const { ctx, w, h, art, earth } = this;
    if (!w || !h) return;
    const args = [ctx, art, w, h, reduced ? 0 : time, game, earth, reduced];
    if (['pool', 'jump', 'blink', 'result'].includes(game.phase)) {
      const portal = paintPool(...args);
      if (portal) {
        ctx.save();
        ctx.clip(portal);
        paintLunar(...args);
        ctx.restore();
      }
      if (game.ending === 'tear' && !reduced) fade(ctx, w, h, 1 - smooth(game.age / .3));
    } else {
      paintLunar(...args);
    }
    if (game.eyes) {
      // Two eyelids meet at the horizon, then part on the other side.
      ctx.save();
      const close = reduced ? Number(game.eyes === 1) : smooth(game.eyes);
      ctx.fillStyle = '#020610';
      for (let lid = 0; lid < 2; lid++) {
        ctx.beginPath();
        const edge = h * close;
        ctx.moveTo(0, -1);
        ctx.lineTo(0, edge);
        ctx.quadraticCurveTo(w / 2, edge - h * close * (1 - close) * 1.91, w, edge);
        ctx.lineTo(w, -1);
        ctx.fill();
        ctx.translate(0, h);
        ctx.scale(1, -1);
      }
      ctx.restore();
    }
  }
}
