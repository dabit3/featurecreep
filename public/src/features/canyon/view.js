import { arcPoint, dock, platforms, span, trajectory } from './crossing.js';

const tau = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const fade = n => clamp(1 - n, 0, 1);

export async function loadArt() {
  const art = {};
  await Promise.all(['west', 'east', 'bridge', 'socket', 'courier', 'leap'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function texture(width, height, paint) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  paint(surface.getContext('2d'));
  return surface;
}

// Pre-bake the silhouettes, shadows and scanline afterimages at atlas resolution.
function tile(atlas, index, ghost) {
  return texture(372, 432, ctx => {
    if (!ghost) {
      ctx.shadowColor = '#200d15f5';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 16;
    }
    ctx.drawImage(atlas, index % 6 * 372, Math.floor(index / 6) * 432, 372, 432, 0, 0, 372, 432);
    if (ghost) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#ffb629';
      ctx.fillRect(0, 0, 372, 432);
      ctx.fillStyle = '#fff4af';
      for (let y = 0; y < 432; y += 15) ctx.fillRect(0, y, 372, 4);
    }
  });
}

function halo(rgb) {
  return texture(128, 128, ctx => {
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(' + rgb + ',1)');
    glow.addColorStop(.28, 'rgba(' + rgb + ',.4)');
    glow.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export class CanyonView {
  constructor(canvas, terrain, art) {
    this.canvas = canvas;
    this.terrain = terrain;
    this.ctx = canvas.getContext('2d');
    this.art = art;
    this.tiles = Array.from({ length: 11 }, (_, i) => tile(art.bridge, i, false));
    this.ghosts = this.tiles.slice(0, 10).map((_, i) => tile(art.bridge, i, true));
    this.green = halo('155,255,49');
    this.amber = halo('255,146,8');
    this.shadow = halo('16,7,15');
    this.clock = 0;
    this.reset();
    this.resize();
  }

  reset() {
    this.lastLanding = this.won = -10;
    this.hover = null;
    this.sparks = [];
    this.deletions = [];
    this.trail = [];
    this.painted = null;
    this.canvas.style.cursor = 'pointer';
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.w = w;
    this.h = h;
    this.zoom = Math.max(w / span, Math.min(clamp(w / 670, .46, .61), h / 740));
    this.ratio = Math.min(devicePixelRatio, 2.5, 2600 / w, 2400 / h);
    this.terrain.style.width = this.zoom * span + 'px';
    this.terrain.width = Math.round(this.zoom * span * this.ratio);
    this.terrain.height = Math.round(h * this.ratio);
    this.painted = null;
    this.canvas.width = Math.round(w * this.ratio);
    this.canvas.height = Math.round(h * this.ratio);
    this.deck = h * (h < 520 ? .483 : h < 710 && w > 670 ? .431 : .46);
    this.hover = null;
  }

  camera(game) {
    const scale = this.w / span;
    const amount = this.reduced ? 0 : clamp(game.elapsed / .44, 0, 1);
    const ease = amount * amount * (3 - 2 * amount);
    this.sx = scale + (this.zoom - scale) * ease;
    this.sy = Math.min(this.h / (this.h < 520 ? 850 : 804), Math.max(.32, this.sx));
    this.offset = clamp(game.x * this.sx - this.w * .32, 0, this.sx * span - this.w);
    this.size = clamp(this.sy / this.sx, .74, 1.22);
  }

  hit(clientX, clientY) {
    const bounds = this.canvas.getBoundingClientRect();
    const x = (clientX - bounds.left + this.offset) / this.sx;
    const y = (clientY - bounds.top - this.deck) / this.sy;
    if (y < -135 || y > 195) return null;
    if (x >= dock.left - 18) return dock;
    if (x <= platforms[0].right + 12) return platforms[0];
    return platforms.slice(1, -1).reduce((a, b) =>
      Math.abs(a.center - x) < Math.abs(b.center - x) ? a : b);
  }

  glow(image, x, y, w, h, alpha = 1) {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 1;
  }

  burst(x, y, n, power, good = false) {
    if (this.reduced) return;
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * tau;
      const speed = Math.random() * power;
      this.sparks.push({ x, y, start: this.clock, life: .26 + Math.random() * .5,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - power * .46,
        color: i % 3 === 0 ? '#fff9d8' : good ? '#baff58' : '#ffbb33' });
    }
  }

  event(name, platform, game) {
    this.hover = null;
    if (name === 'erase') {
      this.deletions.push({ platform, start: this.clock });
      this.burst(platform.center, 56, 34, 240);
    } else if (name === 'jump') {
      this.burst(game.x, game.y, 12, 115);
    } else if (name === 'land') {
      this.lastLanding = this.clock;
      this.burst(game.x, game.y, 16, 105);
    } else if (name === 'won') {
      this.won = this.clock;
      this.burst(1500, -87, 100, 540, true);
    }
  }

  rock(ctx, isEast) {
    const width = 219;
    const top = -30;
    const height = Math.max(720, (this.h - this.deck) / this.sy - top);
    const image = isEast ? this.art.east : this.art.west;
    const x = isEast ? 1394 : 206 - width;
    // Keep the steel deck and cable loops at a constant scale on tall phones.
    ctx.drawImage(image, 0, 0, image.width, 630, x, top, width, 295);
    ctx.drawImage(image, 0, 629, image.width, image.height - 629, x, top + 294, width, height - 294);
    ctx.globalAlpha = .54;
    ctx.drawImage(this.amber, (isEast ? 1419 : 181) - 28, 0, 57, 32);
    ctx.globalAlpha = 1;
  }

  // Pan the cached world on narrow screens. Only a zoom or deletion changes it.
  terrainLayer(game) {
    if (this.painted?.offset !== this.offset) {
      this.terrain.style.transform = 'translateX(' + -this.offset + 'px)';
    }
    const repaint = this.painted?.scale !== this.sx || this.painted?.letters !== game.letters;
    this.painted = { offset: this.offset, scale: this.sx, letters: game.letters };
    if (!repaint) return;
    const ctx = this.terrain.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.terrain.width, this.terrain.height);
    ctx.setTransform(this.sx * this.ratio, 0, 0, this.sy * this.ratio, 0, this.deck * this.ratio);
    this.rock(ctx, false);
    this.rock(ctx, true);
    for (const p of platforms) {
      if (!p.glyph || game.erased.has(p.id)) continue;
      const dot = p.glyph === '.';
      const y = p.y - (dot ? 8 : 4);
      ctx.drawImage(this.tiles[Math.min(p.id - 1, 10)], p.center - 62, y, 124, 144);
      ctx.globalAlpha = .32;
      ctx.drawImage(this.amber, p.center - 45, 110, 90, 27);
      ctx.globalAlpha = 1;
    }
  }

  bridge(game, time) {
    const ctx = this.ctx;
    for (const p of platforms) {
      if (p.glyph !== '.') continue;
      const pulse = .5 + .5 * Math.cos(5.5 * time - p.id * 1.4);
      this.glow(this.amber, p.center, p.y + 27, 120, 112, .1 + .28 * pulse);
      this.glow(this.amber, p.center, 123, 56, 27, .55 * pulse);
    }
    const foot = game.ground;
    if (foot?.glyph) this.glow(this.green, foot.x, foot.y + 4, 92, 28, .75);
    this.deletions = this.deletions.filter(({ start }) => this.clock - start < 2);
    for (const { start, platform: p } of this.deletions) {
      const elapsed = this.clock - start;
      const age = elapsed / .62;
      const x = p.center;
      if (!this.reduced && age < 1) {
        ctx.globalAlpha = fade(age) * .8;
        for (let i = 0; i < 12; i++) {
          if (i / 12 < age * .85) continue;
          const dx = Math.sin(Math.floor(age * 16) + i * 12) * 21 * age;
          ctx.drawImage(this.ghosts[p.id - 1], 0, i * 36, 372, 33, x - 62 + dx, i * 12, 124, 11);
        }
        this.glow(this.amber, x, 55, 145, 178, fade(age * 1.8));
      }
      ctx.save();
      const scale = this.reduced ? 1 : .55 + .45 * fade(elapsed);
      ctx.translate(x, 56);
      ctx.scale(scale, scale);
      ctx.translate(-x, -56);
      this.glow(this.amber, x, 56, 158, 126, .8 * fade(elapsed / 2));
      ctx.globalAlpha = fade((elapsed - .32) / 1.68);
      ctx.beginPath();
      ctx.moveTo(x - 36, 56);
      ctx.lineTo(x - 19, 34);
      ctx.lineTo(x + 33, 34);
      ctx.lineTo(x + 33, 78);
      ctx.lineTo(x - 19, 78);
      ctx.closePath();
      ctx.fillStyle = '#3c1e15';
      ctx.fill();
      ctx.strokeStyle = '#ffdc67';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 3, 46); ctx.lineTo(x + 17, 66);
      ctx.moveTo(x - 3, 66); ctx.lineTo(x + 17, 46);
      ctx.stroke();
      ctx.restore();
    }
  }

  beacon(game, time) {
    const ctx = this.ctx;
    const on = game.phase === 'won';
    const pulse = .5 + .5 * Math.sin(5 * time);
    const glow = on ? this.green : this.amber;
    const height = 118 * this.size;
    const width = height * this.art.socket.width / this.art.socket.height;
    const x = 1512;
    const y = -height * .934;
    this.glow(this.shadow, x, 1, width * 2, 44);
    this.glow(glow, x, y, 99 + 65 * pulse, 126, .44);
    ctx.drawImage(this.art.socket, x - width / 2, -height, width, height);
    ctx.globalCompositeOperation = 'lighter';
    this.glow(glow, x, y, 90, 90, .32 + pulse * .4);
    this.glow(glow, x - width * .047, -height * .48, width * .87, height * .83, on ? .9 : .18 + pulse * .22);
    ctx.globalCompositeOperation = 'source-over';
    if (!on) return;
    ctx.strokeStyle = '#d4ff78';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const radius = (this.reduced ? i * 40 : (this.clock - this.won) * 340 + i * 80) % 240;
      ctx.globalAlpha = fade(radius / 240);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, tau);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.glow(this.green, x, y - 165, 62, 510, .64);
  }

  guide(game, time) {
    if (!game.ground || !game.active) return;
    const ctx = this.ctx;
    const target = this.hover || (game.phase === 'ready' && platforms[1]);
    if (!target || !game.canReach(target)) return;
    const arc = trajectory(game.x, game.y, target);
    ctx.strokeStyle = '#4a210c';
    ctx.fillStyle = this.hover ? '#caff64' : '#fff69a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const t = (i + time * 4 % 1) / 12;
      const [x, y] = arcPoint(game.x, game.y, arc, t);
      ctx.beginPath();
      ctx.arc(x, y - 7, 3.8, 0, tau);
      ctx.stroke();
      ctx.fill();
    }
    const x = target.x;
    const y = target.y - 8;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 12); ctx.lineTo(x + 12, y - 12);
    ctx.lineTo(x, y); ctx.closePath();
    ctx.stroke(); ctx.fill();
  }

  courier(game, time) {
    const ctx = this.ctx;
    const { x, y } = game;
    const flying = !game.ground;
    const walking = !flying && game.vx;
    const image = flying ? this.art.leap : this.art.courier;
    const land = fade((this.clock - this.lastLanding) / .16);
    const bounce = walking ? Math.abs(Math.sin(time * 22)) * 6 : 0;
    const stretch = this.reduced ? 1 : 1 - .16 * land + (flying ? 0 : Math.sin(time * 3.8) * .018);
    const height = (flying ? 94 : 100) * this.size;
    const width = height * image.width / image.height;
    if (!flying) this.glow(this.shadow, x, y + 1, width * 1.5, 24);
    if (!this.reduced && flying && game.vy < 350) {
      this.trail.push({ x, y, start: this.clock });
    }
    this.trail = this.trail.filter(p => this.clock - p.start < .15);
    for (const p of this.trail) {
      this.glow(this.amber, p.x, p.y - 5, 29, 20, .3 * fade((this.clock - p.start) / .15));
    }
    ctx.save();
    ctx.translate(x, y - bounce + 3);
    ctx.scale(game.facing * (2 - stretch), stretch);
    if (!this.reduced && flying) ctx.rotate(.001 * clamp(game.vy * .25, -140, 250));
    ctx.drawImage(image, -width / 2, -height, width, height);
    this.pack(game, width, height, flying);
    ctx.restore();
    if (land && !this.reduced) this.glow(this.amber, x, y, 158, 40, land);
  }

  pack(game, width, height, flying) {
    const ctx = this.ctx;
    const x = width * (flying ? -.370 : -.391);
    const y = height * (flying ? -.557 : -.490);
    const w = width * (flying ? .098 : .117);
    const h = height * (flying ? .279 : .261);
    const charge = game.phase === 'won' ? 0 : game.charge / 100;
    ctx.translate(x, y);
    if (flying) ctx.rotate(.201);
    ctx.fillStyle = '#101a26ed';
    ctx.fillRect(-w / 2, -h / 2, w, h * (1 - charge));
    if (charge) {
      const low = charge < .25;
      this.glow(low ? this.amber : this.green, 0, h * (1 - charge) / 2, 42, 60, .22 + charge * .22);
      ctx.fillStyle = low ? '#ff942c' : '#f4ffa9';
      ctx.fillRect(-w / 2, h * (.5 - charge), w, low ? h * charge : 1.4);
    }
  }

  draw(game, dt, reduced) {
    this.clock += dt;
    this.reduced = reduced;
    this.camera(game);
    this.terrainLayer(game);
    const ctx = this.ctx;
    const time = reduced ? 0 : this.clock;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (!reduced) {
      for (let i = 0; i < 72; i++) {
        const x = (i * .618 + time * (.003 + .001 * (i % 5))) % 1;
        const y = .28 + ((i * .137 + .012 * Math.sin(time * .7 + i)) % .68);
        ctx.fillStyle = 'rgba(255,225,155,' + (.28 + .21 * Math.sin(i + time * 2)) + ')';
        ctx.fillRect(x * this.w, y * this.h, 1 + i % 3, 1 + i % 2);
      }
    }
    ctx.translate(-this.offset, this.deck);
    ctx.scale(this.sx, this.sy);
    this.bridge(game, time);
    this.beacon(game, time);
    this.guide(game, time);
    this.courier(game, time);
    this.sparks = this.sparks.filter(p => this.clock - p.start < p.life);
    for (const p of this.sparks) {
      const t = this.clock - p.start;
      ctx.globalAlpha = fade(t / p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x + p.vx * t, p.y + p.vy * t + 360 * t * t, 4 + t * 8, 4);
    }
    ctx.globalAlpha = 1;
  }
}
