import { ENTRY, room } from './flight.js';
import { clamp, ease, fract, glow, wash } from './light.js';
import { drawSkiff, flyby } from './skiff.js';
import { drawStrip, stripGauge } from './strip.js';

export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const planes = Array.from({ length: 7 }, (_, i) => 'skiff-' + i);

function portal(ctx, rift, x, y, size, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.25);
  ctx.scale(.66, 1);
  ctx.rotate(-.17 * time);
  ctx.drawImage(rift, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function sky(ctx, img, w, h, distance, sunX) {
  const height = Math.max(h, (w + distance) * img.height / img.width);
  const width = height * img.width / img.height;
  const left = Math.min(0, Math.max(w - width, sunX - width * .794 - distance));
  ctx.drawImage(img, left, (h - height) * .41, width, height);
}

function dust(ctx, { w, h }, t, storm) {
  ctx.save();
  ctx.fillStyle = storm ? '#ffe5bd' : '#fff3cb';
  for (let i = 1; i <= (storm ? 176 : 56); i++) {
    const depth = fract(i * .2931);
    const x = fract(i * .924 - t * (.035 + depth * .34)) * w;
    const y = fract(i * .6377 + .018 * Math.cos(t * depth + i)) * h;
    const d = .6 + depth * 1.75;
    ctx.globalAlpha = depth * .48;
    ctx.fillRect(x, y, d * (storm ? 8 : 2.4), d * .58);
  }
  ctx.restore();
}

function approach(ctx, images, s, view, outro) {
  const { w, h, ground, reduced, nose, m, v, entry } = view;
  const id = s.strip.id;
  const t = reduced ? 0 : s.time - s.entry;
  sky(ctx, images[id], w, h, reduced ? 0 : s.x * .23, w * .84);
  const reach = Math.max(w * 1.34, h * 1.94);
  ctx.save();
  ctx.globalAlpha = id === 'marineris' ? .84 : id === 'noctis' ? .57 : .29;
  const pan = (reduced ? 0 : s.x * w * .0015) % reach;
  const ridgeY = ground - .055 * h + .6 * s.height;
  for (let x = -pan; x < w; x += reach) {
    ctx.drawImage(images.ridge, x, ridgeY, reach + 1, reach / 4);
  }
  ctx.restore();
  if (!reduced) dust(ctx, view, t, id === 'tharsis');
  const gate = clamp(1 - s.time / 1.4);
  if (gate > 0) {
    const x = nose - m * (22 + (reduced ? 0 : s.time * 30));
    const y = ground - s.height * v - m * 6;
    ctx.save();
    if (reduced) ctx.globalAlpha = gate;
    portal(ctx, images.rift, x, y, m * (reduced ? 36 : (36 + 28 * entry) * gate), t * 8);
    ctx.restore();
  }
  drawStrip(ctx, images, s, view);
  const cooked = s.result === 'cooked';
  if (cooked && !reduced && outro > 0) {
    portal(ctx, images.rift, nose - m * 7, ground - s.height * v - m * 3,
      m * 55 * Math.sin(Math.PI * outro / 1.36), outro * 20);
  }
  drawSkiff(ctx, images, s, view, outro);
  if (!reduced && (entry > .6 || cooked)) {
    const flash = cooked ? clamp(1 - Math.abs(outro - .47) * 2.65) : (entry - .6) * 1.4;
    ctx.save();
    ctx.globalAlpha = flash * .64;
    ctx.fillStyle = '#ffb962';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  wash(ctx, w, h, [[0, '#030c13bb'], [.24, '#030c1300'], [.66, '#05080c00'], [.95, '#05080cf5']]);
  stripGauge(ctx, s, view);
}

// Widen the shot as the bar grows, then follow the wheels back in.
// In portrait the tip would otherwise leave the frame before 92%.
export function framing(s, w, h, reduced) {
  const portrait = w <= h;
  const wide = reduced ? 1 : ease(clamp((room(s) - 6) / 74));
  const m = Math.min(w / (portrait ? 57 + 62 * wide : 96 + 36 * wide), h / 54);
  const nose = w * (portrait ? .48 - .215 * wide : .40 - .11 * wide);
  const v = Math.min(h * (portrait ? .00635 : .0071), w / (portrait ? 47 : 71));
  const ground = Math.round(h * (portrait ? .601 : .635));
  const entry = reduced ? 0 : ease(s.entry / ENTRY);
  return { w, h, ground, nose, m, v, entry, reduced };
}

export class Scene {
  constructor(canvas, reduced) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.reduced = reduced;
    this.images = {};
    this.loading = {};
    this.resize();
  }

  ready(name) {
    if (!this.loading[name]) {
      const image = new Image();
      image.src = artUrl(name);
      this.loading[name] = image.decode().then(() => { this.images[name] = image; }).catch(error => {
        delete this.loading[name];
        throw error;
      });
    }
    return this.loading[name];
  }

  loadSky(strip) {
    return this.ready(strip.id);
  }

  loadCover() {
    return Promise.all(['marineris', 'rift', 'skiff-hero', 'plume'].map(name => this.ready(name)));
  }

  load(strip) {
    return Promise.all([strip.id, 'ridge', 'rift', 'deck', 'pier', 'plume', 'rubber', ...planes]
      .map(name => this.ready(name)));
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio, 2.2, Math.sqrt(2800000 / (w * h)));
    if (w && h) {
      this.canvas.width = Math.round(w * ratio);
      this.canvas.height = Math.round(h * ratio);
      this.ctx.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
      this.ctx.imageSmoothingQuality = 'medium';
      this.w = w;
      this.h = h;
    }
  }

  cover(strip, time) {
    const { w, h, ctx, images } = this;
    if (!images['skiff-hero'] || !images[strip.id] || !images.rift || !images.plume) return;
    const t = this.reduced.matches ? 0 : time;
    const portrait = w <= h;
    const width = portrait ? Math.min(w * .94, h * .54) : Math.min(w * .6, h * .83);
    const y = h * (portrait ? .472 : .445) + Math.sin(t * 1.45) * width * .007;
    const x = w * (portrait ? .505 : .522);
    sky(ctx, images[strip.id], w, h, 0, w * .83);
    portal(ctx, images.rift, x - width * .394, y - width * .048, width * .885, t);
    if (strip.id === 'marineris') glow(ctx, .8 * w, .42 * h, .23 * w, .28 * h, '#ff982441');
    if (t) dust(ctx, this, t, strip.id === 'tharsis');
    flyby(ctx, images, x, y, width, t);
    wash(ctx, w, h, [[0, '#040b13ad'], [.23, '#050a0e38'], [.38, '#070b1000'],
      [.53, '#070a0d00'], [.73, '#06090ec9'], [1, '#06090ef9']]);
  }

  fly(s, outro) {
    approach(this.ctx, this.images, s, framing(s, this.w, this.h, this.reduced.matches), outro);
  }
}
