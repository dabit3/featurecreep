import { clamp, fallTime, warning } from './town.js';

// Pivots on the town square; all the other landmarks are in local porcelain pixels.
const buildings = [
  {
    art: 'cottage', x: 240, y: 708, width: 242, chimney: 127,
    eaves: 282, tiles: 'M4 252L84 265 302 18 210 24 174 63 172 97 111 177 82 168Z',
    roofs: [[6, 248, 85, 264, 301, 19, 515, 266], [174, 61, 210, 24, 301, 19]],
    windows: [[298, 185], [187, 399], [407, 393]], wreath: [299, 426],
  },
  {
    art: 'bakery', x: 500, y: 679, width: 236, chimney: 379,
    eaves: 287,
    roofs: [[9, 264, 258, 18, 511, 262]],
    windows: [[184, 405], [385, 402]], wreath: [387, 462],
  },
  {
    art: 'bell', x: 760, y: 708, width: 242,
    eaves: 350, tiles: 'M212 140L429 342 513 332 336 154 336 187 301 184 242 138Z',
    roofs: [[5, 338, 212, 139, 429, 342, 513, 332], [172, 55, 258, 3, 345, 55]],
    windows: [[218, 277], [110, 459], [329, 466]], wreath: [216, 482],
  },
];

const random = (min, max) => min + Math.random() * (max - min);
const tau = 2 * Math.PI;

function sprite(color, core) {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const ctx = image.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color);
  g.addColorStop(core, color);
  g.addColorStop(core + (1 - core) * .33, color + '50');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return image;
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (const [dx, dy] of [[.72, 0], [0, 1], [-.72, 0], [0, -1]]) {
    ctx.quadraticCurveTo(x, y, x + dx * r, y + dy * r);
  }
  ctx.fillStyle = '#fff8d4';
  ctx.fill();
}

function deposit(ctx, trace, height) {
  const path = new Path2D();
  path.moveTo(trace[0], trace[1]);
  for (let i = 2; i < trace.length; i += 2) {
    const dx = trace[i] - trace[i - 2];
    const dy = trace[i + 1] - trace[i - 1];
    const n = Math.ceil(Math.hypot(dx, dy) / 26);
    for (let j = 1; j <= n; j++) {
      path.lineTo(trace[i - 2] + dx * j / n, trace[i - 1] + dy * j / n + 3 * Math.sin(j * 8 + i));
    }
  }
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.save();
  ctx.translate(0, 5);
  for (const [light, scale, rise] of [['#45719399', 1, 0], ['#98bbd9', 1, .15], ['#daf1ff', .94, .18], ['#fff', .64, .28]]) {
    ctx.translate(0, -rise * height);
    ctx.lineWidth = height * scale;
    ctx.strokeStyle = light;
    ctx.stroke(path);
  }
  ctx.restore();
}

// Cache the uneven drifts in house coordinates, so they slide with the roof.
function snowcap(b, depth) {
  const canvas = document.createElement('canvas');
  canvas.width = 644;
  canvas.height = 495;
  const ctx = canvas.getContext('2d');
  ctx.translate(62, 90);
  const height = Math.min(68, 10 + 3.6 * depth);
  if (b.tiles) {
    const ice = ctx.createLinearGradient(260, 0, 260, b.eaves);
    ice.addColorStop(0, '#fff');
    ice.addColorStop(.7, '#d7eeff');
    ice.addColorStop(1, '#b2d2eb');
    ctx.fillStyle = ice;
    ctx.globalAlpha = Math.min(.95, depth * .13);
    ctx.fill(new Path2D(b.tiles));
    ctx.globalAlpha = 1;
  }
  b.roofs.forEach((trace, n) => deposit(ctx, trace, n ? height * .65 : height));
  return { canvas, depth };
}

export class Globe {
  static async load(canvas) {
    const art = {};
    await Promise.all(['globe', 'cottage', 'bakery', 'bell', 'inspector', 'happy', 'writing', 'wreath'].map(async name => {
      const image = new Image();
      image.src = new URL('./art/' + name + '.webp', import.meta.url);
      await image.decode();
      art[name] = image;
    }));
    return new Globe(canvas, art);
  }

