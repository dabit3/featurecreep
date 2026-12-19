import { launchX, floor, ringY, drumY, sites, parts, laws } from './flight.js';

const tau = Math.PI * 2;
const green = '#75ffbf';
const cyan = '#55ecff';
const gold = '#ffcd51';

export const artUrl = id => new URL('./art/' + id + '.webp', import.meta.url).href;

export async function loadArt() {
  const art = {};
  const ids = ['workshop', 'pod', 'receiver', 'launcher', 'drum', 'plane', ...parts.map(p => p.id),
    ...[...parts, ...laws].map(item => 'scrap-' + item.id), ...sites.map(s => s.art)];
  await Promise.all(ids.map(async id => {
    const image = new Image();
    image.src = artUrl(id);
    await image.decode();
    art[id] = image;
  }));
  return art;
}

function sprite(ctx, image, x, y, size, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const height = size * image.height / image.width;
  ctx.drawImage(image, -size / 2, -height / 2, size, height);
  ctx.restore();
}

function disc(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function glow(ctx, x, y, radius, color, strength) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= strength;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(.35, color + '78');
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.restore();
}

function arc(ctx, x, y, radius, color, width, start = 0, length = tau) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, start, start + length);
  ctx.stroke();
}

function line(ctx, x, y, ex, ey, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex, ey);
  ctx.stroke();
}

export function preview(canvas, art, part, law, time, fitted) {
  const ctx = canvas.getContext('2d');
  const x = 320, y = (part?.id === 'toaster' ? 210 : 310) + 9 * Math.sin(2 * time);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (law) {
    glow(ctx, x, y, 246, law.color, .7);
    for (let i = 0; i < 3; i++) {
      const a = time * .6 + tau * i / 3;
      arc(ctx, x, y, 156, '#172529a0', 4, a, 1.68);
      arc(ctx, x, y, 156, law.color, 2, a, 1.68);
      disc(ctx, x + 156 * Math.cos(a), y + 156 * Math.sin(a), 6, law.color);
    }
  }
  const pulse = Math.max(0, 1 - fitted * 3);
  sprite(ctx, art[part?.id ?? 'pod'], x, y, 520 + pulse * 42, .03 * Math.sin(time * 2.4));
  if (law) {
    sprite(ctx, art['scrap-' + law.id], 489, 375, 100);
    glow(ctx, 489, 375, 68, law.color, .26);
  }
}

