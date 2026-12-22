import { clamp, items, tip } from './pouch.js';

const tau = Math.PI * 2;
const artUrl = id => new URL('./art/' + id + '.webp', import.meta.url);
const smooth = t => t * t * (3 - 2 * t);

export async function loadArt() {
  const art = {};
  const names = ['pelican', 'pupil', 'lid', 'laugh', 'glove', 'glove-press', 'tray', ...Object.keys(items)];
  await Promise.all(names.map(async id => {
    const image = new Image();
    image.src = artUrl(id);
    await image.decode();
    art[id] = image;
  }));
  for (const id of Object.keys(items)) {
    art[id + '-shadow'] = underSkin(art[id], 19);
    art[id + '-outline'] = underSkin(art[id], 2);
  }
  return art;
}

function stamp(ctx, image, x, y, size) {
  const k = size / Math.max(image.width, image.height);
  const w = k * image.width, h = k * image.height;
  ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
}

// Bake the two depths once; no filters or pixel reads on the live canvas.
function underSkin(image, blur) {
  const swatch = document.createElement('canvas');
  swatch.width = swatch.height = 256;
  const ctx = swatch.getContext('2d');
  ctx.filter = 'blur(' + blur + 'px)';
  stamp(ctx, image, 128, 128, 162);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#58182a';
  ctx.fillRect(0, 0, 256, 256);
  return swatch;
}

function spot(ctx, x, y, rx, ry, stops) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function ring(ctx, radius, color, width, start = 0, end = tau) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, start, end);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * .07, y - r * .1, x + r, y);
  ctx.quadraticCurveTo(x + r * .07, y + r * .1, x, y + r);
  ctx.quadraticCurveTo(x - r * .07, y + r * .1, x - r, y);
  ctx.quadraticCurveTo(x - r * .07, y - r * .1, x, y - r);
  ctx.fillStyle = '#fffef0';
  ctx.fill();
}

export class Boardwalk {
  constructor(root, art) {
    this.art = art;
    this.root = root;
    this.canvas = root.querySelector('#pl-field');
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas unavailable');
    this.showGlove = true;
    this.resize();
  }

