import { clamp } from './catch.js';

export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
const tau = Math.PI * 2;
const frac = n => n - Math.floor(n);

export function sprite(ctx, image, x, y, width, angle = 0, pivotX = .5, pivotY = .5) {
  const height = width * image.height / image.width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(image, -pivotX * width, -pivotY * height, width, height);
  ctx.restore();
}

export function shadow(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * .19);
  const fade = ctx.createRadialGradient(0, 0, .1, 0, 0, 1);
  fade.addColorStop(0, '#060d1df5');
  fade.addColorStop(.66, '#080d1c91');
  fade.addColorStop(1, '#070b1700');
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function shimmer(ctx, light, x, y, width, height, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = .36;
  const phase = (time * .096) % 1;
  const start = phase * light.width;
  const shift = width * (1 - phase);
  const row = (.25 + .23 * Math.sin(time * .69)) * light.height;
  ctx.drawImage(light, start, row, light.width - start, light.height / 2, x, y, shift, height);
  if (start > 0) ctx.drawImage(light, 0, row, start, light.height / 2, x + shift, y, width - shift, height);
  ctx.restore();
}

export function shoal(ctx, f, time) {
  const { w, unit, surface } = f;
  ctx.save();
  ctx.fillStyle = '#001c35';
  for (let i = 0; i < 38; i++) {
    const size = unit * (.004 + .011 * frac(i * .378));
    const u = frac(i * .396);
    const x = w * frac(.53 + u * .55 - time * .032);
    const y = surface * (.22 + .78 * frac(i * .118)) + .027 * unit * Math.cos(u * 13 + time);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(.19 * Math.cos(u * 13 + time));
    ctx.globalAlpha = .25 + .25 * frac(.372 * i);
    const tail = .9 + .26 * Math.sin(i + time * 9);
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.quadraticCurveTo(-.4, -.48, .53, -.045);
    ctx.lineTo(tail, -.28);
    ctx.lineTo(tail, .28);
    ctx.lineTo(.53, .045);
    ctx.quadraticCurveTo(-.3, .45, -1, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function line(ctx, ax, ay, bx, by, sag, weight, hot = false) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) * .5 + sag, (ay + by) * .5 + Math.abs(sag), bx, by);
  ctx.strokeStyle = '#04192794';
  ctx.lineWidth = weight + 1.8;
  ctx.stroke();
  ctx.strokeStyle = hot ? '#ff4118' : '#fff5c5';
  ctx.lineWidth = weight;
  ctx.stroke();
  ctx.restore();
}

export function splash(ctx, image, x, y, size, t) {
  if (t <= 0 || t >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= (1 - t * t) * smooth(t * 7);
  ctx.scale(1, -Math.sin(Math.PI * Math.sqrt(t)));
  sprite(ctx, image, 0, 0, size * (.27 + .83 * Math.sqrt(t)), 0, .5, .84);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#e7fffe';
  ctx.lineWidth = 1.8;
  for (let n = 0; n < 3; n++) {
    const phase = clamp(t * 1.4 - n * .18);
    ctx.globalAlpha = .84 * (1 - phase);
    ctx.beginPath();
    ctx.ellipse(x, y, phase * size * .52, phase * size * .073, 0, 0, tau);
    ctx.stroke();
  }
  ctx.restore();
}

function bubbleSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(35, 27, 6, 32, 32, 31);
  gradient.addColorStop(0, '#0e49745c');
  gradient.addColorStop(.68, '#1182a940');
  gradient.addColorStop(.9, '#96f6ffbb');
  gradient.addColorStop(1, '#7ce5ff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fffaebed';
  ctx.beginPath();
  ctx.arc(32, 32, 24, 4.77, 5.56);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#87f8ff';
  ctx.beginPath();
  ctx.arc(32, 32, 24, 1.75, 2.25);
  ctx.stroke();
  return canvas;
}

export class Current {
  bubble = bubbleSprite();

  drift(ctx, w, h, time, sea, power) {
    const size = Math.min(w, h);
    ctx.save();
    ctx.fillStyle = sea ? '#c6ffff' : '#ffe5a3';
    for (let i = 0; i < 94; i++) {
      const depth = frac(i * .7211);
      const x = frac(i * .3792 + time * (.004 + depth * .02));
      const y = frac(i * .694 + Math.cos(i) * .14 - time * depth * .027);
      const r = (.0008 + depth ** 5 * .0035) * size;
      ctx.globalAlpha = (.14 + .35 * Math.sin(i * 2.2 + time * 1.3) ** 2) * depth;
      ctx.beginPath();
      ctx.arc(x * w, y * h, r, 0, tau);
      ctx.fill();
    }
    if (sea) {
      for (let i = 0; i < 35; i++) {
        const speed = .036 + frac(i * .317) * .068;
        const y = frac(i * .281 - time * speed);
        const r = size * (.003 + .018 * frac(i * .757) ** 4);
        const x = w * (.5 + (i % 2 ? 1 : -1) * (.13 + frac(i * .618) * .37))
          + r * Math.sin(i + time * 3);
        ctx.globalAlpha = (.32 + .53 * power) * Math.sin(Math.PI * y);
        ctx.drawImage(this.bubble, x, y * h, r * 2, r * 2);
      }
    }
    ctx.restore();
  }

  burst(ctx, x, y, size, t) {
    if (t < 0 || t >= 1) return;
    ctx.save();
    ctx.globalAlpha = .94 * (1 - t * t);
    for (let i = 0; i < 58; i++) {
      const angle = i * 2.395;
      const radius = size * Math.sqrt(t) * (.16 + .87 * frac(i * .34));
      const d = (.007 + .065 * frac(i * .279) ** 4) * size;
      ctx.drawImage(this.bubble, x + radius * Math.cos(angle) - d / 2,
        y + radius * Math.sin(angle) - size * t * t * .23 - d / 2, d, d);
    }
    ctx.restore();
  }
}
