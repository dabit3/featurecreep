import { carrier, pigments, radius, tile } from './run.js';

const clamp = v => Math.max(0, Math.min(1, v));
const color = ink => pigments[ink]?.hex ?? '#bfeaff';
const noise = n => (Math.sin(n * 425.23 + 17.8) * 2673.8 % 1 + 1) % 1;
const cell = 192;

export async function loadGlass() {
  const files = ['horizon', 'dawn', 'phosphor', 'carriers', 'soul'];
  const images = await Promise.all(files.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    return image;
  }));
  return Object.fromEntries(files.map((key, i) => [key, images[i]]));
}

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function aura(tint) {
  const ctx = surface(160, 160);
  const blur = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  for (const [pos, a] of [[0, 'ff'], [.17, 'ad'], [.35, '49'], [.63, '13'], [1, '00']]) {
    blur.addColorStop(pos, tint + a);
  }
  ctx.fillStyle = blur;
  ctx.fillRect(0, 0, 160, 160);
  return ctx.canvas;
}

// Precompose the many glass facets below each landing surface, not the moving light.
function island(bank, texture) {
  const width = bank.end - bank.x;
  const ctx = surface(width * 2, 880);
  ctx.scale(2, 2);
  for (let x = 0; x < width; x += tile) {
    const n = (bank.x + x) / tile;
    for (let j = 0; j < 3; j++) {
      const left = x + j * 24;
      const height = 84 + 324 * noise(n + j * 129);
      ctx.fillStyle = '#01040d';
      ctx.fillRect(left, 34, 24, height);
      ctx.globalAlpha = .2 + noise(n * 7 + j) * .25;
      ctx.drawImage(texture, cell * 6 + j * 64, 0, 64, cell, left, 42, 24, height);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#89caff69';
      ctx.fillRect(left, 25, .8, height);
      ctx.fillStyle = '#86c2ff54';
      ctx.fillRect(left, 33 + height, 23, 1.6);
    }
    ctx.drawImage(texture, cell * 6, 0, cell, cell, x, 0, tile, tile);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 420);
  for (const [at, hex] of [[0, '00'], [.12, '44'], [.24, '8c'], [1, 'ff']]) shade.addColorStop(at, '#010510' + hex);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, 440);
  return ctx.canvas;
}