  resize() {
    const canvas = this.canvas;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(2.5, devicePixelRatio, Math.sqrt(3800000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const layout = getComputedStyle(canvas).getPropertyValue('--pl-layout').trim();
    const pier = this.root.querySelector('.pl-counter').offsetTop;
    const board = this.root.querySelector('.pl-board').getBoundingClientRect();
    const below = board.bottom - canvas.getBoundingClientRect().top;
    let scale, x;
    if (layout === 'wide') {
      scale = Math.min((pier - 8) / 622, w / 2060);
      x = Math.min(w * .48 - scale * 640, board.left - 36 - scale * 1162);
    } else if (layout === 'close') {
      scale = Math.min((pier - below - 6) / 590, w / 850);
      x = w * .5 - scale * 777;
    } else {
      const square = layout === 'square';
      scale = Math.min((pier - below - (square ? 6 : 14)) / 518, w / (square ? 1000 : 1110));
      x = Math.min(w * .5 - 726 * scale, w * .91 - 1165 * scale);
      if (square) x = w * .5 - 700 * scale;
    }
    scale = Math.max(.2, scale);
    const y = pier - 648 * scale;
    const trayWidth = layout === 'close' ? w * .43 : Math.min(w * .225, (h - pier) * 3.74);
    const tray = { x: w * .855, y: pier + (h - pier) * .57, w: trayWidth };
    if (layout === 'close') {
      tray.x = w * .76;
      tray.y = pier + (h - pier) * .26;
    } else if (w <= 660) {
      tray.x = w * .832;
      tray.y = pier - w * .024;
      tray.w = Math.min(w * .31, 150);
    }
    this.frame = { w, h, x, y, scale, pier, tray };
    this.ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    this.ctx.lineCap = this.ctx.lineJoin = 'round';
  }

  unproject(event) {
    const rect = this.canvas.getBoundingClientRect();
    const { x, y, scale } = this.frame;
    return { x: (event.clientX - rect.left - x) / scale, y: (event.clientY - rect.top - y) / scale };
  }

  draw(game, still) {
    const ctx = this.ctx;
    const { x, y, scale, w, h, pier } = this.frame;
    const t = still ? 0 : game.time;
    const age = game.time - game.endTime;
    const laughing = game.ended === 'laugh';
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, pier);
    ctx.clip();
    if (!still) this.sea(t);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (laughing) {
      const shake = still ? 0 : Math.sin(age * 38) * Math.exp(-age * 1.6);
      ctx.translate(356, 560);
      ctx.rotate(shake * .035);
      ctx.drawImage(this.art.laugh, -356, -560 - Math.abs(shake) * 10, 1240, 692);
    } else {
      this.bird(game, t, still);
    }
    ctx.restore();
    ctx.restore();
    this.tray(game, still);
    if (laughing) this.spill(game, still ? 1.5 : age);
    if (!game.ended && this.showGlove) this.hand(game, t);
  }

  sea(t) {
    const { w, pier } = this.frame;
    const ctx = this.ctx;
    for (let n = 0; n < 56; n++) {
      const phase = Math.sin(n * 8.27 + t * (1.8 + n % 4));
      if (phase < .54) continue;
      const u = n * .61803 % 1;
      const v = .65 + .35 * (n * .37251 % 1);
      ctx.globalAlpha = (phase - .54) * 1.9;
      sparkle(ctx, u * w + Math.cos(n + t) * 4, v * pier + Math.sin(t * 1.2 + n) * 2, (n % 7 + 3) * phase);
    }
    ctx.globalAlpha = 1;
  }

  bird(game, t, still) {
    const ctx = this.ctx, art = this.art;
    const { heat, warning, aim } = game;
    const twitch = still ? 0 : Math.sin(t * 53) * (warning ? 12 : heat ** 4 * 6);
    const breath = still ? 0 : Math.sin(t * 2.3) * 2;
    const ruffle = still ? 0 : Math.sin(t * 15) * heat ** 2 * 13 + breath;
    const feather = (x, width, y, height) => {
      ctx.drawImage(art.pelican, x / 1240 * art.pelican.width, y / 692 * art.pelican.height,
        width / 1240 * art.pelican.width, height / 692 * art.pelican.height, x, y, width, height);
    };
    // Pivot the crest at its roots and the bill at the hinge. Overlap the
    // cut lines by a few screen pixels so scaling can't expose the sky.
    const bleed = Math.ceil(2 / this.frame.scale);
    ctx.save();
    ctx.transform(1, -ruffle / 180, 0, 1, 0, 354 * ruffle / 180);
    feather(0, 354 + bleed, 0, 261 + bleed);
    ctx.restore();
    feather(354, 186 + bleed, 0, 261 + bleed);
    feather(0, 540 + bleed, 261, 431);
    const lookX = clamp((aim.x - 500) / 48, -6, 7);
    const lookY = clamp((aim.y - 220) / 52, -5, 5);
    ctx.drawImage(art.pupil, 490 + lookX, 117 + lookY, 22.5, 38.7);
    const blink = still ? 0 : clamp(1 - Math.abs(t % 5.9 - 4.4) * 11, 0, 1);
    const squint = Math.max(blink, warning ? 1 : clamp((heat - .33) * 2.3, 0, .85));
    if (squint > 0) {
      // Close the two lids around the moving iris without fading through it.
      const open = 1 - squint;
      ctx.save();
      ctx.beginPath();
      ctx.rect(440, 86, 103, 83);
      ctx.moveTo(464, 140);
      ctx.bezierCurveTo(478 - 7 * open, 125 - 20 * open, 511, 115 - 23 * open, 517, 146);
      ctx.bezierCurveTo(511, 115 + 49 * open, 478, 125 + 34 * open, 464, 140);
      ctx.clip('evenodd');
      ctx.drawImage(art.lid, 440, 86, 103, 83);
      ctx.restore();
    }
    ctx.save();
    const slope = twitch / 620;
    const puff = (breath + heat * 18) / 420;
    ctx.transform(1, slope, 0, 1 + puff, 0, -540 * slope - 185 * puff);
    feather(540, 700, 0, 692);
    if (heat > .04) {
      ctx.globalAlpha = heat;
      spot(ctx, 785, 397, 235, 186, [[0, '#ffca5e99'], [.57, '#ff60375a'], [1, '#f1442600']]);
      ctx.globalAlpha = 1;
    }
    for (const p of game.spots) {
      ctx.save();
      ctx.translate(p.x, p.y);
      spot(ctx, 0, 0, 59, 37, [[0, '#d6262091'], [1, '#ff3b2400']]);
      for (const [a, b] of [[-14, 4], [12, 8], [1, -8]]) {
        spot(ctx, a, b, 6, 5, [[0, '#ab311bf0'], [.65, '#ad341be1'], [1, '#ff946600']]);
      }
      ctx.restore();
    }
    const near = game.near;
    for (const lump of game.lumps) {
      if (lump !== game.held) this.lump(lump, false, !game.down && near === lump && this.showGlove, t);
    }
    if (game.held) this.lump(game.held, true, false, t);
    if (!game.ended) this.exit(game, t);
    ctx.restore();
  }

  lump(lump, held, near, t) {
    const ctx = this.ctx;
    const { id, detail, known, x, y } = lump;
    const depth = smooth(detail);
    const size = (.99 + .052 * Math.sin(t * 1.86 + x * .023) + depth * .15 + (near ? .1 : 0))
      * clamp((1138 - x) / 123, .72, 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(clamp(lump.vx * .0016, -.22, .22) + .08 * Math.sin(y));
    spot(ctx, 5, 13, 76, 62, [[0, '#6915236e'], [.51, '#7e162787'], [.76, '#9420213d'], [1, '#81192500']]);
    spot(ctx, 0, 0, 65, 57, [[0, '#fff698d9'], [.48, '#ffbd6999'], [.77, '#fb813673'], [1, '#f2873300']]);
    ctx.globalAlpha = .82 - depth * .55;
    stamp(ctx, this.art[id + '-shadow'], 0, 0, 132);
    ctx.globalAlpha = known ? .54 : depth * .66;
    stamp(ctx, this.art[id + '-outline'], 2, 4, 129);
    ctx.globalAlpha = known ? .42 + depth * .58 : depth * .97;
    stamp(ctx, this.art[id], 0, 0, 80);
    ctx.globalAlpha = 1;
    spot(ctx, -15, -23, 50, 30, [[0, '#ffedb09f'], [1, '#ffd19200']]);
    ctx.save();
    ctx.scale(1, .88);
    ring(ctx, 51, '#ffdb8d77', 4, 3.7, 5.18);
    ring(ctx, 48, '#fff5cdde', 4, 3.87, 4.38);
    ring(ctx, 48, '#fff9cce3', 3, 4.49, 4.57);
    ring(ctx, 53, '#ffe29780', 2, .5, 1.56);
    ctx.restore();
    if (held || near) {
      ring(ctx, 58, '#fff8d5', 3, -1.57, near ? 4.7 : -1.57 + detail * tau);
      const phase = t * 1.24 % 1;
      ctx.globalAlpha = 1 - phase;
      ring(ctx, 60 + phase * 26, '#fff5b7', 2.5);
      ctx.globalAlpha = 1;
      if (held) sparkle(ctx, 30, -22, 8 * depth * (1.2 + .5 * Math.sin(10 * t)));
    }
    ctx.restore();
  }

  exit(game, t) {
    const ctx = this.ctx;
    const s = this.frame.scale;
    const { warning, match, held } = game;
    if (match && !warning) {
      const length = tip.x - held.x;
      for (let a = 65 + (t * 88 % 34); a < length - 34; a += 34) {
        const f = a / length;
        ctx.save();
        ctx.translate(held.x + a, held.y + (tip.y - held.y) * (1 - (1 - f) ** 1.5));
        ctx.rotate(Math.atan2(tip.y - held.y, length));
        ctx.beginPath();
        ctx.moveTo(-5, -7);
        ctx.lineTo(3, 0);
        ctx.lineTo(-5, 7);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fff9bf';
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(1132, 225);
    const k = clamp(.83 / s, 1, 1.88);
    ctx.scale(k, k);
    if (warning) {
      for (const sign of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(18, -22 + sign * 38);
        ctx.lineTo(31, -22 + sign * 54);
        ctx.lineTo(39, -22 + sign * 38);
        ctx.lineTo(54, -22 + sign * 53);
        ctx.strokeStyle = '#fff6cb';
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = '#c32b12';
        ctx.lineWidth = 6;
        ctx.stroke();
      }
    } else {
      ctx.translate(0, Math.sin(t * 4) * 3 + 8);
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(18, 2);
      ctx.lineTo(8, 2);
      ctx.lineTo(8, 17);
      ctx.lineTo(-8, 17);
      ctx.lineTo(-8, 2);
      ctx.lineTo(-18, 2);
      ctx.closePath();
      ctx.fillStyle = match ? '#008961' : '#e44a1e';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fff8d3';
      ctx.stroke();
    }
    ctx.restore();
  }

  hand(game, t) {
    const ctx = this.ctx;
    const { x, y, scale, w, pier } = this.frame;
    const { held, aim, down, warning } = game;
    const point = held || aim;
    const px = x + scale * point.x, py = y + scale * point.y;
    const size = clamp(scale * 185, 68, w * .24);
    const offset = down && held ? 22 * scale : 2 * Math.sin(t * 2.2);
    ctx.save();
    ctx.translate(px + offset, py + offset);
    const image = this.art[down ? 'glove-press' : 'glove'];
    spot(ctx, size * .44, size * .55, size * .58, size * .51, [[0, '#52200e72'], [1, '#45170e00']]);
    ctx.drawImage(image, -size * .018, -size * .018, size, size * .983);
    ctx.restore();
    const text = warning ? (held ? 'Let go!' : 'Cooling…')
      : held?.press >= .16 ? items[held.id].clue : '';
    if (!text) return;
    ctx.save();
    const em = clamp(24 * scale, 14, 32);
    ctx.font = '900 ' + em + 'px "Alan Sans", sans-serif';
    const width = ctx.measureText(text).width + em * 1.24;
    const anchor = clamp(px, width / 2 + 4, w - width / 2 - 4);
    const top = py - scale * 72 - em * 1.85;
    const below = py < y + scale * 265;
    ctx.translate(anchor, below ? Math.min(pier - em * 2.3, py + scale * 95) : top);
    ctx.beginPath();
    ctx.roundRect(-width / 2, 0, width, em * 1.6, em * .55);
    ctx.fillStyle = warning ? '#bb2e13' : '#073845';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffebaf';
    ctx.stroke();
    ctx.fillStyle = '#fff5d6';
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, em * 1.14);
    ctx.restore();
  }

  tray(game, still) {
    const ctx = this.ctx;
    const { x, y, scale, tray } = this.frame;
    const { found, returned, time } = game;
    spot(ctx, tray.x, tray.y + tray.w * .11, tray.w * .55, tray.w * .07, [[0, '#43200fa6'], [1, '#431f0f00']]);
    stamp(ctx, this.art.tray, tray.x, tray.y, tray.w);
    if (game.ended === 'laugh') return;
    for (const [i, id] of found.entries()) {
      const age = time - returned.time;
      const a = id !== returned.id || still ? 1 : clamp(age / .63, 0, 1);
      const target = tray.x + (i - 1) * tray.w * .255;
      const px = x + tip.x * scale, py = y + tip.y * scale;
      const tx = px + (target - px) * smooth(a);
      const ty = py + (tray.y - tray.w * .061 - py) * a * a - Math.sin(a * Math.PI) * 92 * scale;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate((1 - a) * tau + (i - 1) * .15);
      stamp(ctx, this.art[id], 0, 0, tray.w * .19 + 58 * scale * Math.sin(a * Math.PI));
      if (id === returned.id && !still && age > .58 && age < 1.13) {
        const r = Math.sin((age - .58) / .55 * Math.PI) * tray.w * .047;
        sparkle(ctx, -tray.w * .1, -tray.w * .06, r);
        sparkle(ctx, tray.w * .084, 0, r * .7);
      }
      ctx.restore();
    }
  }

  spill(game, age) {
    const ctx = this.ctx;
    const { x, y, scale, w, pier } = this.frame;
    for (const [i, id] of game.spilled.entries()) {
      const f = clamp((age - i * .054) / .81, 0, 1);
      const water = Math.min(w - 28, x + scale * (1070 + i * 41));
      const start = x + scale * (690 + i * 36), base = y + scale * 248;
      if (f > 0 && f < 1) {
        ctx.save();
        ctx.translate(start + (water - start) * f, base + (pier - base - 8) * f ** 2 - scale * 147 * Math.sin(f * Math.PI));
        ctx.rotate(f * (i % 2 ? 7 : -8));
        stamp(ctx, this.art[id], 0, 0, 87 * scale);
        ctx.restore();
      }
      const splash = (age - i * .054 - .8) / .58;
      if (splash > 0 && splash < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - splash;
        ctx.translate(water, pier - 8);
        for (let j = -3; j <= 3; j++) {
          const height = (103 - Math.abs(j) * 18) * 4 * splash * (1 - splash);
          spot(ctx, 24 * j * scale * splash, -height * scale, 7, 12, [[0, '#ffffff'], [1, '#94faff00']]);
        }
        ctx.restore();
      }
    }
  }
}
