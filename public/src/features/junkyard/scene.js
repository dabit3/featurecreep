import { HEIGHT, WIDTH, EXIT, RADIUS, START } from './yard.js';
import { viewBox } from './pilot.js';
import { cover, surface, sprite, lamp, bloom, fire, ice, tau } from './paint.js';
import { drawLane } from './lane.js';

function poster(c, art, w, h, t) {
  const narrow = w < h * .9;
  const size = narrow ? Math.min(w * .78, h * .425) : Math.min(w * .45, h * .9);
  const x = w * (narrow ? .49 : .724);
  const y = h * (narrow ? .305 : .525);
  const wave = Math.sin(t * .87);
  c.save();
  c.translate(x, y + size * wave * .013);
  c.scale(size, size);
  c.rotate(-.135 + Math.sin(t * .55) * .024);
  for (let i = 2; i >= 0; i--) {
    c.save();
    const k = 1 / (1 + i * .98);
    c.translate(i * .178, -i * .157 + wave * .008 * i);
    c.scale(k, k);
    c.rotate(-i * .095);
    const color = i ? ice : '#7acfff';
    bloom(c, .46, -.05, 1.3, color, .35);
    bloom(c, .69, -.074, .97, color, 1, .14);
    bloom(c, .68, -.074, .84, '#ecfeff', .94, .03);
    if (i) {
      bloom(c, 0, 0, 1.3, color, .52);
      c.globalAlpha = i === 1 ? .9 : .69;
    }
    sprite(c, i ? art.echo : art.hero, 0, 0, 1);
    lamp(c, .455, -.051, .032, color);
    if (!i) {
      bloom(c, .16, -.268, .37, '#ffbe69', .37);
      bloom(c, -.148, -.16 + .02 * wave, .32, '#bae9ff', .26, .31);
    }
    c.restore();
  }
  c.restore();
  if (!narrow) sprite(c, art.foreground, w * 1.025, h * 1.13, size * .72, wave * .06);
  for (let i = 1; i <= 65; i++) {
    const p = (i * .618 + .008 * t * (1 + i % 3)) % 1;
    const q = (i * .377 + 1 - p * .21) % 1;
    if (p < .52 && !narrow) continue;
    const r = size * (.0015 + (i % 7) * .00043);
    c.fillStyle = i % 3 ? '#ff9048ce' : '#e9fefa66';
    c.fillRect(p * w, q * h, r * 1.6, r * .8);
    if (i % 5 === 0) bloom(c, p * w, q * h, r * 9, fire, .5);
  }
}

function orient(c, view) {
  c.translate(view.cx, view.cy);
  c.scale(view.scale, view.scale);
  if (view.portrait) c.rotate(-Math.PI / 2);
  c.translate(-WIDTH / 2, -HEIGHT / 2);
}

function bulkheads(c, art, flight) {
  c.save();
  c.globalAlpha = .58;
  for (const [x, y, size, tilt, name] of [
    [-6, -2, 31, .45, 'hulk'], [26, -6, 38, .09, 'crane'], [64, -4, 29, -.23, 'hulk'],
    [98, -5, 48, -.32, 'crane'], [2, 54, 42, -.14, 'crane'], [41, 53, 39, .25, 'hulk'],
    [72, 54, 35, -.04, 'crane'], [103, 51, 30, -.46, 'hulk'],
  ]) sprite(c, art[name], x, y, size, tilt);
  c.restore();
  c.save();
  c.filter = 'brightness(0.68)';
  sprite(c, art.gantry, -4, 24, 23, Math.PI);
  sprite(c, art.gantry, 99, 24, 19);
  sprite(c, art.dock, START.x, START.y, 11.6);
  sprite(c, art.dock, EXIT.x, EXIT.y, 13.7);
  c.restore();
  for (const y of [1, HEIGHT - 1]) {
    c.fillStyle = '#e1faff52';
    for (let i = 1; i < 48; i++) {
      const n = i % 6 === 0 ? .58 : .23;
      c.fillRect(i * 2, y, .08, y === 1 ? n : -n);
    }
  }
  for (const pile of flight.piles) {
    for (const dir of [-1, 1]) {
      const end = pile.y + dir * pile.gap;
      const x = pile.x + .4;
      for (let y = end + dir * 10; y > -24 && y < HEIGHT + 24; y += dir * 19) {
        sprite(c, art.gantry, x, y, 21, -dir * Math.PI / 2, RADIUS * 1.2);
      }
      sprite(c, art[dir < 0 ? 'hulk' : 'crane'], x + 1, end + dir * 12.5, 25, dir * 1.62);
      lamp(c, x - 3, end + dir, .9, fire);
      lamp(c, x + 3, end + dir, .9, fire);
    }
  }
}

