import { Cabinet, glow, gradient } from './cabinet.js';
import { drawClaw } from './claw.js';
import { clamp, ease } from './crossing.js';

export async function loadTown() {
  const art = {};
  const names = ['lagoon', 'market', 'midnight', 'tall', 'bridge', 'pier', 'oat', 'lamp', 'boat',
    'walker', 'cart', 'amp', 'lane', 'plane', 'ram', 'tram', 'goat', 'ramp', 'token'];
  await Promise.all(names.map(async name => {
    const img = art[name] = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
  }));
  await document.fonts.load('86px "Crane Slab"');
  return art;
}

const lerp = (a, b, t) => a + (b - a) * t;
const wave = t => Math.sin(Math.PI * clamp(t));
const TAU = Math.PI * 2;

function oval(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, TAU);
  ctx.fill();
}

function sprite(ctx, image, x, bottom, height, angle = 0) {
  const w = height * image.width / image.height;
  ctx.save();
  ctx.translate(x, bottom);
  ctx.rotate(angle);
  ctx.drawImage(image, -w / 2, -height, w, height);
  ctx.restore();
}

function flash(ctx, x, y, power, size) {
  if (power <= 0 || power >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - power;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const r = (0.65 + i % 5 * 0.24) * size * Math.sqrt(power);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * 0.72 + (power * power - power) * size;
    oval(ctx, px, py, size * 0.04, size * 0.04, i % 2 ? '#fffbc2' : '#ffb52c');
  }
  ctx.restore();
}

