import { clamp, colors } from './orbit.js';

export const tau = 2 * Math.PI;
export const aqua = '#70fffc';
export const red = '#ff345c';
export const gold = '#ffda89';

export async function artBook() {
  const names = ['nova', 'body', 'paw', 'pupil', 'blink', 'tail', 'meow', 'swat',
    'hole', 'snooze', 'rocket', ...Object.keys(colors)];
  const art = {};
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name.toLowerCase() + '.webp', import.meta.url);
    await img.decode();
    // Downsample fur, whiskers and planetary bands once, not on every frame.
    const levels = art[name] = [img];
    let last = img;
    while (last.width >= 160) {
      const half = document.createElement('canvas');
      half.width = Math.ceil(last.width / 2);
      half.height = Math.ceil(last.height / 2);
      const brush = half.getContext('2d');
      brush.imageSmoothingQuality = 'high';
      brush.drawImage(last, 0, 0, half.width, half.height);
      levels.push(half);
      last = half;
    }
  }));
  return art;
}

export function disk(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}

export function stroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function loop(ctx, p, r, color, width, start = 0, arc = tau) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, start, start + arc);
  stroke(ctx, color, width);
}

const glows = new Map();
export function glow(ctx, x, y, r, color, intensity = 1) {
  let tile = glows.get(color);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = 192;
    const c = tile.getContext('2d');
    const g = c.createRadialGradient(96, 96, 0, 96, 96, 96);
    for (const [d, alpha] of [[0, 'ff'], [.23, 'a6'], [.45, '50'], [.7, '16'], [1, '00']]) {
      g.addColorStop(d, color + alpha);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 192, 192);
    glows.set(color, tile);
  }
  const old = ctx.globalAlpha;
  ctx.globalAlpha *= intensity;
  ctx.drawImage(tile, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = old;
}

export function spark(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * .08, y - r * .07, x + r * .74, y);
  ctx.quadraticCurveTo(x + r * .08, y + r * .07, x, y + r);
  ctx.quadraticCurveTo(x - r * .08, y + r * .07, x - r * .74, y);
  ctx.quadraticCurveTo(x - r * .08, y - r * .07, x, y - r);
  ctx.fill();
}