  constructor(canvas, art) {
    this.ctx = canvas.getContext('2d');
    this.glass = canvas.parentElement;
    this.art = art;
    canvas.style.background = 'url("' + art.globe.src + '") center / cover';
    this.pearl = sprite('#f5fcff', .45);
    this.warm = sprite('#ffbf53', .06);
    this.shadow = sprite('#192c4d', .22);
    this.mist = sprite('#d5efff', .03);
    this.caps = [];
    this.dust = Array.from({ length: 204 }, (_, i) => ({
      x: random(50, 950), y: random(60, 780), vx: 0, vy: 0,
      size: i < 130 ? random(3, 10) : random(8, 17),
      phase: random(0, tau), drag: random(.55, 1.1),
    }));
    this.reset();
  }

  reset() {
    this.angle = this.speed = this.grip = this.wind = this.swirl = 0;
    this.lastDir = 1;
    this.puffs = [];
    this.t = 0;
    this.applause = this.topple = null;
    this.cheers = [-9, -9, -9];
    this.stop();
  }

  stop() {
    this.last = null;
  }

  lean(dir) {
    this.speed = clamp(this.speed + dir * 18, -38, 38);
  }

  react(name, i, direction) {
    if (name === 'shake') {
      this.lastDir = direction || -this.lastDir;
      this.speed = clamp(this.speed + this.lastDir * 33, -55, 55);
      this.wind = clamp(this.wind + this.lastDir * .8, -1, 1);
      this.swirl = Math.min(1, this.swirl + .6);
    }
    if (name === 'exact') this.cheers[i] = this.t;
    if (name === 'shift' || name === 'won') this.applause = this.t;
    if (name === 'tipped') this.topple = this.t;
    if (name === 'creak' || name === 'tipped' || name === 'brush') {
      buildings.forEach((b, roof) => {
        if (name === 'brush' ? i !== roof : !b.chimney) return;
        const x = b.x + ((b.chimney ?? 260) - 260) * b.width / 520;
        const y = b.y - this.art[b.art].height * b.width / 520;
        for (let j = 0; j < 15; j++) {
          this.puffs.push({ x, y, born: this.t, vx: random(-150, 150), vy: random(-180, -40), size: random(26, 80) });
        }
      });
    }
  }

  physics(dt) {
    // A damped spring for the pedestal, slower counter-flow for the liquid.
    this.speed += (this.grip * 2.8 - this.angle) * 135 * dt;
    this.speed *= Math.exp(-9 * dt);
    this.angle += this.speed * dt;
    this.wind *= Math.exp(-3.6 * dt);
    this.swirl *= Math.exp(-1.85 * dt);
    for (const f of this.dust) {
      const curl = Math.sin(this.t * 3 + f.y / 97 + f.phase);
      const drag = 1 - Math.exp(-dt * 4 * f.drag);
      const vx = 24 * curl - 580 * this.wind - this.angle * 17 + this.swirl * (480 - f.y) * 1.5;
      const vy = 40 + 4 * f.size + this.swirl * ((f.x - 500) * 1.4 - 175 + curl * 140);
      f.vx += (vx - f.vx) * drag;
      f.vy += (vy - f.vy) * drag;
      f.x = (f.x + f.vx * dt + 1000) % 1000;
      f.y = 35 + (f.y - 35 + f.vy * dt + 750) % 750;
    }
  }

  snow(front, won, still) {
    const { ctx } = this;
    const t = still ? 0 : this.t;
    for (let i = front ? 130 : 0; i < (front ? this.dust.length : 130); i++) {
      const f = this.dust[i];
      const shine = Math.sin(f.phase + t * 2.3);
      ctx.globalAlpha = (front ? .44 : .66) + .22 * shine;
      const r = f.size * (1 + .25 * shine);
      ctx.drawImage(won && i % 3 === 0 ? this.warm : this.pearl, f.x - r / 2, f.y - r / 2, r, r);
      if ((i % 16 === 0 || won && i % 4 === 0) && shine > .1) sparkle(ctx, f.x, f.y, r * shine);
    }
    ctx.globalAlpha = 1;
  }

