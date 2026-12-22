import { bindTime, capacity, clamp, fallTime, siteX, warningTime } from './weather.js';
import { anemometer, coastline, ellipse, glint, mix, pennant, sea, wind } from './coast.js';

const tau = 2 * Math.PI;
const sand = ['#af6431', '#d99957', '#ffdc90', '#f4b261'];
const spray = ['#fffef3', '#abfcff', '#479fcb', '#f8fcff'];

export async function loadArt() {
  const art = {};
  const names = ['cloud', 'light', 'keep', 'keep-wet', 'tower', 'tower-wet',
    'idle', 'run', 'step', 'lead', 'pat', 'cove', 'vertical'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function shade(ctx, x, y, width, height, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const fill = ctx.createRadialGradient(0, 0, .12, 0, 0, 1);
  fill.addColorStop(0, color);
  fill.addColorStop(1, 'transparent');
  ellipse(ctx, 0, 0, 1, 1, fill);
  ctx.restore();
}

function bead(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.38);
  ctx.bezierCurveTo(x - 3.4 * r, y + 2 * r, x + 3.4 * r, y + 2 * r, x, y - 1.38 * r);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#074766';
  ctx.lineWidth = Math.max(1, r * .18);
  ctx.stroke();
  ellipse(ctx, x - r * .42, y, r * .17, r * .32, '#fff');
}

function meter(ctx, x, y, r, t, selected) {
  const danger = t.life <= 4;
  const color = danger ? '#ff6442' : t.wet ? '#28edff' : '#ffbd31';
  ellipse(ctx, x + 1, y + 2, r * 1.1, r * 1.1, '#692f1b80');
  ellipse(ctx, x, y, r * 1.11, r * 1.11, selected ? '#fff' : '#fff5cf');
  ellipse(ctx, x, y, r, r, danger ? '#88251b' : '#123e51');
  ctx.lineWidth = r * .18;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * .84, -tau / 4, tau * (t.life / t.max - .25));
  ctx.stroke();
  if (danger) {
    ctx.fillStyle = 'white';
    ctx.font = '800 ' + r * 1.22 + 'px "Rethink Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(Math.ceil(t.life), x, y + r * .4);
  } else {
    bead(ctx, x, y + r * .055, r * .43, color);
  }
}

