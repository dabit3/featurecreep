import { clamp } from './floor.js';
import { slots } from './run.js';
import { shadow, gleam, oval } from './market.js';

const unit = 256 / 144;
const bank = 48;
const tau = 2 * Math.PI;
const scale = 1.16;
const heights = { melon: 30, bread: 39, cereal: 41, flour: 33, milk: 41 };

// 54° orthographic camera. The basket, contents and caster share one pivot.
function project(angle, right, forward, up) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return {
    x: c * right + s * forward,
    y: (s * right - c * forward) * .809016994 - up * .587785252,
  };
}

function wheelPosition(angle) {
  const hub = project(angle, -37, 42, 11);
  return {
    x: clamp(Math.round((72 + hub.x) * unit) - 32, 0, 192),
    y: clamp(Math.round((89 + hub.y) * unit) - 32, 0, 192),
  };
}

function cargo(ctx, art, item, position, size, tilt) {
  const icon = art[item.id];
  const h = heights[item.id] * size;
  const w = h * icon.width / icon.height;
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(tilt);
  ctx.drawImage(icon, -w / 2, -h * .76, w, h);
  ctx.restore();
}

export class Trolley {
  constructor(art) {
    this.art = art;
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 256;
    this.cell = sheet.getContext('2d');
  }

  pose(index, angle, shimmy) {
    if (this.lastIndex === index && this.lastPose === shimmy) return;
    const ctx = this.cell;
    ctx.clearRect(0, 0, 256, 256);
    const col = index % 8, row = Math.floor(index / 8);
    ctx.drawImage(this.art.cart, col * 256, row * 256, 256, 256, 0, 0, 256, 256);
    if (shimmy) {
      const { x, y } = wheelPosition(angle);
      ctx.clearRect(x, y, 64, 64);
      ctx.drawImage(this.art.caster, col * 64, (row + (shimmy > 0 ? 6 : 0)) * 64,
        64, 64, x, y, 64, 64);
    }
    this.lastIndex = index;
    this.lastPose = shimmy;
  }

  draw(ctx, run, t, reduced) {
    const { cart, stats, load, time, phase } = run;
    const moving = Math.hypot(cart.vx, cart.vy) > 16;
    const step = Math.round(cart.angle / tau * bank);
    const index = (step % bank + bank) % bank;
    const angle = step / bank * tau;
    const shake = reduced ? 0 : Math.sin(moving ? cart.wheel * 4 : t * 15);
    const kick = reduced ? 0 : cart.kick;
    const hub = project(angle, -37, 42, 10);
    const flying = [];
    ctx.save();
    ctx.translate(cart.x, cart.y);
    ctx.scale(scale, scale);
    ctx.rotate(cart.angle - angle + shake * .018 + kick * .09);
    ctx.save();
    ctx.rotate(angle);
    shadow(ctx, -4, 4, 48, 61, .58);
    ctx.restore();
    for (const x of [-27, 27]) {
      for (const y of [-32, 36]) {
        const contact = project(angle, x, y, 0);
        shadow(ctx, contact.x, contact.y, 16, 9, .61);
      }
    }
    if (moving || phase === 'ready') {
      oval(ctx, hub.x, hub.y + 2, 14 + shake, 10 + shake, '#ffb51b90');
      ctx.strokeStyle = '#b8340c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    this.pose(index, angle, Math.round(shake));
    ctx.drawImage(this.cell.canvas, -72, -89, 144, 144);
    if (load.length) {
      const contents = load.map((item, i) => {
        const [right, forward] = slots[i];
        const pos = project(angle, right, forward, i === 4 ? 53 : 42);
        const age = time - item.collected;
        const tilt = (i % 2 ? .14 : -.13) + .08 * Math.sin(angle) + kick * .4;
        if (!reduced && age < .33) {
          const f = age / .33;
          const jump = Math.sin(f * Math.PI);
          const from = { x: (item.x - cart.x) / scale, y: (item.y - cart.y - 17) / scale };
          flying.push({ item, size: 2.1 - f * 1.1, tilt: tilt + jump * .48,
            x: from.x * (1 - f) + pos.x * f, y: from.y * (1 - f) + pos.y * f - 55 * jump });
          return null;
        }
        if (!reduced && age < .52) pos.y -= 7 * Math.sin((age - .33) * 16);
        return { item, pos, tilt };
      }).filter(Boolean).sort((a, b) => a.pos.y - b.pos.y);
      for (const obj of contents) cargo(ctx, this.art, obj.item, obj.pos, 1, obj.tilt);
      ctx.drawImage(this.art.rim, index % 8 * 256, Math.floor(index / 8) * 256, 256, 256,
        -72, -89, 144, 144);
      for (const obj of flying) cargo(ctx, this.art, obj.item, obj, obj.size, obj.tilt);
    }
    if (!reduced) {
      const glint = project(angle, 25, 42, 59);
      gleam(ctx, glint.x, glint.y, 3 + 8 * Math.max(0, Math.sin(4 * t)) ** 8, 'white');
      if (moving || phase === 'ready') {
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#c53619';
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2(hub.y + 8, hub.x) + i * .5 + shake * .12;
          const r = 22 + i * shake * 4;
          ctx.beginPath();
          ctx.moveTo(hub.x + Math.cos(a) * 15, hub.y + Math.sin(a) * 15);
          ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}