  house(town, i, still) {
    const { ctx, t, art, cheers } = this;
    const b = buildings[i];
    const image = art[b.art];
    const w = b.width;
    const exact = town.exact(i);
    const tipping = town.tipped === i;
    const fall = tipping ? (still ? 1 : clamp((t - this.topple) * 2.1)) : 0;
    const jitter = still ? 0 : town.strain ** 2;
    const wobble = Math.sin(t * 21 + i * 1.9) * jitter * .2 - this.angle * .006;
    const dir = i === 0 ? 1 : -1;
    const pivot = dir * 197 * fall;
    const rotate = dir * (fall * fall * 1.28 + .05 * Math.sin(12 * fall));
    const width = w * (1.35 + fall * .6);
    ctx.globalAlpha = .66;
    ctx.drawImage(this.shadow, b.x - width / 2 + dir * 43 * fall, b.y - 31, width, 68);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(w / 520, w / 520);
    ctx.translate(pivot, 0);
    ctx.rotate(wobble + rotate);
    ctx.translate(-260 - pivot, -image.height);
    if (town.strain >= warning || tipping) {
      ctx.globalAlpha = tipping ? .75 : still ? .45 : .25 + .24 * Math.abs(Math.sin(t * 8));
      ctx.drawImage(this.warm, -95, -94, 720, image.height + 198);
      ctx.globalAlpha = 1;
    }
    const slip = dir * 77 * fall;
    if (!tipping) ctx.drawImage(image, 0, 0);
    else {
      const h = image.height - b.eaves;
      ctx.drawImage(image, 0, b.eaves, 520, h, 0, b.eaves, 520, h);
      ctx.drawImage(image, 0, 0, 520, b.eaves, slip, 12 * fall, 520, b.eaves);
    }
    if (town.depth[i]) {
      if (this.caps[i]?.depth !== town.depth[i]) this.caps[i] = snowcap(b, town.depth[i]);
      ctx.drawImage(this.caps[i].canvas, slip - 62, 12 * fall - 90);
    }
    ctx.globalCompositeOperation = 'screen';
    const glow = (exact ? .72 : .38) + (still ? 0 : .06 * Math.sin(t * 3 + i));
    for (const [x, y] of b.windows) {
      ctx.globalAlpha = glow;
      ctx.drawImage(this.warm, x - 132 + (y < b.eaves ? slip : 0), y - 136, 264, 272);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (exact) {
      const [x, y] = b.wreath;
      const size = 100 + (still ? 0 : 60 * Math.max(0, 1 - 2 * (t - cheers[i])));
      ctx.drawImage(art.wreath, x - size / 2, y - size / 2, size, size);
      const age = t - cheers[i];
      if (!still && age < 1.2) {
        ctx.globalAlpha = clamp(1.2 - age);
        for (let j = 0; j < 16; j++) {
          const angle = tau * j / 16;
          const r = 48 + age * 260;
          sparkle(ctx, x + r * Math.cos(angle), y + r * Math.sin(angle) - age * 142, 15 + 8 * Math.sin(j));
        }
      }
    }
    ctx.restore();
    ctx.globalAlpha = .32;
    ctx.drawImage(this.warm, b.x - w * .52, b.y - 36, w, 87);
    ctx.globalAlpha = 1;
  }

  deliveries(town) {
    const { ctx } = this;
    for (const f of town.flakes) {
      const b = buildings[f.roof];
      const u = 1 - f.remaining / fallTime;
      const drift = (f.direction || 1) * 120 * (1 - u) ** 2;
      const y = b.y - this.art[b.art].height * b.width / 520;
      for (let j = 0; j < 18; j++) {
        const x = b.x + (j - 8.5) * 11 + 25 * Math.sin(j * 8 + u * 6) - drift;
        const h = y - 240 * (1 - u) + 36 * Math.cos(j * 21 + u * 3) + 11 * Math.abs(j - 8.5) * u;
        const r = 5 + j % 6;
        ctx.drawImage(this.pearl, x - r, h - r, r * 2, r * 2);
      }
    }
  }

  inspector(town, still) {
    const { ctx, t, art } = this;
    const happy = this.applause !== null || t - Math.max(...this.cheers) < 1.4 && town.playing;
    const writing = town.writing || town.slip > 2 || town.phase === 'dismissed';
    const figure = writing ? art.writing : happy ? art.happy : art.inspector;
    const jump = still || !happy ? 0 : Math.abs(Math.sin(t * 6)) * 19;
    const angle = still ? 0 : writing ? Math.sin(t * 29) * .038 : Math.sin(t * 2) * .026;
    ctx.save();
    ctx.translate(379, 776);
    ctx.drawImage(this.shadow, -91, -20, 182, 41);
    ctx.translate(0, -jump);
    ctx.rotate(angle);
    ctx.drawImage(figure, -79, -175, 158, 175);
    if (writing && !still) {
      ctx.fillStyle = '#654334';
      for (let i = 0; i < 3; i++) {
        const progress = (t * 3 + i / 3) % 1;
        ctx.globalAlpha = 1 - progress;
        ctx.fillRect(18 - progress * 14, -53 + progress * 10, 6, 2);
      }
    }
    ctx.restore();
  }

  celebrate() {
    const { ctx, t, applause } = this;
    for (let j = 0; j < 3; j++) {
      const age = (t - applause - j * .28) % 2.6;
      if (age < 0 || age > 1.9) continue;
      const cx = [343, 637, 503][j], cy = [226, 191, 131][j];
      ctx.globalAlpha = clamp(1.8 - age);
      for (let k = 0; k < 30; k++) {
        const r = (1 - Math.exp(-age * 3.5)) * (k % 2 ? 88 : 60);
        const x = cx + r * Math.cos(tau * k / 30);
        const y = cy + r * Math.sin(tau * k / 30) + 19 * age ** 2;
        ctx.drawImage(j === 2 ? this.pearl : this.warm, x - 13, y - 13, 26, 26);
        sparkle(ctx, x, y, 6 + 4 * Math.sin(11 * age + k));
      }
    }
    ctx.globalAlpha = 1;
  }

  refract() {
    const { ctx, angle, art } = this;
    const ripple = this.swirl + Math.abs(angle) * .1;
    if (ripple < .02) return;
    const scale = art.globe.width / 1000;
    // Re-sample horizontal bands of the aurora under the moving waterline.
    for (let y = 60; y < 500; y += 16) {
      const offset = (Math.sin(y * .034 - this.t * 8) * 5 - angle * 3) * ripple;
      ctx.drawImage(art.globe, 0, y * scale, art.globe.width, 16 * scale, offset, y, 1000, 16.1);
    }
  }

  draw(town, now, still) {
    const { ctx } = this;
    const dt = this.last === null ? 0 : clamp((now - this.last) / 1000, 0, .06);
    this.last = now;
    this.t += dt;
    if (!still) this.physics(dt);
    else this.angle = this.speed = this.wind = this.swirl = 0;
    this.glass.style.transform = still || Math.abs(this.angle) < .01 ? '' :
      'translate(' + (this.angle * .36) + '%, ' + (-Math.abs(this.angle) * .36) + '%) rotate(' + this.angle + 'deg)';
    ctx.clearRect(0, 0, 1000, 1115);
    ctx.save();
    ctx.beginPath();
    ctx.arc(500, 498, 467, 0, tau);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(500, 430, 575, 405, 0, 0, tau);
    ctx.clip();
    if (!still) this.refract();
    this.snow(false, town.phase === 'won', still);
    if (town.phase === 'won' && !still) this.celebrate();
    for (const i of [1, 0, 2]) {
      if (town.tipped !== i) this.house(town, i, still);
    }
    if (town.tipped !== -1) this.house(town, town.tipped, still);
    this.inspector(town, still);
    if (!still) {
      this.deliveries(town);
      this.puffs = this.puffs.filter(p => this.t - p.born < 1);
      for (const p of this.puffs) {
        const age = this.t - p.born;
        const r = p.size * (age + .12);
        ctx.globalAlpha = .75 * (1 - age);
        ctx.drawImage(this.mist, p.x + age * p.vx - r, p.y + age * p.vy - r, r * 2, r * 2);
      }
    } else this.puffs.length = 0;
    this.snow(true, town.phase === 'won', still);
    ctx.restore();
  }
}