export function label(ctx, value, x, y, size, color = '#fff4d9') {
  ctx.font = '600 ' + size + 'px "Nova Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * .26;
  ctx.strokeStyle = '#090d29ec';
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

// Cat-space anchors are measured on the 950-unit head, not the viewport.
export class Paint {
  constructor(ctx, art) {
    this.ctx = ctx;
    this.art = art;
  }

  image(name, x, y, w, h = w, flip = false) {
    const levels = this.art[name];
    const index = Math.floor(Math.log2(levels[0].width / (w * this.pixels)));
    const img = levels[clamp(index, 0, levels.length - 1)];
    if (flip) this.ctx.scale(-1, 1);
    this.ctx.drawImage(img, flip ? -x - w : x, y, w, h);
    if (flip) this.ctx.scale(-1, 1);
  }

  planet(name, x, y, r, rotation = 0) {
    const ctx = this.ctx;
    const sun = name === 'Sun';
    const radius = r * (name === 'Saturn' ? 512 / 236 : 256 / 248);
    glow(ctx, x, y, r * (sun ? 3.8 : 2.1), colors[name], sun ? 1 : .44);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    this.image(name, -radius, -radius, 2 * radius);
    ctx.restore();
  }

  nova(x, y, size, look, t, { mood, progress, laser, side, reach = 0 }, cover = false) {
    const ctx = this.ctx;
    const old = this.pixels;
    const s = size / 950;
    const dx = (look.x - x) / size;
    const dy = (look.y - y) / size - .44;
    const angle = Math.atan2(dy, dx);
    const wiggle = mood === 'wiggle';
    const lunge = mood === 'pounce' ? progress : mood === 'recoil' ? 1 - progress : 0;
    const bob = Math.sin(t * 1.94) * 7;
    const bounce = wiggle ? Math.sin(31 * t) : 0;
    const blink = t % 4.64;
    const dreamy = mood === 'box' || mood === 'nap';
    const sleep = dreamy ? Math.min(1, Math.sin(progress * Math.PI) * 4) : 0;
    const base = y + s * (bob + lunge * 54 + (wiggle ? 24 : 0));
    this.pixels *= s;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    ctx.globalAlpha = 1 - sleep;
    if (sleep < 1) {
      ctx.save();
      if (cover) ctx.scale(-1, 1);
      ctx.translate(-475 + bounce * 31, 0);
      ctx.save();
      ctx.translate(28, 456);
      ctx.rotate(Math.sin(t * 2.4) * .11 + bounce * .085 + (cover ? .05 : -.16));
      this.image('tail', cover ? -179 : -204, -433, 350, 473, true);
      ctx.restore();
      this.image('body', -105, 140 + Math.sin(t * 2) * 6, 530, 520);
      ctx.restore();

      ctx.save();
      ctx.translate(0, 404);
      ctx.rotate(clamp(dx, -.9, .9) * .13 + Math.sin(t * 1.3) * .028 + (cover ? -.075 : 0));
      ctx.scale(1 + lunge * .04, 1 + Math.sin(t * 2) * .009 + lunge * .02);
      ctx.translate(-475, -404);
      this.image('nova', 0, 0, 950, 765);
      const pupilSize = wiggle || laser ? 115 : 106;
      for (const center of [367.8, 582.2]) {
        const ex = center + Math.cos(angle) * 10;
        const ey = 419 + Math.sin(angle) * 9;
        this.image('pupil', ex - pupilSize / 2, ey - pupilSize / 2, pupilSize);
        if (laser) {
          glow(ctx, ex + 10, ey - 7, 14, red, .7);
          disk(ctx, ex + 10, ey - 7, 3, '#ffe5da');
        }
      }
      if (blink > 4.45 && !wiggle && !lunge) {
        const alpha = ctx.globalAlpha;
        ctx.globalAlpha *= Math.min(1, Math.sin((blink - 4.45) * Math.PI / .19) * 2);
        this.image('blink', 240, 300, 470, 186);
        ctx.globalAlpha = alpha;
      }
      if (lunge > .35 || mood === 'rings' || (cover && Math.sin(t * 1.45) > .77)) {
        this.image('meow', 349, 480, 252, 179);
      }
      ctx.restore();
    }
    let hand;
    for (const dir of [-1, 1]) {
      const extended = dir === side ? reach : 0;
      const px = dir * (285 + 18 * Math.sin(t * 1.8) + (wiggle ? 30 : 0));
      const py = 660 + bob * dir * 1.75 + (wiggle ? -42 : 0) + (cover && dir === 1 ? -42 + 34 * Math.cos(t * 2) : 0);
      if (dir === side) hand = { x: x + px * s, y: base + py * s };
      if (sleep === 1) continue;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(dir * (.13 * Math.sin(t * 2.1) - extended * .37));
      ctx.globalAlpha *= 1 - Math.min(1, extended * 4);
      this.image('paw', -154, -139, 307, 277, dir === 1);
      ctx.restore();
    }
    if (sleep > 0) {
      ctx.globalAlpha = sleep;
      if (mood === 'box') this.image('hole', -565, 74 + 35 * Math.sin(t * 6), 1130, 758);
      else this.image('snooze', -485, 123, 970, 631);
    }
    ctx.restore();
    this.pixels = old;
    return hand;
  }

  swipe(anchor, aim, amount, size) {
    const ctx = this.ctx;
    const dx = (aim.x - anchor.x) * amount, dy = (aim.y - anchor.y) * amount;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const width = size * (1 + amount * .19);
    const asset = this.art.swat[1];
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.globalAlpha = Math.min(1, amount * 5);
    // Preserve the rounded shoulder and pads. Only the darker middle fur stretches.
    const wrist = Math.max(0, length - width * .48);
    ctx.drawImage(asset, 0, 0, 230, 94, -width / 2, -width * .38, width, width * .39);
    ctx.drawImage(asset, 0, 94, 230, 217, -width / 2, 0, width, wrist + 1);
    ctx.drawImage(asset, 0, 311, 230, 235, -width / 2, wrist, width, width * 235 / 230);
    ctx.restore();
  }

  rocket(x, y, width, angle, t, thrust, beam) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    const jet = width * (.23 + thrust * .63 + .05 * Math.cos(t * 47));
    const start = width * .45;
    glow(ctx, 0, start, width * .67, '#4deaff', .8);
    for (const [length, radius, color] of [[1, .123, '#3984ffc4'], [.76, .102, '#60faff'], [.49, .064, '#f2fff8']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-radius * width, start);
      ctx.quadraticCurveTo(-radius * width, start + jet * .36, 0, start + jet * length);
      ctx.quadraticCurveTo(radius * width, start + jet * .36, radius * width, start);
      ctx.fill();
    }
    this.image('rocket', -width / 2, -width / 2, width);
    if (beam) {
      glow(ctx, 0, -width * .46, width * .38, beam);
      disk(ctx, 0, -width * .46, width * .04, '#fff7dc');
    }
    ctx.restore();
  }

  beam(ship, aim, r, tow, t) {
    const ctx = this.ctx;
    const color = tow ? aqua : red;
    const length = Math.hypot(aim.x - ship.x, aim.y - ship.y);
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(Math.atan2(aim.y - ship.y, aim.x - ship.x));
    if (tow) {
      const gradient = ctx.createLinearGradient(0, 0, length, 0);
      gradient.addColorStop(0, '#84efff88');
      gradient.addColorStop(1, '#2fe9ff24');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length, -r);
      ctx.lineTo(length, r);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      stroke(ctx, '#91fffb99', r * .03);
      for (let i = 0; i < 5; i++) {
        const p = (i / 5 + t * .86) % 1;
        ctx.beginPath();
        ctx.ellipse(p * length, 0, r * p * .38, r * p, 0, 0, tau);
        stroke(ctx, '#cdfff69c', r * .056);
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length, 0);
      stroke(ctx, '#fb033521', r * 1.75);
      stroke(ctx, '#fb133a77', r * .64);
      stroke(ctx, '#ff3152', r * .31);
      stroke(ctx, '#ffdddc', r * .11);
    }
    ctx.restore();
    const { x, y } = aim;
    glow(ctx, x, y, r * (tow ? 1.9 : 4.7), color);
    if (tow) loop(ctx, aim, r, aqua, r * .08);
    else {
      const size = r * (1 + Math.sin(t * 16) * .1);
      disk(ctx, x, y, size, '#ff0635');
      loop(ctx, aim, size, '#ff8378', size * .16);
      disk(ctx, x, y, size * .57, '#fff7e0');
    }
  }
}
