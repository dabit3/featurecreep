import { lanes, stone, takeoff, flight } from './crossing.js';

const turn = 2 * Math.PI;
const clamp = n => Math.max(0, Math.min(1, n));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const arc = t => Math.sin(Math.PI * clamp(t));
const leap = (i, elapsed) => clamp((elapsed - i * .042) / (flight - .13));

export async function loadArt() {
  const names = ['pad', 'stone', 'bloom', 'koi', 'light', 'frog', 'blink', 'back', 'leap', 'bow', 'star'];
  const art = {};
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    art[name] = img;
  }));
  return art;
}

export class Pond {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.art = art;
    this.reset();
  }

  reset() {
    this.fx = [];
    this.pressed = lanes.map(() => 0);
  }

  resize(keyboard) {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.w = width;
    this.h = height;
    this.mobile = width <= height;
    const ratio = Math.min(devicePixelRatio, 2.5, Math.sqrt(3500000 / (width * height)));
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const bed = keyboard.getBoundingClientRect();
    this.bed = bed.width;
    this.bank = bed.y + bed.height * .18;
    this.unit = Math.min(this.bed * .181, this.h * .149);
    this.ledge = Math.min(width * .89, this.bed * .81, height * .66);
    this.water = bed.y;
  }

  pos(i, row) {
    const t = row / stone;
    const x = this.w / 2 + (i - 1.5) * lerp(this.bed * .247, this.rockW * .211, t);
    const y = row ? lerp(this.bank - (this.bank - this.rockY) * .17, this.rockY, t) : this.bank;
    return { x, y, size: this.unit * (1 - .36 * t) };
  }

  draw(img, x, y, w, h = w * img.height / img.width) {
    this.ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  }

  glow(x, y, rx, ry, color) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  ripple(x, y, r, t, strength = 1) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(1, .4);
    c.lineWidth = 1.5;
    for (let n = 0; n < 3; n++) {
      const p = (t + n / 3) % 1;
      const size = r * (.24 + .78 * p);
      c.globalAlpha = strength * arc(p) * (1 - p);
      c.beginPath();
      c.ellipse(0, 3, size, size, 0, 0, turn);
      c.strokeStyle = '#003b37';
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, size, size, 0, 0, turn);
      c.strokeStyle = '#b5ffeb';
      c.stroke();
      c.beginPath();
      c.arc(0, 0, size + 2, -.95 + Math.sin(p) * .4, -.33 + Math.sin(p) * .5);
      c.lineWidth = 3.2;
      c.strokeStyle = '#fff8bc';
      c.stroke();
      c.lineWidth = 1.5;
    }
    c.restore();
  }

  reflection(img, x, y, w, h, alpha) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(1, -1);
    const slices = 12;
    for (let j = 0; j < slices; j++) {
      c.globalAlpha = alpha * (1 - j / slices);
      const shift = Math.sin(this.t * 3 + j * 4) * (j * .55 + 1);
      c.drawImage(img, 0, img.height * (1 - (j + 1) / slices), img.width, img.height / slices,
        -w / 2 + shift, -h * (j + 1) / slices, w, h / slices + .5);
    }
    c.restore();
  }

  surface() {
    const { ctx: c, w, water: h, t, unit } = this;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    // A projected caustic field with successive horizontal bands refracted by waves.
    const span = Math.min(w * .65, h * 1.6);
    const bands = 52;
    c.globalAlpha = this.mobile ? .17 : .3;
    for (let i = 0; i < bands; i++) {
      const dx = Math.sin(i * .26 + t) * 5 + Math.cos(i * .73 - t * .6) * 3;
      c.drawImage(this.art.light, 0, 620 * i / bands, 620, 620 / bands,
        (w - span) / 2 + dx, h * (.31 + .65 * i / bands), span, h * .65 / bands + .5);
    }
    for (let j = 0; j < 2; j++) {
      c.save();
      const f = t * .15 + j * Math.PI + .64;
      const u = unit * (j ? 1.32 : 1.72);
      const x = w * (.5 + .242 * Math.sin(f));
      const y = h * (.61 - .23 * Math.cos(f) + .065 * Math.sin(2 * f));
      c.translate(x, y);
      c.rotate(Math.atan2(.23 * Math.sin(f) + .13 * Math.cos(2 * f), .35 * Math.cos(f)) + 1.15);
      c.globalAlpha = (.23 + .115 * Math.sin(f * 2 + 1)) * (this.mobile ? .62 : 1);
      for (let k = 0; k < 18; k++) {
        const p = k / 18;
        const img = this.art.koi;
        const flick = Math.sin(t * 3.2 - 6 * p) * p * p * u * .115;
        c.drawImage(img, 0, p * img.height, img.width, img.height / 18,
          -.28 * u + flick, (p - .5) * u, .56 * u, u / 18 + .4);
      }
      c.restore();
    }
    for (let j = 0; j < 88; j++) {
      const phase = t * (.75 + (j % 5) * .19) + j * 2.31;
      const v = Math.sin(phase) ** 10;
      if (v < .04) continue;
      const x = w * (.5 + .435 * Math.cos(j * 15.86) ** 3) + 3 * Math.cos(phase);
      const y = h * (.12 + .86 * ((j * .6287) % 1)) + 2 * Math.sin(phase);
      const r = Math.max(1, unit / 53) * (1 + v);
      c.globalAlpha = v * .9;
      this.glow(x, y, r * 3, r * 3, '#ffdc89b3');
      c.fillStyle = '#ffffe7';
      c.beginPath();
      c.ellipse(x, y, r * .86, r * .38, -.22, 0, turn);
      c.fill();
      if (!(j % 4)) c.fillRect(x - .55, y - r * 1.25, 1.1, r * 2.5);
    }
    c.restore();
  }

  rock(game) {
    const { ctx: c, w, rockW: width, rockY: y, art, t } = this;
    const x = w / 2, h = width * .214;
    this.glow(x - width * .035, y + .41 * h, width * .62, h * .61, '#001818ed');
    this.reflection(art.stone, x, y + .5 * h, width, h * .72, .5);
    this.ripple(x, y + h * .28, width * .67, t * .18, .37);
    this.draw(art.stone, x, y + h * .03, width, h);
    for (const i of lanes) {
      if (game.steps[i] >= stone) continue;
      const place = this.pos(i, stone);
      const on = game.steps[i] === stone - 1 && game.down.has(i) && game.rest !== i;
      const r = width * .065;
      if (on) this.glow(place.x, y, r * 1.8, r, '#ffda68da');
      c.beginPath();
      c.ellipse(place.x, y, r, r * .41, 0, 0, turn);
      c.fillStyle = '#1a180f4d';
      c.fill();
      c.strokeStyle = on ? '#fff7ac' : '#ffe5a1c7';
      c.lineWidth = Math.max(1.1, width * .003);
      c.stroke();
    }
  }

  pad(i, row, scale, bloom = false) {
    if (!scale) return;
    const { ctx: c, t, art } = this;
    const p = this.pos(i, row);
    const w = Math.min(p.size * 1.38, .24 * this.bed * (1 - row * .04)) * scale;
    const y = p.y + Math.sin(i * 1.85 + t * 2.3) * 1.5;
    const img = bloom ? art.bloom : art.pad;
    this.ripple(p.x, y, w * .87, i * .26 + t * .5, .66);
    this.glow(p.x - w * .038, y + w * .08, w * .68, w * .29, '#001915db');
    this.reflection(img, p.x, y + w * .193, w * .88, .26 * w, .38);
    c.save();
    c.translate(p.x, y);
    c.rotate(.055 * Math.sin(i * 14 + t * 1.8));
    c.scale(i % 2 ? -1 : 1, 1);
    this.draw(img, 0, 0, w, .475 * w);
    c.restore();
  }

  splash(i, row, type) {
    this.fx.push({ i, row, type, age: 0 });
  }

  spray() {
    const c = this.ctx;
    for (const fx of this.fx) {
      const { x, y, size } = this.pos(fx.i, fx.row);
      const big = fx.type === 'fall';
      const p = fx.age / (big ? 1.16 : .74);
      if (p >= 1) continue;
      this.ripple(x, y, size * (big ? 1.6 : 1), p * .58, 1 - p);
      c.save();
      for (let j = 0; j < (big ? 44 : 16); j++) {
        const t = clamp(p * (1.2 + (j % 6) * .14));
        if (t === 1) continue;
        const dx = Math.cos(j * 15.7 + j * .39) * (.28 + .48 * t);
        const dy = .16 * Math.sin(j * 2.7) - arc(t) * (.19 + .47 * ((j * .623) % 1));
        const k = size * (big ? 1.63 : .84);
        const r = (.011 + j % 4 * .008) * k * (1 - t * .7);
        c.globalAlpha = 1 - t ** 2;
        c.beginPath();
        c.ellipse(x + k * dx, y + k * dy, r, r * 1.32, dx, 0, turn);
        c.fillStyle = '#c2ffffa1';
        c.fill();
        c.fillStyle = '#fffde3';
        c.fillRect(x + k * dx, y + k * dy - r, r * .83, r);
      }
      c.restore();
    }
    this.fx = this.fx.filter(f => f.age < 1.16);
  }

  frog(i, game) {
    const { ctx: c, art, t } = this;
    const row = game.steps[i];
    const flying = game.phase === 'flight' && i !== game.rest && row < stone;
    const lost = game.phase === 'lost' && game.fallen === i;
    const solo = game.phase === 'won' && game.soloist === i;
    const a = this.pos(i, row), b = this.pos(i, Math.min(row + 1, stone));
    const jump = flying ? leap(i, game.elapsed) : 0;
    const f = lost ? lerp(game.dropAt, .6, smooth(game.elapsed / .33)) : smooth(jump);
    const x = lerp(a.x, b.x, f);
    const base = lerp(a.y, b.y, f);
    const height = lost ? (1 - smooth(game.elapsed * 3)) * arc(game.dropAt) : arc(jump);
    const bob = Math.sin(t * 2.3 + i * 1.85);
    const onWater = row > 0 && row < stone;
    const y = base - height * a.size * (row === stone - 1 ? .48 : .86) + (onWater ? bob * 1.5 : 0)
      + (row === 0 ? this.pressed[i] * this.unit * .045 : 0);
    const blink = (t + i * 1.295) % (3.67 + i * .17) < .124;
    let img = blink ? art.blink : art.frog;
    let scale = 1, stretch = 1 + .021 * bob;
    if (game.phase === 'change' && game.elapsed < .24 && row) {
      stretch -= .17 * arc(game.elapsed / .24);
    }
    if (game.matched && game.held && i !== game.rest && row < stone) {
      stretch -= .23 * smooth(game.held / takeoff);
    }
    if (flying || lost) {
      img = jump > .91 ? art.frog : jump < .13 || jump > .81 ? art.back : art.leap;
      if (img === art.leap) stretch *= .75 + .25 * height;
      scale = .91 + .11 * height;
    }
    if (solo) {
      const beat = Math.max(0, game.elapsed - .4) % 4.2;
      const bend = smooth((beat - .38) / .45) - smooth((beat - 1.65) / .42);
      img = beat < .08 ? art.frog : bend > .55 ? art.bow : art.star;
      scale = 1 + .31 * smooth(game.elapsed * 2);
      stretch *= 1 - .22 * bend;
    } else if (game.phase === 'won' || (row === stone && game.down.has(i))) {
      stretch += .08 * Math.sin(8 * t + i);
    }
    if (lost && game.elapsed > .38) return;
    const w = lerp(a.size, b.size, f) * scale * (1.25 - stretch * .25) * (1 + .33 * this.zoom);
    const h = w * (img.height / img.width) * stretch;
    this.glow(x - w * .06, base, w * (.58 - .18 * height), w * .132, '#0e1306ea');
    if (onWater && !flying) this.reflection(img, x, y + w * .23, w * .89, h * .55, .24);
    c.save();
    c.translate(x, y);
    if (lost) {
      c.beginPath();
      c.rect(-w, -2 * h, 2 * w, 2 * h);
      c.clip();
      c.translate(0, h * smooth((game.elapsed - .17) / .21));
      c.rotate(game.elapsed * 2);
    }
    if (i % 2) c.scale(-1, 1);
    c.rotate(.016 * Math.sin(i * 9 + t * 1.7));
    this.draw(img, 0, -.45 * h, w, h);
    c.restore();
  }

  confetti(elapsed) {
    const { ctx: c, rockW, rockY, w } = this;
    c.save();
    for (let i = 0; i < 58; i++) {
      const p = clamp((elapsed - (i % 7) * .088) / (2.15 + (i % 4) * .5));
      if (p === 1) continue;
      const x = w / 2 + Math.sin(i * 23) * rockW * (.23 + p * .6);
      const y = rockY - rockW * arc(p) * (.16 + (i % 5) * .05) + rockW * p * p * .5;
      const r = this.unit * .042;
      c.globalAlpha = arc(p);
      c.fillStyle = ['#ffec98','#f68f87','#fffff0'][i % 3];
      c.beginPath();
      c.ellipse(x, y, r, r * (.55 + .35 * Math.sin(i + 18 * p)), i + 12 * p, 0, turn);
      c.fill();
    }
    c.restore();
  }

  render(game, dt, time, reduced) {
    this.t = reduced ? 1 : time;
    this.zoom = game.phase === 'won' ? (reduced ? 1 : smooth(game.elapsed / .75)) : 0;
    this.rockY = this.h * lerp(this.mobile ? .303 : .275, .376, this.zoom);
    this.rockW = lerp(this.ledge, Math.min(this.ledge * 1.32, this.w * .93), this.zoom);
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.surface();
    this.rock(game);
    for (const i of lanes) {
      const row = game.steps[i];
      const down = game.down.has(i);
      const rest = game.rest === i;
      const fallen = game.phase === 'lost' && game.fallen === i;
      const jump = game.phase === 'flight' && !rest ? leap(i, game.elapsed) : 0;
      this.pressed[i] = clamp(this.pressed[i] + dt * (down ? 5.5 : -7));
      if (row < stone - 1 && !game.done && !rest && this.pressed[i]) {
        const growth = game.phase === 'change' ? smooth(game.elapsed / .32) : 1;
        this.pad(i, row + 1, growth * smooth(this.pressed[i]));
      } else if (!row && !down && !game.done) {
        const p = this.pos(i, 1);
        this.ripple(p.x, p.y, p.size * .64, .39 * this.t + .136 * i, .68);
      }
      if (row && row < stone && jump < .5 && !fallen) {
        this.pad(i, row, 1 - smooth(jump * 2), rest);
      }
    }
    for (const i of lanes) this.frog(i, game);
    if (reduced) this.fx.length = 0;
    else {
      this.fx.forEach(f => { f.age += dt; });
      this.spray();
      if (game.phase === 'won') this.confetti(game.elapsed);
    }
  }
}
