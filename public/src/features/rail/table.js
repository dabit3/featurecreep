import { clamp, crease, mix, paperFrame, railway, smooth } from './route.js';
import { Paper, surface } from './paper.js';
import { foldGuide, destination, lamp, icing, train, passengers } from './models.js';
import { TURN } from './service.js';

export async function loadMap() {
  const names = ['city', 'blue', 'streets', 'cake', 'engine', 'coach', 'station1', 'station2', 'station3'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

export class Table {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.art = art;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.base = surface(1, 1);
  }

  prepare(stop) {
    const { canvas, base } = this;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio, 2048 / Math.max(w, h));
    if (this.stop === stop && w === this.w && h === this.h && this.dpr === dpr) return;
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.stop = stop;
    this.portrait = w < h;
    this.route = railway(stop);
    this.target = crease(stop.tab, stop.join);
    this.frame = paperFrame(stop);
    canvas.width = base.width = Math.round(w * dpr);
    canvas.height = base.height = Math.round(h * dpr);
    this.long = this.portrait ? h : w;
    this.short = this.portrait ? w : h;
    const density = clamp(Math.min(this.long / 870, this.short / 700) * dpr, 1, 1.9);
    this.paper = new Paper(this.art, this.route, stop, density, this.portrait);
    this.staticKey = null;
  }

  // Pointer input uses the very same camera as the moving printed sheet.
  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return this.camera.inverse().transformPoint({
      x: (event.clientX - rect.left) * this.dpr, y: (event.clientY - rect.top) * this.dpr,
    });
  }

  direction(x, y) {
    return this.camera.inverse().transformPoint({ x, y, w: 0 });
  }

  draw(s, now) {
    this.prepare(s.stop);
    const { canvas, c, route, target, art, portrait, dpr, base } = this;
    const reduced = this.motion.matches;
    const fold = crease(s.stop.tab, s.pin);
    const folding = s.phase === 'fold';
    const settled = folding ? 0 : s.phase === 'latch' ? smooth(clamp(s.age / .4, 0, 1)) : 1;
    const zoom = reduced ? 0 : settled;
    const { before, after, height, y } = this.frame;
    const width = mix(before, after, zoom);
    const scale = Math.min(this.long / (width + 42), this.short / height);
    const radius = 4 + 23 * (1 - settled);
    const flip = s.stop.west ? -1 : 1;
    this.camera = new DOMMatrix().translate(canvas.width / 2, canvas.height / 2)
      .rotate(portrait ? 90 : 0).scale(flip * scale * dpr, scale * dpr).translate(-width / 2, -y);
    // Cache the full clipped, shaded double-sided stock once per change;
    // when the train moves only the moving objects are re-composited.
    const key = [s.pin.x, s.pin.y, radius, zoom].join(':');
    if (this.staticKey !== key) {
      const bg = base.getContext('2d');
      bg.resetTransform();
      bg.clearRect(0, 0, base.width, base.height);
      bg.setTransform(this.camera);
      this.paper.draw(bg, fold, radius, scale * dpr);
      destination(bg, art, s.stop, fold, target, portrait);
      this.staticKey = key;
    }
    c.resetTransform();
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    if (!reduced && s.phase === 'turn') {
      const t = smooth(clamp(s.age / TURN, 0, 1));
      c.globalAlpha = 1 - t;
      c.translate(flip * t * canvas.width * .32, t * canvas.height * .1);
      c.rotate(t * -.07);
    }
    c.drawImage(base, 0, 0);
    const { a, b, d, e, f, c: skew } = this.camera;
    c.transform(a, b, skew, d, e, f);
    if (s.ridge !== null) {
      this.paper.brake(c, base, this.camera, route.at(route.length * s.ridge), s.pressure, reduced);
    }
    icing(c, art, s, route, reduced);
    if (folding) foldGuide(c, s, reduced ? 0 : (now / 1250) % 1, scale);
    else lamp(c, s.stop, s.ready, s.phase === 'unload');
    train(c, art, route, s, reduced);
    if (s.phase === 'unload') passengers(c, route, s, portrait, reduced);
    c.restore();
  }
}