export class Seaside {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.particles = [];
    this.clock = this.angle = this.flow = 0;
    this.resize(true);
  }

  get reduced() { return this.motion.matches; }

  resize(title) {
    const w = this.w = this.canvas.clientWidth;
    const h = this.h = this.canvas.clientHeight;
    const scale = this.scale = Math.min(devicePixelRatio, 2, Math.sqrt(2350000 / (w * h)));
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.portrait = w <= h;
    this.title = title;
    this.ground = title ? Math.min(h * .76, h - 90) : h * .727 - Math.max(0, (555 - h) * .13);
    this.keep = Math.min(h * (title ? (h < 360 ? .19 : .21) : .18), w * (this.portrait ? .172 : .123));
    this.turret = Math.min(this.keep * .74, w * .082);
    this.coast = coastline(this.art[this.portrait ? 'vertical' : 'cove'],
      this.canvas.width, this.canvas.height, this.ground * scale);
    this.particles.length = 0;
  }

  burst(type, t) {
    if (this.reduced) return;
    const wet = ['bind', 'miss', 'stop', 'refill'].includes(type);
    const count = type === 'crumble' ? 76 : 22;
    const x = type === 'refill' ? .093 : t.x;
    const y = this.ground - (type === 'bind' ? this.height(t) * .83 : 0);
    for (let i = 0; i < count; i++) {
      const speed = this.keep * (Math.random() + .4);
      this.particles.push({
        x: x * this.w, y, vy: -speed * (type === 'refill' ? 2 : 1),
        vx: (Math.random() - .5) * this.keep * 2,
        color: (wet ? spray : sand)[i % 4], age: 0,
        size: (Math.random() * .021 + .008) * this.keep,
      });
    }
  }

  height(t) { return t.flag < 0 ? this.turret : this.keep; }

  altitude(x, height) {
    const { w, h, portrait } = this;
    const top = Math.max(portrait ? (h > 610 ? 137 : 73) : (h > 610 ? 85 : 64), h * .135);
    const high = top + Math.min(.078 * h, .078 * w);
    const low = Math.max(high + .065 * h, this.ground - this.keep * 1.5 - h * .111);
    const dive = clamp((.245 - x) / .085) * clamp(1 - height / .48);
    return mix(mix(low, high, height), this.ground - .134 * h, dive);
  }

  draw(game, dt) {
    const { ctx, w, h, ground, title, reduced } = this;
    const { cloud, child, next } = game;
    const gust = Math.abs(game.wind);
    const breeze = title ? .23 : (next?.direction || 1) * (.16 + gust);
    if (!reduced) {
      this.clock += dt;
      this.angle += dt * (2 + gust * 16);
      this.flow += dt * (1 + gust * 1.6);
    }
    const time = this.clock;
    const light = 1 - cloud.water / capacity;
    const stacked = w < .8 * h;
    const cx = title ? (stacked ? .64 : .765) + Math.sin(time * .41) * .036 : cloud.x;
    const cy = title ? h * (stacked ? .43 : .247) : this.altitude(cx, cloud.height);
    const width = title ? Math.min(h * .5, w * (stacked ? .53 : .35)) :
      Math.min(h * .395, w * .38) * (1 - light * .17);
    sea(ctx, this, time);
    const forecast = next && game.time > next.start - warningTime;
    if (!reduced) wind(ctx, w, h, this.flow, Math.sign(breeze), title ? .37 : forecast ? .56 + .4 * gust : 0);
    anemometer(ctx, .17 * w, ground + h * .008, Math.min(w * .123, h * .134), this.angle);
    shade(ctx, cx * w, ground - this.keep * .05, width * .63, width * .127,
      'rgba(39, 45, 81, ' + (.43 - light * .18) + ')');
    if (!title) this.aim(game, cy, width);
    const childX = title ? .455 : child.x;
    this.builder(child, childX, !title && child.job, time);
    for (const t of game.towers) this.castle(t, 1, cx, breeze, game.time);
    if (child.job && child.pat > 0) this.castle(child.job, child.pat, cx, breeze, game.time);
    this.debris(game, dt);
    if (title) this.shower(cx * w, cy, ground, width, time);
    else this.rain(game);
    this.cloud(cx * w, cy, width, light, game);
    if (!title) {
      const normal = Math.max(8, Math.min(w * .028, h * .021, 22));
      const focus = game.target;
      for (const t of game.towers) {
        if (t.fall) continue;
        const crowded = game.towers.some(other => Math.abs(other.site - t.site) === 1);
        const r = crowded ? Math.min(normal, w * .019) : normal;
        const selected = t === focus;
        meter(ctx, w * t.x, ground + normal * 1.32 + 2, r * (selected ? 1.12 : 1), t, selected);
      }
    }
  }

  builder(child, x, job, time) {
    const { art, ctx, w, ground, keep } = this;
    const working = job && child.pat;
    const walking = job && !working;
    const step = Math.sin(time * 17);
    const stride = Math.abs(step) < .65 ? art.step : step > 0 ? art.run : art.lead;
    const image = working ? art.pat : walking ? stride : art.idle;
    const h = keep * (this.title ? 1.06 : .96) * image.height / art.idle.height;
    const width = h * image.width / image.height;
    const face = this.title ? 1 : child.face;
    ctx.save();
    ctx.translate(x * w, ground + .01 * keep);
    shade(ctx, .24 * keep, 0, keep * .56, keep * .07, '#5a2a16ab');
    shade(ctx, 0, 0, keep * .23, keep * .04, '#321d1ba8');
    ctx.scale(face, 1 + Math.sin(time * 3) * .009);
    if (walking) ctx.translate(0, -Math.abs(step) * keep * .04);
    if (working) ctx.rotate(Math.sin(child.pat * 4 * Math.PI) * .071);
    ctx.drawImage(image, -width * .5, -h, width, h);
    ctx.restore();
  }

  castle(t, progress, cx, breeze, time) {
    const { ctx, art, ground, w, clock, reduced } = this;
    const flag = t.flag >= 0;
    const name = flag ? 'keep' : 'tower';
    const image = art[name];
    const height = this.height(t);
    const width = height * image.width / image.height;
    const fall = t.fall ? clamp(t.fall.age / fallTime) : 0;
    const wet = t.wet ? clamp(t.life / 6) : 0;
    ctx.save();
    ctx.translate(t.x * w, ground);
    // Long cast shadow and the dark contact patch where packed sand meets the beach.
    ctx.save();
    ctx.transform(1, .06, -.8, -.19, 0, -2);
    shade(ctx, 0, -height * .36, width * .79, height * progress, '#592f29a6');
    ctx.restore();
    shade(ctx, 0, -height * .017, width * .68, height * .09, wet ? '#47211ddd' : '#683b24b5');
    if (wet) {
      ctx.globalAlpha = .5 * wet;
      ellipse(ctx, 0, -2, width * .59, height * .052, '#805339');
      ellipse(ctx, -width * .39, -2, width * .16, height * .009, '#fff5c8');
      ellipse(ctx, width * .44, 0, width * .09, height * .008, '#afdfe6');
      ctx.globalAlpha = 1;
    }
    if (t.fall) {
      const dir = t.fall.direction;
      ctx.translate(dir * width * .26, 0);
      ctx.rotate(dir * 1.56 * fall ** 2);
      ctx.translate(-dir * width * .26, 0);
      ctx.globalAlpha = 1 - .8 * fall ** 6;
    } else if (!reduced && t.life < 3) {
      ctx.rotate(Math.sin(36 * time) * .02 * (3 - t.life));
    }
    if (progress < 1) ctx.scale(.88 + progress * .12, Math.max(.02, progress));
    if (flag) {
      ctx.save();
      ctx.translate(0, -height * .953);
      pennant(ctx, t.flag, height * .49, this.flow, breeze);
      ctx.restore();
    }
    ctx.drawImage(image, -width / 2, -height, width, height);
    if (wet) {
      ctx.save();
      ctx.globalAlpha *= wet;
      ctx.drawImage(art[name + '-wet'], -width / 2, -height, width, height);
      if (t.life > bindTime - 1) {
        ctx.globalAlpha *= 1 + t.life - bindTime;
        ctx.fillStyle = '#aff8ff';
        for (let i = 0; i < 7; i++) {
          const p = (bindTime - t.life) * (1.2 + .4 * Math.sin(i * 23));
          const len = clamp(p, 0, .16) - clamp(p - .73, 0, .16);
          ctx.fillRect((i - 3) * width * .057, height * (Math.min(.9, p) - 1), width * .016, height * len);
        }
      }
      ctx.restore();
      const pulse = Math.max(0, Math.sin(clock * 5 + t.site));
      glint(ctx, -width * .19, -height * .86, height * .045 * pulse * wet);
      glint(ctx, width * .27, -height * .4, height * .026 * (1 - pulse) * wet);
    }
    const shadeStrength = clamp(1 - Math.abs(cx - t.x) * 8);
    if (shadeStrength) {
      ctx.globalAlpha *= shadeStrength * .25;
      ctx.drawImage(this.shadow(name), -width / 2, -height, width, height);
    }
    ctx.restore();
  }

  shadow(name) {
    const key = name + '-shade';
    if (!this.art[key]) {
      const image = this.art[name];
      const mask = document.createElement('canvas');
      mask.width = image.width;
      mask.height = image.height;
      const ctx = mask.getContext('2d');
      ctx.drawImage(image, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#243255';
      ctx.fillRect(0, 0, mask.width, mask.height);
      this.art[key] = mask;
    }
    return this.art[key];
  }

  aim(game, cy, width) {
    const { ctx, w, h, ground } = this;
    const t = game.target;
    const x = game.cloud.x * w;
    const dest = t ? t.x * w : x;
    const radius = Math.min(width * .2, w * .042);
    ctx.save();
    ctx.strokeStyle = '#fffce5';
    ctx.lineWidth = Math.max(1.8, h * .003);
    ctx.shadowColor = '#093c52';
    ctx.shadowBlur = 3;
    if (!game.offshore) {
      ctx.setLineDash([2, 8]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, cy + width * .23);
      ctx.lineTo(dest, ground - (t ? this.height(t) * (t.flag < 0 ? 1 : 1.5) : 3));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.ellipse(dest, ground - 2, t ? this.height(t) * .57 : radius, radius * .21, 0, 0, tau);
      ctx.stroke();
      if (game.shade) {
        ctx.strokeStyle = '#e98120';
        ctx.lineWidth *= 2;
        ctx.beginPath();
        ctx.ellipse(siteX(game.site) * w, ground - 2, radius, radius * .21, 0, -tau / 4, tau * (game.shade - .25));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  cloud(x, y, width, light, game) {
    const { art, ctx, clock, w, h, title } = this;
    const size = width * (1 + .017 * Math.sin(clock * 3.2));
    const height = size * art.cloud.height / art.cloud.width * (1 - .21 * light);
    ctx.save();
    const center = clamp(x, size * .51, w - size * .51);
    ctx.translate(center, y + Math.sin(clock * 2) * size * .016);
    ctx.rotate(this.reduced ? 0 : game.cloud.vx * -.14);
    ctx.drawImage(art.cloud, -size / 2, -height / 2, size, height);
    if (light > 0) {
      ctx.globalAlpha = light;
      ctx.drawImage(art.light, -size / 2, -height / 2, size, height);
    }
    ctx.restore();
    if (title) return;
    const r = Math.max(4.5, Math.min(11, h * .012, width * .04));
    const gauge = clamp(mix(x, center, .57), r * 7, w - r * 7);
    for (let i = 0; i < capacity; i++) {
      const px = gauge + (i - 2) * r * 2.68;
      const py = y + height * .42 + Math.cos((i - 2) * .87) * r * .46;
      bead(ctx, px, py, r, i < game.cloud.water ? '#31dbff' : '#f3f6fba8');
    }
    if (game.offshore && game.cloud.water < capacity && game.cloud.height < .27) {
      for (let i = 0; i < 27; i++) {
        const p = (i * .618 + clock * 1.64) % 1;
        const dx = Math.sin(i * 16 + p * 4) * width * .28 * (1 - p);
        ellipse(ctx, x + dx, mix(this.ground, y + height * .41, p), r * .36, r * .53, spray[i % 4]);
      }
    }
  }

  shower(x, y, bottom, width, time) {
    const { ctx } = this;
    ctx.save();
    ctx.lineWidth = Math.max(1, .005 * width);
    ctx.lineCap = 'round';
    for (let i = 0; i < 75; i++) {
      const p = (i * .381 + time * (1.22 + (i % 4) * .09)) % 1;
      const px = x + width * (Math.sin(i * 24) * .203 + p * .1);
      const py = mix(y + width * .12, bottom, p);
      ctx.strokeStyle = i % 2 ? '#e0fcff' : '#3da7ca';
      ctx.globalAlpha = Math.sin(p * Math.PI) * .77;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + .004 * width, py + .048 * width);
      ctx.stroke();
    }
    ctx.restore();
  }

  rain(game) {
    const { ctx, w, h, ground } = this;
    for (const drop of game.drops) {
      const start = this.altitude(drop.x, drop.height);
      const end = ground - (drop.target ? this.height(drop.target) * .87 : 0);
      const p = (drop.age / drop.duration) ** 1.6;
      const x = w * mix(drop.x, drop.target?.x ?? drop.x, p);
      const y = mix(start, end, p);
      const r = Math.min(w * .023, h * .017);
      for (let i = 0; i < 19; i++) {
        const py = mix(start, y, (i + .6) / 20);
        const px = x + r * Math.sin(i * 1.72) * 1.55;
        ellipse(ctx, px, py, .125 * r, r * .55, spray[i % 4]);
      }
      bead(ctx, x, y, r, '#22cfff');
    }
  }

  debris(game, dt) {
    const { ctx, ground, w, keep, clock } = this;
    for (const hit of game.impacts) {
      const p = hit.age / hit.duration;
      const x = mix(hit.from.x, hit.target.x, p) * w;
      shade(ctx, x, ground, keep * .39, keep * .064, '#64351a90');
      for (let i = 0; i < 58; i++) {
        const dx = Math.sin(i * 23 + p * 7) * keep * .23;
        const dy = (i % 9 + 1) * keep * .04 * Math.sin(p * Math.PI);
        const r = keep * (.01 + .042 * (i % 7) / 7);
        ellipse(ctx, x + dx, ground - dy, 1.26 * r, r, sand[i % 4]);
      }
    }
    if (this.reduced) return;
    ctx.save();
    const gust = Math.abs(game.wind);
    if (gust > .08) {
      ctx.globalAlpha = gust * .85;
      for (let i = 0; i < 125; i++) {
        const p = (i * .851 + clock * (.6 + .3 * Math.sin(i))) % 1;
        const x = w * (game.wind > 0 ? p : 1 - p);
        const y = ground - keep * (.17 + Math.sin(p * 7 + i) * .4) * gust;
        ctx.fillStyle = i % 3 ? '#fff2c1' : '#ca7736';
        ctx.fillRect(x, y, keep * .068, Math.max(.8, keep * .011));
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      p.vy += dt * keep * 4;
      p.x += dt * (p.vx + game.wind * keep);
      p.y += dt * p.vy;
      if (p.age > 1 || p.y > ground + 4) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - p.age;
      ellipse(ctx, p.x, p.y, p.size, p.size * 1.26, p.color);
    }
    ctx.restore();
  }
}