export class Town {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.sky = document.createElement('canvas');
    this.mirror = document.createElement('canvas');
    this.mirror.width = 640;
    this.mirror.height = 120;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.layout();
  }

  layout() {
    const w = this.w = this.canvas.clientWidth;
    const h = this.h = this.canvas.clientHeight;
    if (!w || !h) return;
    const scale = this.scale = Math.min(2.5, globalThis.devicePixelRatio || 1, Math.sqrt(3200000 / (w * h)));
    this.sky.width = this.canvas.width = Math.round(w * scale);
    this.sky.height = this.canvas.height = Math.round(h * scale);
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.cabinet = new Cabinet(this.ctx, scale);
    this.backdrop = '';
    this.size = Math.min(w / 15.3, h * 0.099);
    this.gap = w * 0.415;
    this.deck = h * 0.79;
    this.base = h * 0.855;
    this.pier = Math.min(w * 0.21, h * 0.52);
    this.signY = h * 0.468;
    this.walker = Math.min(h * 0.166, w * 0.16);
    this.arm = Math.min(this.size * 1.24, h * 0.098);
    this.railY = this.arm * 0.55;
  }

  signX(side) {
    return this.w / 2 + (side - 0.5) * this.gap;
  }

  tileX(game, stop) {
    const n = game.source.length;
    const from = this.signX(0) + (Math.min(n - 1, stop) - (n - 1) / 2) * this.size * 1.07;
    const to = this.signX(1) - (game.goal.length - 1) / 2 * this.size * 1.07;
    return lerp(from, to, clamp((stop - (n - 1)) / (game.slot - (n - 1))));
  }

  hit(game, x, y, dragging) {
    const pitch = this.size * 1.07;
    const low = this.signY + Math.max(this.size * 1.1, 24);
    if (y > low && !dragging) return game.canCross && y < this.base ? 'cross' : null;
    if (!game.free) return null;
    const source = this.tileX(game, 0);
    const tile = Math.max(0, Math.min(game.source.length - 1, Math.round((x - source) / pitch)));
    if (dragging || y < this.signY - Math.max(this.size * 1.1, 24)) {
      return game.held ? (x > this.w * 0.5 ? game.slot : game.missing) : tile;
    }
    if (game.held && Math.abs(x - this.signX(1)) <= (game.goal.length / 2 + 0.5) * pitch) return game.slot;
    if (Math.abs(x - this.signX(0)) <= (game.source.length / 2 + 0.5) * pitch) {
      return game.held ? game.missing : tile;
    }
    return null;
  }

  background(game, t) {
    const { ctx, sky, w, h, scale } = this;
    if (this.backdrop !== game.route.scene) {
      this.backdrop = game.route.scene;
      const face = sky.getContext('2d');
      face.setTransform(scale, 0, 0, scale, 0, 0);
      const img = this.art[w < h * 1.18 && !game.index ? 'tall' : this.backdrop];
      const width = Math.max(w, Math.min(w * 1.28, h * img.width / img.height));
      face.drawImage(img, (w - width) / 2, 0, width, h);
      face.fillStyle = gradient(face, 0, h, ['#040d24a6', '#14214805', '#091e3a25', '#04142a08', '#08253e44']);
      face.fillRect(0, 0, w, h);
      for (let i = 0; i < 85; i++) {
        const x = (i * 0.618034 % 1) * w;
        const y = (i * 0.451371 % 1) * h * 0.33;
        if (Math.abs(x - w / 2) > w * (0.55 - y / h)) continue;
        oval(face, x, y, 0.85, 0.85, '#fff7d494');
      }
    }
    ctx.drawImage(sky, 0, 0, w, h);
    // Reflect the city lights at different phases across the surface.
    for (let i = 0; i < 38; i++) {
      const sy = Math.floor((0.657 + i * 0.009) * sky.height);
      const dy = Math.ceil(0.009 * sky.height);
      const drift = Math.sin(i * 1.37 + t * 2.1) * 1.25 + Math.sin(i * 0.69 + t) * 1.8;
      ctx.drawImage(sky, 0, sy, sky.width, dy, drift, sy / scale, w, dy / scale);
    }
    for (let i = 0; i < 24; i++) {
      const x = ((i * 0.73) % 1) * w + Math.sin(i + t * 0.6) * 15;
      const y = (i * 0.329 % 1) * h * 0.6 + Math.sin(i * 7 + t * 0.4) * 10;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(i * 5.76 + t * 1.9);
      oval(ctx, x, y, 1.35, 1.35, '#ffeaa7');
    }
    ctx.globalAlpha = 1;
  }

  reflect(t) {
    const { ctx, w, h, canvas, mirror, base } = this;
    const water = mirror.getContext('2d');
    water.setTransform(1, 0, 0, -1, 0, mirror.height);
    water.drawImage(canvas, 0, canvas.height * 0.34, canvas.width, canvas.height * 0.515,
      0, 0, mirror.width, mirror.height);
    const height = (h - base) / 30;
    for (let i = 0; i < 30; i++) {
      const drift = 6 * Math.sin(i * 1.97 + t * 2.7) + 3 * Math.sin(i * 0.56 + t);
      ctx.globalAlpha = 0.38 - i * 0.008;
      ctx.drawImage(mirror, 0, i * 4, 640, 4, drift - 8, base + i * height, w + 16, height + 0.5);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 60; i++) {
      const x = (i * 0.819 % 1) * w;
      const y = base + (i * 0.321 % 1) * (h - base);
      ctx.fillStyle = i % 3 ? '#c0dff841' : '#ffe09669';
      ctx.fillRect(x, y, (5 + Math.sin(i * 153 + t * 2) * 5) * w / 660, 1);
    }
  }

  landing(x, home, t) {
    const { ctx, art, pier, deck, base, walker } = this;
    const height = (base - deck) * 1.45;
    const width = pier * 1.19;
    ctx.drawImage(art.pier, x - width * 0.5, base - height, width, height);
    if (home) {
      const post = x + Math.sign(home) * Math.min(pier * 0.26, this.w * 0.049);
      const lamp = walker * 1.31;
      sprite(ctx, art.lamp, post, deck + 3, lamp);
      glow(ctx, post, deck - lamp * 0.69, lamp * 0.5, '#ffa12e82');
      oval(ctx, post, deck + 3, lamp * 0.2, 3, '#ffd17b50');
    }
    if (home === 1) {
      const pole = x + walker * 0.03;
      const y = deck - walker * 1.07;
      ctx.fillStyle = '#e5ac54';
      ctx.fillRect(pole - 1, y, 2, deck - y);
      oval(ctx, pole, y, 3, 3, '#ffe28c');
      const r = walker * 0.38;
      ctx.beginPath();
      ctx.moveTo(pole + 1, y + 4);
      ctx.lineTo(pole - r, y + r * (0.5 + 0.09 * Math.sin(t * 4)));
      ctx.lineTo(pole + 1, y + r);
      ctx.fillStyle = '#ff492d';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#ffcc7b';
      ctx.stroke();
    }
  }

  person(x, y, stride, t, angle = 0, size = this.walker) {
    const { ctx, walker, art } = this;
    const cell = stride ? 1 + Math.floor(stride * 18) % 6 : 0;
    // The path rises away from the camera. Keep the hat below the sign's metal lip.
    const perspective = walker - Math.max(0, this.deck - y) * 0.48;
    const clearance = y - this.signY - 1.17 * this.size;
    const height = Math.min(perspective, clearance, size) * (stride ? 1 : 1 + 0.009 * Math.sin(t * 2.8));
    ctx.save();
    ctx.translate(x, y - (stride ? 0.017 * height * Math.abs(Math.sin(stride * Math.PI * 6)) : 0));
    ctx.rotate(angle);
    ctx.drawImage(art.walker, cell * 152, 0, 152, 200, -0.38 * height, -0.99 * height, 0.76 * height, height);
    ctx.restore();
  }

  prop(word, mid, t, sink = 0) {
    if (sink >= 1) return;
    const { art, ctx, deck, walker, gap } = this;
    const y = deck + walker * 0.22 + Math.sin(t * 1.6) * 1.6;
    const w = Math.min(walker * 1.26, gap * 0.52);
    const img = art[word.toLowerCase()];
    const angle = 0.028 * Math.sin(t * 2.6);
    ctx.save();
    ctx.globalAlpha *= 1 - sink;
    ctx.translate(mid, y + w * sink);
    ctx.rotate(angle + 0.6 * sink);
    oval(ctx, 0, 4, w * 0.69, w * 0.08, '#08122377');
    ctx.fillStyle = gradient(ctx, -w * 0.1, 1, ['#ffd288', '#723914', '#bb7736', '#281613']);
    ctx.fillRect(-w / 2, -w * 0.1, w, w * 0.14);
    sprite(ctx, img, 0, -w * 0.055, w * 0.8);
    ctx.restore();
  }

  crossing(word, left, progress, rider, t, depth) {
    const { ctx, art, gap, walker: man, deck, pier, base } = this;
    if (depth >= 1) return;
    const mid = left + gap * 0.5;
    const x = left + progress * gap;
    const travel = ease(clamp((progress - 0.19) / 0.62));
    const hull = mid + (travel - 0.5) * (gap - pier);
    const bob = Math.sin(t * 2.65) * 1.8;
    ctx.save();
    ctx.globalAlpha *= 1 - depth;
    if (word !== 'BRIDGE') ctx.translate(0, depth * man * 0.7);
    if (word === 'BRIDGE') {
      const w = gap - pier * 0.42;
      const h = Math.min(w * 0.25, this.h * 0.138);
      const start = mid - w / 2;
      // The two halves telescope under their respective quays.
      const half = art.bridge.width / 2;
      const span = 1 - depth;
      for (const side of [0, 1]) {
        ctx.drawImage(art.bridge, half * (side || depth), 0, half * span, art.bridge.height,
          start + w * (side - side * span / 2), deck - h * 0.855, w * span / 2, h);
      }
      if (rider) {
        const height = h * 0.54 * wave(((x - start) / w - 0.08) / 0.84);
        oval(ctx, x, deck - height, man * 0.2, 3, '#140f1880');
        this.person(x, deck - height, progress, t);
      }
    } else if (word === 'CART') {
      ctx.fillStyle = gradient(ctx, deck - 3, deck + 10, ['#fff2ab', '#8f451d', '#452117']);
      ctx.fillRect(left + pier * 0.4, deck - 3, gap - pier * 0.8, 13);
      const h = Math.min(man * 0.73, gap * 0.3);
      const cart = left + 0.3 * pier + progress * (gap - 0.6 * pier);
      if (rider) {
        const seated = Math.min(1, progress * 7, (1 - progress) * 7);
        this.person(lerp(x, cart, seated), deck - h * (0.48 * seated + wave(seated) * 0.38), 0, t);
      }
      sprite(ctx, art.cart, cart, deck, h, Math.sin(progress * 43) * 0.015);
    } else if (word === 'RAMP') {
      const h = Math.min(man * 0.52, gap * 0.17);
      const w = h * art.ramp.width / art.ramp.height;
      const lip = left + gap * 0.31 + w * 0.5;
      sprite(ctx, art.ramp, lip - w / 2, deck + h * 0.16, h);
      if (rider) {
        const climb = clamp(1 + (x - lip) / w);
        const air = clamp((x - lip) / (left + gap - lip));
        const rise = h * 0.84 * climb ** 2.5 * (1 - air) + wave(air) * man * 0.31;
        this.person(x, deck - rise, progress, t, -0.18 * climb * (1 - air));
      }
    } else {
      const jumping = progress < 0.19 || progress > 0.81;
      const board = Math.min(1, progress / 0.19, (1 - progress) / 0.19);
      const tram = word === 'TRAM';
      const boat = word === 'BOAT';
      const height = tram ? Math.min(man * 1.16, gap * 0.48) :
        boat ? Math.min(man * 0.65, gap * 0.2) : Math.min(man * 0.89, gap * 0.33);
      const y = tram ? deck + man * 0.03 :
        boat ? base - 2 + bob : deck + man * (0.12 - wave(travel) * 0.31);
      if (tram) {
        const cable = y - height * 0.94;
        const offset = pier * 0.23;
        ctx.fillStyle = gradient(ctx, cable, cable + 3, ['#fff2be', '#53342a', '#171421']);
        ctx.fillRect(left + offset, cable, gap - offset * 2, 3);
        for (const post of [left + offset, left + gap - offset]) {
          ctx.fillStyle = '#4e3729';
          ctx.fillRect(post - 2, cable, 4, deck - cable);
          ctx.fillStyle = '#dcad69';
          ctx.fillRect(post - 1, cable, 1, deck - cable);
          oval(ctx, post, cable, 3, 3, '#ffcd75');
        }
      }
      if (rider) {
        const px = lerp(x, hull + (tram ? height * 0.15 : 0), ease(board));
        const py = lerp(deck, y - height * (tram ? 0.14 : 0.35), board) - wave(board) * man * 0.26;
        this.person(px, py, jumping ? progress : 0, t, 0, tram ? lerp(man, height * 0.47, board) : man);
      }
      if (boat) {
        for (let i = 0; i < 7; i++) {
          const rip = (i / 7 + t * 0.55) % 1;
          oval(ctx, hull - (rip + 0.14) * height, base - 2 + Math.sin(i * 3.3 + t) * 4,
            height * 0.34 * rip, 1, '#c5faffb0');
        }
      }
      sprite(ctx, art[word.toLowerCase()], hull, y, height, boat ? bob * 0.018 : 0);
    }
    ctx.restore();
  }

  world(game, t, pan) {
    const { ctx, gap, w, deck, size, signY, cabinet } = this;
    ctx.save();
    ctx.translate(-gap * pan, 0);
    const falling = game.phase === 'fall';
    const effect = this.motion.matches ? 1 : clamp((game.elapsed - 0.4) / 0.41);
    for (let i = -1; i <= 1 + Math.ceil(pan); i++) this.landing(w / 2 + gap * i, i, t);

    const restoring = game.phase === 'place' && game.missing < 0;
    const retreat = restoring ? 1 - ease(effect) : game.missing === -1 ? 0 :
      falling ? ease(clamp(game.elapsed * 3)) : game.phase === 'pick' ? ease(effect) : 1;
    this.crossing(game.source, w / 2 - gap, clamp(game.hero), !falling && game.hero > 0 && game.hero < 1, t, retreat);
    if (game.built) {
      this.crossing(game.goal, w / 2, clamp(game.hero - 1), game.hero > 1 && game.hero < 2, t,
        game.phase === 'place' ? 1 - ease(effect) : 0);
    } else if (!game.inserted || game.right === 'GOAT') {
      this.prop(game.right, this.signX(1), t);
    } else {
      const sink = game.phase === 'place' ? ease(effect) : 1;
      this.prop(game.goal.slice(1), this.signX(1), t, sink);
      flash(ctx, this.signX(1), this.base, sink, size);
    }
    if (pan) this.prop(game.route.words[game.leg + 2].slice(1), this.signX(2), t);

    if (falling) {
      const x = w / 2 + (game.hero - 1) * gap;
      if (game.elapsed < 0.41) this.person(x, deck + (game.elapsed ** 2 * 8 - 0.3) * this.walker, 0, t, 0.42);
      flash(ctx, x, this.base, game.elapsed, size);
    } else if (Number.isInteger(game.hero)) {
      const x = w / 2 + (game.hero - 1) * gap;
      oval(ctx, x, deck + 1, this.walker * 0.22, this.walker * 0.046, '#240e0c88');
      this.person(x, deck, 0, t);
    }

    const left = game.source.split('');
    if (game.missing >= 0) left[game.missing] = ' ';
    const focus = game.built || game.inserted ? -1 : game.aim;
    const jolt = game.phase === 'reject' && !this.motion.matches ? Math.sin(game.elapsed * 38) * 0.1 * size * (1 - clamp(game.elapsed * 2)) : 0;
    const lit = game.result === 'won' ? 1.5 : 0.42;
    cabinet.sign(this.signX(0), signY, size, left.join(''), focus, game.leg % 2 === 0, t * lit % 1);
    cabinet.sign(this.signX(1) + jolt, signY, size, game.right.padStart(game.goal.length),
      focus === game.slot || game.held ? 0 : -1, game.leg % 2 === 1, (0.5 + t * lit) % 1);
    if (pan) {
      const next = game.route.words[game.leg + 2];
      cabinet.sign(this.signX(2), signY, size, ' ' + next.slice(1), -1, game.leg % 2 === 0, t * lit % 1);
    }
    if ((game.phase === 'pick' || game.phase === 'place') && effect > 0) {
      flash(ctx, this.tileX(game, game.aim), signY, effect, size);
      if (game.built) flash(ctx, this.signX(1), deck, effect, size);
    }
    ctx.restore();
  }

  crane(game, t, pan) {
    const { cabinet, ctx, w, size, arm, railY, signY } = this;
    cabinet.rail(w, railY, arm);
    const x = this.tileX(game, game.position) - pan * this.gap;
    const lift = game.extension;
    const rest = signY - size * 1.57;
    const y = lerp(rest, signY, lift);
    const moving = game.travel ? Math.sin(TAU * (1 - game.travel / game.duration)) * Math.sign(game.aim - game.origin) : 0;
    const swing = (Math.sin(t * 2.4) * 0.026 + moving * 0.083) * (1 - lift);
    const closed = ease(clamp((game.elapsed - 0.29) / 0.18));
    const grip = game.phase === 'pick' ? closed : game.phase === 'place' ? 1 - closed : Number(Boolean(game.held));
    if (game.held) {
      ctx.save();
      ctx.translate(x, railY);
      ctx.rotate(swing);
      cabinet.tile(0, y - railY, size, game.held, true);
      ctx.restore();
    } else if (game.free) {
      ctx.fillStyle = gradient(ctx, y - arm * 0.55, signY, ['#ffbf3600', '#ffcb4e99', '#ffed9c00']);
      ctx.beginPath();
      ctx.moveTo(x, y - arm * 0.55);
      ctx.lineTo(x + size * 0.46, signY - size * 0.63);
      ctx.lineTo(x - size * 0.46, signY - size * 0.63);
      ctx.fill();
    }
    drawClaw(ctx, x, railY, y, arm, grip, swing, Math.min(1, 0.48 + grip + 0.2 * Math.sin(t * 4)));
  }

  celebrate(game) {
    const { ctx, w, h } = this;
    const t = game.elapsed;
    for (let i = 0; i < 82; i++) {
      const p = t * (0.36 + i % 13 * 0.017);
      if (p > 1) continue;
      ctx.save();
      ctx.translate(w * ((i * 0.731) % 1), h * (p * p * 1.5 - (i % 5) * 0.095));
      ctx.rotate(i + p * 9);
      if (i % 8 === 0) sprite(ctx, this.art.token, 0, 0, this.size * 0.67);
      else {
        ctx.fillStyle = ['#f65224', '#ffcd44', '#fff6b2', '#4deed3'][i % 4];
        ctx.fillRect(0, 0, this.size * 0.14, this.size * 0.24 * Math.cos(t * 7.5 + i));
      }
      ctx.restore();
    }
  }

  paint(game, time) {
    if (!this.w || !this.h) return;
    const reduced = this.motion.matches;
    const t = reduced ? 0 : time;
    const pan = reduced ? 0 : game.pan;
    this.background(game, t);
    this.world(game, t, pan);
    this.reflect(t);
    this.crane(game, t, pan);
    if (game.result === 'won' && !reduced && game.elapsed < 3) this.celebrate(game);
  }
}