// Spread the flight coordinates to fit the sky without stretching the models.
// Reserve space below the launcher pivot for the toaster and its pedestal.
export function layout(width, height, top, bottom) {
  const scale = Math.min(width / 1040, (bottom - top) / 660);
  const sx = Math.min(1.5, width / (1040 * scale));
  const sy = Math.min(1.72, ((bottom - top) / scale - 210) / 450);
  return {
    scale, sx, sy, x: (width - 1000 * sx * scale) / 2,
    y: (top + bottom - (450 * sy + 210) * scale) / 2,
    width, height,
  };
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.reset();
  }

  reset() {
    this.trail = [];
    this.dust = [];
    this.kick = 0;
  }

  resize(top, bottom) {
    const { width, height } = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2, 2048 / Math.max(width, height));
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    const ctx = this.ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.frame = layout(width, height, top, bottom);
    this.trail.length = 0;
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#051316dd');
    shade.addColorStop(.24, '#08191c16');
    shade.addColorStop(.55, '#0b1c2000');
    shade.addColorStop(.82, '#061113ac');
    shade.addColorStop(1, '#061113f5');
    this.shade = shade;
  }

  aim(x, y, site) {
    const frame = this.frame;
    const dx = (x - frame.x) / (frame.scale * frame.sx) - launchX;
    const dy = site.start - (y - frame.y) / (frame.scale * frame.sy);
    return Math.round(Math.atan2(dy, Math.max(35, dx)) * 180 / Math.PI);
  }

  burst(x, y, color, n, vx = 0, vy = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * tau;
      const v = 30 + Math.random() * 180;
      this.dust.push({
        x, y, color, vx: vx + v * Math.cos(a), vy: vy + v * Math.sin(a),
        life: .32 + Math.random() * .46,
      });
    }
  }

  background(image, t, scroll, still, arrival) {
    const { ctx, frame: { width, height } } = this;
    const scale = Math.max(width / image.width, height / image.height) * 1.05;
    const w = image.width * scale, h = image.height * scale;
    const left = (width - w) / 2 - scroll * 15;
    const top = (height - h) / 2;
    ctx.drawImage(image, left, top, w, h);
    if (arrival > 0 && !still) {
      for (let i = 0; i < 21; i++) {
        const x = left + (.84 - i * .034) * w;
        const y = top + (.68 + .13 * Math.sin(i * 1.7) ** 2) * h;
        const lit = Math.min(1, Math.max(0, (arrival - .022 * i) * 7));
        glow(ctx, x, y, 21, gold, lit);
        disc(ctx, x, y, 1.8 * lit, '#fff6b4');
      }
    }
    ctx.fillStyle = this.shade;
    ctx.fillRect(0, 0, width, height);
    if (still) return;
    for (let i = 0; i < 35; i++) {
      const depth = (i % 5 + 1) / 5;
      const x = (i * 637.4 + t * (2 + 9 * depth)) % (width + 60) - 25 * depth * scroll;
      const y = .18 * height + i * 353.47 % (.64 * height) + 11 * Math.sin(i * 2 + t);
      disc(ctx, x, y, depth * 1.8, '#fff3ce73');
    }
  }

  scenery(site, time, t, law, won, part) {
    const { ctx, art, frame: { sx, sy, scale, width } } = this;
    const extent = width / scale;
    if (law.id === 'rubber') {
      const y = floor * sy;
      line(ctx, -extent, y + 14, 2 * extent, y + 14, '#241d17af', 9);
      line(ctx, -extent, y + 12, 2 * extent, y + 12, law.color, 3);
      ctx.setLineDash([14, 14]);
      line(ctx, -extent, y + 19, 2 * extent, y + 19, '#e07f22de', 5);
      ctx.setLineDash([]);
    }
    for (const drum of site.drums) {
      const x = drum[0] * sx, y = drumY(drum, time) * sy;
      const r = drum[2] * Math.sqrt(sx * sy);
      const travel = drum[3];
      if (travel) {
        const top = (drum[1] - travel) * sy, bottom = (drum[1] + travel) * sy;
        line(ctx, x, top, x, bottom, '#10212488', 6);
        ctx.setLineDash([6, 7]);
        line(ctx, x, top, x, bottom, '#feaf5b', 2);
        ctx.setLineDash([]);
      }
      disc(ctx, x + 3, y + 6, r, '#2212086e');
      sprite(ctx, art.drum, x, y, r * 2.13, t * .32);
      glow(ctx, x, y, r * .47, '#e8662a', .22 + .15 * Math.sin(t * 6));
    }

    const x = site.ring[0] * sx, y = ringY(site, time) * sy;
    if (site.ring[2]) {
      ctx.setLineDash([4, 8]);
      line(ctx, x, (site.ring[1] - site.ring[2]) * sy, x, (site.ring[1] + site.ring[2]) * sy, cyan, 4);
      ctx.setLineDash([]);
    }
    const size = scale < .6 ? 174 : 154;
    const inside = size * .31;
    disc(ctx, x, y, inside + 6, '#04356ad1');
    sprite(ctx, art.receiver, x, y, size);
    glow(ctx, x, y, 90, cyan, won ? .96 : .36);
    arc(ctx, x, y, inside, cyan, 3);
    for (let i = 0; i < 6; i++) {
      const angle = t * 1.6 + i * tau / 6;
      arc(ctx, x, y, inside - 6, '#cefff2', 1.7, angle, .36);
    }
    if (law.id === 'light') {
      for (let i = 0; i < 3; i++) {
        const cycle = (i / 3 + t * .55) % 1;
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * .7;
        arc(ctx, x, y, 235 - cycle * 158, law.color, 2.5, 2.37, 1.55);
      }
      ctx.globalAlpha = 1;
    }
    const pad = launchX * sx;
    const deck = site.start * sy + (part === 'toaster' ? 1.17 : .58) * this.diameter;
    const h = 156 * art.launcher.height / art.launcher.width;
    sprite(ctx, art.launcher, pad, deck + .36 * h, 156);
    glow(ctx, pad, deck + .81 * h, 42, cyan, .26 + .08 * Math.cos(t * 8));
    if (time < .3) {
      ctx.save();
      ctx.translate(pad, deck + 6);
      ctx.scale(1, .2);
      disc(ctx, 0, 0, 39, '#140f0d88');
      ctx.restore();
    }
  }

  pickups(site, mask, t) {
    const { ctx, art, frame: { sx, sy, scale } } = this;
    const r = scale < .6 ? 36 : 28;
    site.plans.forEach(([px, py], i) => {
      if (mask & (1 << i)) return;
      const x = px * sx, y = py * sy;
      const bob = Math.sin(t * 2.6 + i);
      glow(ctx, x, y, r * 2, gold, .65);
      disc(ctx, x, y, r + 3, '#331902c9');
      arc(ctx, x, y, r, '#ffce51', 3);
      sprite(ctx, art.plane, x, y + 2 * bob, r * 1.85, .12 * bob);
    });
  }

  forecast({ samples, coast }, time) {
    const { ctx, frame: { sx, sy, scale } } = this;
    const weight = Math.max(1, .56 / scale);
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i];
      if (a.time < time) continue;
      const b = samples[i + 1];
      if (!coast && a.fire && b?.fire) {
        line(ctx, a.x * sx, a.y * sy, b.x * sx, b.y * sy, '#092e28e6', 13 * weight);
        line(ctx, a.x * sx, a.y * sy, b.x * sx, b.y * sy, '#3ce39f', 7 * weight);
      }
    }
    for (let i = 1; i < samples.length; i++) {
      const p = samples[i];
      const boost = !coast && p.fire;
      if (p.time < time || (i % 2 && !boost)) continue;
      disc(ctx, p.x * sx, p.y * sy, 6.8 * weight, '#102324ee');
      disc(ctx, p.x * sx, p.y * sy, 4.2 * weight, boost ? green : '#fff8df');
    }
  }

  get diameter() {
    return this.frame.scale < .6 ? 66 : 60;
  }

  pod(flight, law, active, won, t, elapsed, still) {
    const { ctx, art, trail, diameter, frame: { sx, sy } } = this;
    const { part, vx, vy, fired, time, angle } = flight;
    const x = flight.x * sx, y = flight.y * sy;
    const engine = fired !== null && time - fired < (part === 'fan' ? 1 : .32);
    if (active && !still) {
      if (!flight.result) trail.push([x, y]);
      if (trail.length > 19 || flight.result) trail.shift();
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        const life = i / trail.length;
        ctx.globalAlpha = life * .84;
        line(ctx, ...a, ...b, law.color, 7 * life);
        if (i % 2) disc(ctx, a[0], a[1] + Math.sin(i + t * 6) * 7, life * 2.8, '#fffade');
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    if (won && !still) {
      const k = Math.max(0, 1 - elapsed * 2.6);
      const gate = flight.site.ring[0] * sx;
      const center = ringY(flight.site, time) * sy;
      ctx.translate(gate + (x - gate) * k * k, center + (y - center) * k * k);
      ctx.scale(k, k);
    } else if (flight.result === 'drum' && !still) {
      ctx.translate(x - vx * elapsed * .32, y + elapsed * (342 * elapsed - 100));
      ctx.rotate(-elapsed * 4.8);
    } else {
      ctx.translate(x, y);
    }
    ctx.rotate(active ? Math.atan2(vy * sy, vx * sx) * .44 : -angle * .004);
    if (engine && !still) {
      if (part === 'fan') {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            const d = (t * 3 + i / 4) % 1;
            const dx = side * (diameter * .8 + d * 12);
            line(ctx, dx, -38 + d * 76, dx, -21 + d * 76, '#defff9aa', 2);
          }
        }
      } else if (part === 'kettle') {
        for (let i = 0; i < 11; i++) {
          const d = (t * 5 + i / 11) % 1;
          ctx.globalAlpha = (1 - d) * .7;
          disc(ctx, -diameter * 1.23 - d * 96, -diameter * .68 - d * 21 + Math.sin(i) * d * 13, 5 + d * 22, '#fff8e0');
        }
        ctx.globalAlpha = 1;
      } else {
        glow(ctx, -9, diameter, 47, '#ff833a', .84);
      }
    }
    const bob = !active ? 2 * Math.sin(t * 2.4) : 0;
    glow(ctx, 0, 0, diameter, law.color, .52);
    if (engine && !still && part === 'toaster') {
      const spring = Math.sin((time - fired) / .32 * Math.PI);
      ctx.scale(1 - spring * .08, 1 + spring * .18);
    }
    sprite(ctx, art[part], 0, bob, 2.68 * diameter);
    arc(ctx, 0, bob, diameter * .55, law.color, 2, t * 1.5, 1.5);
    if (part === 'fan' && engine && !still) {
      ctx.translate(0, -.97 * diameter);
      ctx.scale(1, .23);
      for (let i = 0; i < 3; i++) {
        const start = t * 16 + i * tau / 3;
        arc(ctx, 0, 0, diameter * .76, '#fff8d660', diameter * .44, start, 1.54);
        arc(ctx, 0, 0, diameter * .99, '#ffc88fbe', 4, start, .85);
      }
    }
    ctx.restore();
  }

  draw(flight, law, forecast, active, t, dt, elapsed, still) {
    const { ctx, frame, dust } = this;
    const { site, time, result } = flight;
    const won = result === 'lit';
    this.background(this.art[site.art], t, still ? 0 : (flight.x - launchX) / 860, still, won ? elapsed : 0);
    ctx.save();
    this.kick = still ? 0 : Math.max(0, this.kick - dt * 25);
    ctx.translate(frame.x, frame.y + this.kick * Math.sin(89 * t));
    ctx.scale(frame.scale, frame.scale);
    ctx.lineCap = 'round';
    this.scenery(site, time, t, law, won, flight.part);
    if (flight.fired === null && !result) this.forecast(forecast, time);
    this.pickups(site, flight.plans, t);
    this.pod(flight, law, active, won, t, elapsed, still);
    if (!still) {
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i];
        p.life -= dt;
        if (p.life <= 0) {
          dust.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 264 * dt;
        ctx.globalAlpha = Math.min(1, 3 * p.life);
        const x = p.x * frame.sx, y = p.y * frame.sy;
        line(ctx, x, y, x - p.vx * .04, y - p.vy * .04, p.color, 3);
      }
      ctx.globalAlpha = 1;
      if (won) {
        ctx.globalAlpha = Math.max(0, 1 - elapsed * 1.6);
        arc(ctx, site.ring[0] * frame.sx, ringY(site, time) * frame.sy, 70 + elapsed * 220, '#ccfff7', 4);
      }
    }
    ctx.restore();
  }
}
