import { jewels } from './shift.js';

// Width, lower edge and thickness measured against the 440-unit cutting board.
const layers = {
  bread: [280, 0, 24], middle: [280, 0, 24], mustard: [230, 12, 1],
  cheddar: [296, 14, 12], pickles: [272, 18, 18], lettuce: [300, 6, 22],
  pastrami: [288, 4, 26], tomato: [274, 5, 18], top: [280, 0, 0],
  swiss: [289, 15, 12], kraut: [262, 5, 27], dressing: [235, 8, 2], oil: [190, 16, 1],
};

export const art = name => new URL('./art/' + name + '.webp', import.meta.url).href;

export async function loadDesk() {
  const images = {};
  const names = ['office', 'hands', 'board', 'plate', 'nameplate', 'stamp', 'pen', 'tray',
    'brine', 'drops', 'jar', 'open', 'knife', ...Object.keys(layers).filter(id => id !== 'middle'),
    ...jewels, ...jewels.map(id => 'band-' + id)];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = art(name);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

const clamp = x => Math.max(0, Math.min(1, x));
const arc = p => Math.sin(Math.PI * clamp(p));

// The boss's ring, middle and index fingers in the 320-unit character cells.
const fingers = [
  [132, 167, 201], [125, 159, 195], [134, 171, 207], [129, 166, 202],
  [126, 165, 202], [125, 164, 200], [129, 166, 202], [129, 166, 202],
];

export class Desk {
  constructor(canvas, images) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = images;
    this.bands = [];
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const density = Math.min(devicePixelRatio, 2, 2100 / width, 1500 / height);
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
    this.ctx.setTransform(density, 0, 0, density, 0, 0);
    this.w = width;
    this.h = height;
    this.portrait = width < height * 1.22;
  }

  shadow(x, y, width, height, opacity = 0.5) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / 2, height / 2);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, 'rgba(53, 16, 2, ' + opacity + ')');
    shadow.addColorStop(1, 'rgba(53, 16, 2, 0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  prop(id, x, y, width, angle = 0, stretch = 1) {
    const ctx = this.ctx, image = this.images[id];
    const height = image.height * width / image.width * stretch;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
  }

  hand(frame, x, y, size, tilt = 0, rings = []) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(size / 320, size / 320);
    ctx.translate(-160, -320);
    ctx.drawImage(this.images.hands, frame % 4 * 640, Math.floor(frame / 4) * 640,
      640, 640, 0, 0, 320, 320);
    rings.forEach((id, i) => {
      const dx = fingers[frame][i], dy = i === 1 ? 49 : 81;
      const p = ctx.getTransform().transformPoint({ x: dx, y: dy });
      this.bands.push({ x: p.x * this.w / this.canvas.width, y: p.y * this.h / this.canvas.height, id });
      this.prop('band-' + id, dx, dy + 13, 45, [-.06, .08, .21][i]);
    });
    ctx.restore();
  }

  local(event) {
    const { left, top } = this.canvas.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }

  onBoss(event) {
    const { x, y } = this.local(event);
    return Math.abs(x - this.left) < this.size * .48 && y >= this.base - this.size && y < this.base;
  }

  ringAt(event) {
    const { x, y } = this.local(event);
    let best = Math.max(19, this.size * .13), match;
    for (const p of this.bands) {
      const distance = Math.hypot(x - p.x, y - p.y);
      if (distance < best) { best = distance; match = p.id; }
    }
    return match;
  }

  draw(game, time, reduced, elapsed) {
    const { w, h, portrait } = this;
    if (!w || !h) return;
    const { phase, rings, step, prying, refused, tooFancy } = game;
    const won = phase === 'won', quit = phase === 'quit', late = phase === 'time';
    const making = phase === 'making', writing = phase === 'signing' && !prying;
    const t = reduced ? 0 : time;
    const p = making ? game.progress : 0;
    const work = reduced ? 0 : arc((p - .05) / .92);
    const reach = reduced ? 0 : game.reach;
    const leave = quit ? reduced ? 1 : clamp((elapsed - .38) / .68) : 0;
    const left = this.left = w * (portrait ? .195 : .185);
    const right = w - left;
    const base = this.base = h * (portrait ? .519 : .614);
    const size = this.size = portrait ? Math.min(w * .56, h * (w < .75 * h ? .322 : .266))
      : Math.min(w * .385, h * .587);
    const board = portrait ? Math.min(w * .65, h * .68) : Math.min(w * .333, h * .954);
    const scale = board / 440;
    const bottom = h * (portrait ? .739 : .966);
    const cx = w / 2;
    this.bands = [];
    this.ctx.clearRect(0, 0, w, h);

    const passing = !reduced && (quit ? elapsed < .38 : reach > .36);
    if (passing) {
      const gap = quit ? clamp(1 - elapsed * 8) * .25 : (.99 - reach) * .37;
      this.hand(18, cx - w * gap - size * .15, base, size);
      this.hand(19, cx + w * gap + size * .08, base, size);
    } else if (leave < 1) {
      const leftFace = won ? 7 : quit || late ? 6 : prying || refused ? 5 : tooFancy ? 4 :
        writing || (making && step.messy) ? 2 : t % 4.9 > 4.77 ? 3 : rings.length ? 1 : 0;
      const rightFace = won ? 10 : quit || late ? 12 : prying ? 13 :
        refused || game.remaining < 7 ? 11 : making ? 9 : t % 3.6 > 3.49 ? 14 :
          game.done.length && !writing ? 15 : 8;
      const lift = (won ? 1 : .23) * size * .022;
      const walk = size * .06 * Math.abs(Math.sin(leave * 15));
      const sign = writing && !reduced ? arc(game.progress) : 0;
      const lx = left * (1 - 2.1 * leave) + sign * size * .09;
      const rx = right + left * 2.1 * leave - reach * w * .22;
      for (const x of [lx, rx]) {
        this.shadow(x + size * .072, base, size * .71, size * .15);
        this.shadow(x, base - 2, size * .42, size * .077, .86);
      }
      const twoHands = making && step.messy;
      if (!twoHands || work < .32) {
        const tilt = Math.sin(t * 3) * .014 + (prying ? Math.sin(t * 40) * .055 : sign * .09);
        this.hand(leftFace, lx, base - walk - lift * (1 + Math.sin(t * 4)), size, tilt, rings);
      }
      if (work < .32) this.hand(rightFace, rx, base - walk - lift * (1 - Math.sin(t * 4)),
        size * .93, -.035 + Math.sin(t * 4) * .018 - reach * .35);
    }

    const jarW = portrait ? Math.min(w * .115, h * .083) : Math.min(w * .065, h * .12);
    const jarY = bottom - board * (portrait ? .345 : .309);
    const spread = board * (portrait ? .206 : .39);
    const jar = game.done.some(s => s.id === 'jar') ? 'open' : 'jar';
    this.shadow(cx - spread, jarY, jarW * 1.8, jarW * .39);
    this.prop(game.index === 2 ? 'oil' : 'brine', cx - spread, jarY, jarW);
    if (!making || step.id !== 'jar') {
      this.shadow(cx + spread, jarY, jarW * 1.8, jarW * .39);
      this.prop(jar, cx + spread, jarY, jarW * 1.14);
    }
    const plateW = Math.min(w * (portrait ? .35 : .21), h * (portrait ? .37 : .41));
    this.shadow(left, base + plateW * .061, plateW * 1.2, plateW * .12);
    this.prop('nameplate', left, base + plateW * .069, plateW);
    this.shadow(cx + scale * 12, bottom - 51 * scale, board * 1.27, scale * 215, .94);
    this.prop(won ? 'plate' : 'board', cx, bottom, won ? scale * 416 : board);
    const y = this.stack(game.done, cx, bottom - scale * (won ? 46 : 43), scale, won);
    if (making) this.assemble(step, cx, y, scale, p, work, reduced);

    if (writing) {
      this.sign(game.progress, t, cx, portrait ? h * .582 : h * .645, reduced);
      return;
    }
    const stampX = portrait ? w * .89 : right + size * .24;
    const stampY = portrait ? h * .71 : base + size * .065;
    const stampW = portrait ? Math.min(w * .116, h * .118) : size * .188;
    this.shadow(stampX + stampW * .14, stampY, stampW * 1.6, stampW * .4);
    this.prop('stamp', stampX, stampY, stampW);
    const penX = portrait ? w * .125 : right - size * .15;
    const penY = portrait ? h * .695 : base + size * .045;
    const penW = portrait ? w * .204 : size * .43;
    this.shadow(penX, penY, penW * 1.2, penW * .24);
    this.prop('pen', penX, penY, penW, portrait ? -.55 : .07);
  }

  stack(done, x, bottom, unit, sliced) {
    const ctx = this.ctx;
    let y = bottom;
    for (const side of sliced ? [-1, 1] : [0]) {
      y = bottom;
      ctx.save();
      if (side) {
        ctx.translate(side * 12 * unit, 0);
        ctx.beginPath();
        ctx.moveTo(x + 45 * unit, bottom - 280 * unit);
        ctx.lineTo(x - 30 * unit, bottom + 40 * unit);
        ctx.lineTo(x + side * 220 * unit, bottom + 40 * unit);
        ctx.lineTo(x + side * 220 * unit, bottom - 280 * unit);
        ctx.clip();
      }
      for (const item of done) {
        if (!layers[item.id]) continue;
        const [width, offset, rise] = layers[item.id];
        this.shadow(x, y - unit * 27, unit * 336, unit * 98, .65);
        this.prop(item.id === 'oil' ? 'drops' : item.art, x, y + unit * offset, unit * width);
        y -= rise * unit;
      }
      ctx.restore();
    }
    return y;
  }

  // The boss signs the yellow carbon copy, then slams down the seal.
  sign(progress, t, x, y, reduced) {
    const ctx = this.ctx;
    const unit = Math.min(this.w * (this.portrait ? .49 : .214), this.h * .41) / 200;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    ctx.rotate(-.077);
    this.shadow(0, 5, 270, 86, .68);
    ctx.fillStyle = '#f29687';
    ctx.fillRect(-96, -64, 200, 74);
    ctx.fillStyle = '#ffdf86';
    ctx.fillRect(-100, -70, 200, 74);
    ctx.fillStyle = '#97613b';
    for (const line of [-55, -48, -15]) ctx.fillRect(-83, line, line === -15 ? 166 : 64, 1.5);
    const length = Math.floor(114 * clamp(progress / .78));
    const ink = i => -25 - 9 * Math.sin(i / 3) - 5 * Math.cos(i / 1.73) - i * .06;
    ctx.strokeStyle = '#1b3459';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= length; i++) ctx.lineTo(-79 + i - (ink(i) + 24) * .36, ink(i));
    ctx.stroke();
    if (progress < .78) {
      const tip = reduced ? -15 : length - 79;
      this.prop('pen', tip + 52, -67 + Math.sin(t * 30) * 3, 140, -.63);
      this.prop('stamp', 85, -16, 46);
    } else {
      const up = reduced ? 0 : arc((progress - .78) / .22);
      this.prop('pen', -4, -54, 125, .1);
      this.prop('stamp', 60, -14 - up * 39, 58, up * .12);
    }
    ctx.restore();
  }

  assemble(step, x, y, unit, p, work, reduced) {
    const id = step.id;
    const swipe = reduced ? 0 : Math.sin(2 * Math.PI * p);
    const inFlight = reduced ? 0 : 1 - clamp((p - .13) / .67);
    const up = inFlight * 115;
    if (id === 'jar') {
      this.prop(p < .48 ? 'jar' : 'open', x, y, unit * 119, swipe * .1);
    } else if (layers[id]) {
      const [width, offset] = layers[id];
      const spread = id === 'mustard' || id === 'oil' || id === 'dressing';
      if (spread) {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(x - width * unit / 2, 0, width * unit * clamp(p * 1.6), this.h);
        this.ctx.clip();
      }
      this.prop(id === 'oil' ? 'drops' : step.art, x + (spread ? 0 : unit * inFlight * 94),
        y + unit * (offset - (spread ? 0 : up)), unit * width, spread ? 0 : swipe * .11);
      if (spread) this.ctx.restore();
    }
    if (id === 'knife' || id === 'mustard') {
      this.prop('knife', x + (51 + 61 * swipe) * unit, y - 56 * unit, 217 * unit, -.29 + .14 * swipe);
    }
    if (id === 'oil') this.prop('oil', x + unit * 29, y - 103 * unit, 52 * unit, -1.35);
    if (work > .31) {
      const size = Math.min(this.size, unit * 300);
      const grip = id === 'jar' ? 57 : 134;
      if (step.messy) {
        const dx = grip + 130 * (1 - work);
        this.hand(16, x - unit * dx - size * .26, y - unit * 60 + size * .43, size);
      }
      const dx = grip + 108 * (1 - work) + (id === 'mustard' ? swipe * 58 : 0);
      this.hand(17, x + unit * dx + size * .21, y - (62 + up * .54) * unit + size * .38, size);
    }
  }
}