export class Display {
  constructor(canvas, art, run) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.glows = new Map();
    this.islands = run.banks.map(b => island(b, art.phosphor));
    this.lights = [];
    this.fx = [];
    this.t = 0;
    this.cy = 0;
    this.cx = run.x;
    this.restored = 0;
    this.ending = 0;
    this.resize();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w * h)));
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    const scale = Math.min(w / 545, h / 696);
    this.scale = scale * ratio;
    this.w = w / scale;
    this.h = h / scale;
  }

  flash(event) {
    this.fx.push({ ...event, at: this.t });
    if (event.kind === 'build') this.lights[event.ink] = this.t;
  }

  bloom(x, y, w, h, tint, amount) {
    if (!this.glows.has(tint)) this.glows.set(tint, aura(tint));
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= clamp(amount);
    ctx.drawImage(this.glows.get(tint), x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  sky(run, reduced) {
    const { ctx, w, h, art } = this;
    const progress = run.x / run.banks.at(-1).x;
    const width = Math.max(w * 1.22, h * art.horizon.width / art.horizon.height);
    const height = width * art.horizon.height / art.horizon.width;
    const offset = (width - w) * (.5 + (reduced ? 0 : (progress - .5) * .32));
    ctx.drawImage(art.horizon, -offset, (h - height) * .24, width, height);
    if (this.restored > 0) {
      ctx.globalAlpha = this.restored;
      ctx.drawImage(art.dawn, -(width - w) * .65, (h - height) * .38, width, height);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(5,10,27,' + (.2 * (1 - this.restored)) + ')';
    ctx.fillRect(0, 0, w, h);
    const time = reduced ? 0 : this.t;
    const shift = reduced ? 0 : this.cx;
    // Phosphor dust at different depths continues drifting as the camera follows the jump.
    for (let i = 0; i < 100; i++) {
      const depth = noise(i);
      const s = 1 + 5 * depth ** 4;
      const x = ((noise(i + 154) * w - shift * (.05 + depth * .39)) % w + w) % w;
      const y = (noise(i + 321) * h + time * depth * 40) % h;
      ctx.fillStyle = i % 3 ? '#b7d9ff' : color(i % 7);
      ctx.globalAlpha = .15 + depth * .48;
      ctx.fillRect(x, y, s, s);
      if (s > 4) this.bloom(x, y, 42, 42, ctx.fillStyle, .35);
    }
    ctx.globalAlpha = 1;
  }

  bridge(bank, built, charged, reduced) {
    const { ctx, art } = this;
    const tint = color(bank.ink);
    const elapsed = this.t - this.lights[bank.ink];
    const y = bank.y - 10;
    for (let x = bank.end; x < bank.lip; x += tile) {
      const i = (x - bank.end) / tile;
      const f = built ? (reduced ? 1 : clamp((elapsed - i * .052) * 6)) : 0;
      if (f < 1) {
        ctx.fillStyle = charged ? tint + '4d' : '#a5caff21';
        ctx.fillRect(x + 2, y + 1, tile - 5, 13);
        ctx.fillStyle = charged ? tint : '#ccdeff9c';
        ctx.fillRect(x + 3, y, tile - 7, 2);
        for (let k = 0; k < 5; k++) {
          const n = noise(k + i * 5);
          const dy = reduced ? n : (n + this.t * .25) % 1;
          ctx.globalAlpha = .6 * (1 - dy);
          ctx.fillRect(x + n * 62, y + 14 + 100 * dy, 5 + 8 * n, 6 + n * 22);
        }
        ctx.globalAlpha = 1;
      }
      if (!f) continue;
      const dy = y + (1 - f) ** 3 * 102;
      ctx.globalAlpha = f;
      ctx.drawImage(art.phosphor, bank.ink * cell, 0, cell, cell, x, dy, tile + .35, tile);
      ctx.globalAlpha = 1;
      this.bloom(x + tile / 2, dy + 26, 208, 175, tint, .46);
      if (f < 1) this.bloom(x + tile / 2, dy, 185, 245, '#ffffff', .85);
    }
    if (!built) return;
    ctx.fillStyle = '#ffffff';
    const left = bank.lip - 65;
    this.bloom(left + 13, bank.y - 4, 133, 112, '#ffffff', .78);
    for (let k = 0; k < 3; k++) {
      const y = bank.y - 43 - k * 10;
      ctx.globalAlpha = reduced ? 1 : .67 + Math.sin(this.t * 6 - k) * .31;
      ctx.beginPath();
      ctx.moveTo(left, y + 10);
      ctx.lineTo(left + 13, y);
      ctx.lineTo(left + 26, y + 10);
      ctx.lineTo(left + 26, y + 16);
      ctx.lineTo(left + 13, y + 7);
      ctx.lineTo(left, y + 16);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drone(bank, run, active) {
    const { ctx } = this;
    const { x, y } = carrier(bank, run.time);
    const tint = color(bank.ink);
    this.bloom(x, y, 254, 218, tint, .69);
    this.bloom(x, bank.y, 201, 65, tint, bank.high ? .3 : .75);
    ctx.drawImage(this.art.carriers, bank.ink * 256, 0, 256, 256, x - 51, y - 51, 102, 102);
    if (!active) return;
    const locked = run.reachable;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = locked ? '#fff' : tint;
    ctx.lineWidth = 3;
    const s = locked ? 51 : 60;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(s - 14, s);
      ctx.lineTo(s, s);
      ctx.lineTo(s, s - 14);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
    }
    const name = pigments[bank.ink].name.toUpperCase();
    ctx.textAlign = 'center';
    ctx.font = '28px "Jersey 10",monospace';
    const width = ctx.measureText(name).width + 26;
    if (bank.high && this.h < 920) {
      const dx = s + 10 + width / 2;
      ctx.translate(x + dx + width / 2 > this.left + this.w ? -dx : dx, s + 25);
    }
    ctx.fillStyle = '#020819d9';
    ctx.fillRect(-width / 2, -s - 39, width, 31);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, 0, -s - 17);
    ctx.fillStyle = tint;
    ctx.fillRect(-width / 2, -s - 10, width, 3);
    ctx.restore();
  }

  terrain(run, reduced) {
    const { ctx, left, w } = this;
    run.banks.forEach((bank, i) => {
      if (bank.lip < left || bank.x > left + w + 90) return;
      ctx.drawImage(this.islands[i], bank.x, bank.y - 10, bank.end - bank.x, 440);
      if (bank.ink !== -1) {
        this.bridge(bank, i < run.painted, i === run.index && run.ink >= 0, reduced);
        if (i >= run.painted && !(i === run.index && run.ink >= 0)) this.drone(bank, run, i === run.index);
      } else {
        for (let j = 0; j < 6; j++) {
          const x = bank.x + 32 + j * 22;
          const h = 130 + 45 * Math.sin(Math.PI * (j + .5) / 6);
          ctx.fillStyle = color(run.banks[j].ink);
          ctx.fillRect(x, bank.y - h, 12, h);
          this.bloom(x, bank.y - h / 2, 69, h * 2.8, ctx.fillStyle, .81);
        }
      }
      const lit = i > 0 && run.painted >= i;
      const tint = lit ? color(run.banks[i - 1].ink) : '#c4f6ff';
      this.bloom(bank.x + 10, bank.y, 106, 49, tint, .8);
      if (lit) {
        this.bloom((bank.x + bank.end) / 2, bank.y, 690, 158, tint, .42);
        // An incoming bridge switches the dead traces below the landing back on.
        const age = this.t - this.lights[run.banks[i - 1].ink];
        for (let x = bank.x + 12; x < bank.end; x += 24) {
          const height = 54 + 125 * noise(x);
          const fill = reduced ? 1 : clamp((age - .2 - (x - bank.x) / 680) * 2);
          ctx.fillStyle = tint;
          ctx.globalAlpha = .33;
          ctx.fillRect(x, bank.y + 54, 1.8, height * fill);
          ctx.globalAlpha = .9 * fill;
          ctx.fillRect(x - 2, bank.y + 54 + height * fill, 6, 4);
          ctx.globalAlpha = 1;
          this.bloom(x, bank.y + 54 + height * fill, 54, 110, tint, fill * .45);
        }
      }
      ctx.fillStyle = tint;
      ctx.fillRect(bank.x, bank.y - 10, bank.end - bank.x, lit ? 4 : 2);
    });
  }

  pixel(run, reduced) {
    const { ctx, art } = this;
    const { x, y, bank, ink } = run;
    const tint = color(ink);
    const recent = this.fx.findLast(f => f.kind === 'land');
    const hit = recent && !reduced ? clamp(1 - (this.t - recent.at) * 7) : 0;
    const squish = 1 + hit * .22 - (reduced ? 0 : .1 * clamp(-run.vy / 760));
    if (x < (run.rebuilt ? bank.lip : bank.end) + 12) {
      const contact = clamp(1 - (bank.y - y) / 190);
      this.bloom(x, bank.y + 3, 190, 62, tint, contact);
      ctx.save();
      ctx.translate(x, bank.y);
      ctx.scale(-run.face, -1);
      ctx.globalAlpha = .37 * contact;
      ctx.drawImage(art.soul, -29, -26, 58, 28);
      ctx.restore();
      ctx.fillStyle = '#010716a1';
      ctx.beginPath();
      ctx.ellipse(x, bank.y + 1, 29 - 9 * contact, 4, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (!reduced && Math.abs(run.vx) > 65) {
      for (let i = 0; i < 18; i++) {
        const d = (3 * this.t + noise(i)) % 1;
        const size = (1 - d) * 8 + 1;
        ctx.globalAlpha = 1 - d;
        ctx.fillStyle = ink < 0 ? color(i % 3) : tint;
        ctx.fillRect(x - run.vx * (.05 + .26 * d), y - 4 - noise(i + 30) * 30 - run.vy * d * .05, size * 1.7, size);
      }
      ctx.globalAlpha = 1;
    }
    this.bloom(x, y - 27, 200, 194, tint, ink < 0 ? .54 : 1);
    ctx.save();
    ctx.translate(x, y - 27 / squish);
    ctx.scale(-run.face * squish, 1 / squish);
    if (!reduced) ctx.rotate(run.grounded ? -.036 * Math.abs(run.vx) / 334 : run.vy * .00037);
    ctx.drawImage(art.soul, -29, -28, 58, 57);
    ctx.restore();
    if (ink >= 0) {
      this.bloom(x, y - 16, 139, 108, tint, .62);
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * .4 + (reduced ? 0 : this.t * 4);
        const px = x + Math.cos(a) * 47;
        const py = y - 32 + Math.sin(a) * 24;
        this.bloom(px, py, 62, 62, tint, .96);
        ctx.fillStyle = tint;
        ctx.fillRect(px - 5, py - 5, 10, 10);
        ctx.fillStyle = '#fff';
        ctx.fillRect(px - 5, py - 5, 6, 2);
      }
    }
  }

  erase(run, reduced) {
    const { ctx, left, top, h } = this;
    if (run.outcome === 'restored') return;
    // Once the wave is offscreen, keep its faint interference at the bezel.
    const margin = 58;
    const wall = run.wall + (reduced ? 0 : this.ending * 285);
    const distance = Math.max(0, left + margin - wall);
    const x = distance ? left + margin * Math.exp(-distance / 76) : wall;
    ctx.save();
    ctx.globalAlpha = 1 - .58 * clamp(distance / 200);
    const edge = ctx.createLinearGradient(x - 130, 0, x + 105, 0);
    for (const [offset, hex] of [[0, '#010109'], [.46, '#1f0110'], [.56, '#e00b3b9a'], [1, '#ef001800']]) {
      edge.addColorStop(offset, hex);
    }
    ctx.fillStyle = edge;
    ctx.fillRect(left, top, x + 110 - left, h);
    const t = reduced ? 0 : this.t;
    for (let k = Math.floor(top / 12); k < (top + h) / 12; k++) {
      const y = k * 12;
      const n = noise(k + Math.floor(t * 10) * 316);
      const dx = 12 * Math.round((n - .5) * 4);
      ctx.fillStyle = '#010109';
      ctx.fillRect(x - 87, y, 83 + dx, 12.6);
      ctx.fillStyle = n > .75 ? '#ffadb5' : '#ff1a4e';
      ctx.fillRect(x - 5 + dx, y, 4 + n * 9, 12.4);
      ctx.fillStyle = '#ff084c88';
      ctx.fillRect(x - 72 + dx, y, n * 52, 2 + n * 7);
      ctx.fillStyle = '#040310b5';
      ctx.fillRect(x + 6 + dx, y, 40 * n, 10);
      if (n > .76) ctx.fillRect(x + 39 + n * 39, y, 11, 11);
      if (k % 4 === 0) this.bloom(x + dx, y, 205, 163, '#ff1643', .83);
    }
    if (!reduced && distance < 80) {
      for (let i = 0; i < 24; i++) {
        const f = (t * 1.9 + noise(i)) % 1;
        const dx = 110 * (1 - f) ** 2;
        const y = run.bank.y + 72 * noise(i + 120) - f * 186 * noise(i + 50);
        ctx.fillStyle = color(i % 3);
        ctx.fillRect(x + dx, y, 3 + f * 12, 2 + 4 * noise(i + 100));
      }
    }
    ctx.restore();
  }

  sparks(run, reduced) {
    const { ctx } = this;
    this.fx = this.fx.filter(e => this.t - e.at < .78);
    for (const e of this.fx) {
      const age = this.t - e.at;
      const f = clamp(age / (e.kind === 'steal' ? .5 : .65));
      const tint = e.kind === 'deleted' ? '#ff204e' : color(e.ink);
      if (f === 1) continue;
      if (e.kind === 'steal') {
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.quadraticCurveTo((run.x + e.x) / 2, e.y - (reduced ? 0 : Math.sin(f * 7 + j) * 95), run.x, run.y - radius);
          ctx.globalAlpha = 1 - f;
          ctx.strokeStyle = j === 2 ? '#ffffff' : tint;
          ctx.lineWidth = [15, 8, 3][j] * (1 - f);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      this.bloom(e.x, e.y, 160, 100, tint, 1 - f);
      if (reduced) continue;
      const light = e.kind === 'jump' || e.kind === 'land';
      for (let i = 0; i < (light ? 9 : 43); i++) {
        const phi = noise(i) * Math.PI * 2;
        const r = f * (30 + noise(i + 88) * (light ? 58 : 210));
        const size = (light ? 6 : 12) * (1 - f);
        ctx.globalAlpha = 1 - f;
        ctx.fillStyle = e.kind === 'restored' ? color(i % 6) : i % 4 === 0 ? '#ffffff' : tint;
        ctx.fillRect(e.x + Math.cos(phi) * r, e.y + Math.sin(phi) * r + f * f * 75, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }

  draw(run, dt, reduced) {
    const { ctx, w, h } = this;
    this.t += dt;
    if (run.outcome) this.ending += dt;
    this.cx += (run.x - this.cx) * (reduced ? 1 : 1 - Math.exp(-15 * dt));
    this.cy += (run.bank.y - this.cy) * (1 - Math.exp(-6 * dt));
    const target = run.outcome === 'restored' ? 1 : run.painted * .055;
    this.restored += (target - this.restored) * (reduced ? 1 : 1 - Math.exp(-3.2 * dt));
    const follow = Math.min(485, w * .356);
    const finish = run.outcome === 'restored' ? (reduced ? 1 : 1 - Math.exp(-4 * this.ending)) : 0;
    this.left = this.cx - follow - finish * (w * .68 - follow);
    this.top = this.cy - h * (h > 900 ? .55 : .605);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.sky(run, reduced);
    ctx.save();
    ctx.translate(-this.left, -this.top);
    this.terrain(run, reduced);
    if (run.outcome !== 'deleted' || (!reduced && this.ending < .25)) this.pixel(run, reduced);
    this.sparks(run, reduced);
    this.erase(run, reduced);
    ctx.restore();
  }
}