export class Scene {
  constructor(canvas, art, top, bottom) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.art = art;
    this.top = top;
    this.bottom = bottom;
    this.sparks = [];
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.resize();
  }

  resize() {
    const w = this.w = this.canvas.clientWidth;
    const h = this.h = this.canvas.clientHeight;
    this.dpr = Math.min(devicePixelRatio, 2.25, Math.sqrt(3100000 / (w * h)));
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.scale(this.dpr, this.dpr);
    this.view = viewBox(w, h, this.top.offsetHeight, this.bottom.offsetHeight);
    this.background = null;
  }

  backdrop(flight) {
    const c = surface(this.canvas.width, this.canvas.height);
    c.scale(this.dpr, this.dpr);
    cover(c, this.art.basin, this.w, this.h, .38);
    c.fillStyle = '#0310164d';
    c.fillRect(0, 0, this.w, this.h);
    orient(c, this.view);
    bulkheads(c, this.art, flight);
    this.background = c.canvas;
    this.yard = flight.yard;
  }

  effect(event, tick) {
    if (this.motion.matches) return;
    const big = event.type === 'clear';
    const gold = event.type === 'nut';
    const count = big ? 64 : gold ? 14 : 22;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * tau;
      const speed = (.09 + Math.random() * .61) * (big ? 1.7 : 1);
      this.sparks.push({
        x: event.x, y: event.y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed,
        color: gold ? '#ffd652' : i % 3 ? fire : '#ffefa2',
        tick, life: (big ? 46 : 23) * (.4 + Math.random() * .6),
      });
    }
    this.kick = big ? .42 : gold ? 0 : .16;
    this.kickAt = tick;
  }

  paint(flight, target, time) {
    const c = this.ctx;
    const still = this.motion.matches;
    if (!flight) {
      c.clearRect(0, 0, this.w, this.h);
      poster(c, this.art, this.w, this.h, still ? 0 : time);
      return;
    }
    if (!this.background || this.yard !== flight.yard) this.backdrop(flight);
    const tick = flight.tick;
    c.save();
    if (!still && this.kick && tick - this.kickAt < 18) {
      const k = this.kick * this.view.scale * Math.exp(-(tick - this.kickAt) * .22);
      c.translate(Math.cos(tick * 1.6) * k, Math.sin(tick * 1.3) * k);
    }
    c.drawImage(this.background, 0, 0, this.w, this.h);
    orient(c, this.view);
    drawLane(c, this.art, flight, this.view, target, still);
    this.sparks = this.sparks.filter(s => tick - s.tick < s.life);
    for (const s of this.sparks) {
      const age = tick - s.tick;
      const x = s.x + s.dx * age, y = s.y + s.dy * age;
      c.globalAlpha = 1 - age / s.life;
      c.fillStyle = s.color;
      c.fillRect(x, y, .22, .14);
      bloom(c, x, y, 1.35, s.color, .65);
    }
    c.restore();
  }

  reset() {
    this.sparks.length = 0;
    this.kick = 0;
  }
}
