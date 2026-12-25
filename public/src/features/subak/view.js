import { valley, ravine } from './plots.js';
import { walkTime } from './river.js';

const tau = 2 * Math.PI;
const clip = x => Math.min(1, Math.max(0, x));
const frac = x => x - Math.floor(x);
const lerp = (a, b, t) => a + t * (b - a);

export async function loadArt() {
  const names = ['gate', 'duck', 'drop', 'valley', 'ravine',
    'valley-jade', 'valley-gold', 'ravine-jade', 'ravine-gold'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

function disk(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sparkle(ctx, x, y, r, color) {
  if (r <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (const [dx, dy] of [[.13, -.15], [.77, 0], [.13, .15], [0, 1], [-.13, .15], [-.77, 0], [-.13, -.15]]) {
    ctx.lineTo(x + r * dx, y + r * dy);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function stroke(ctx, color, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function duck(ctx, image, frame, x, y, size, direction) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction * size / 192, size / 192);
  ctx.drawImage(image, 192 * frame, 0, 192, 192, -96, -184, 192, 192);
  ctx.restore();
}

export class Hillside {
  constructor(ground, water, buttons, art) {
    this.ground = ground.getContext('2d', { alpha: false });
    this.ctx = water.getContext('2d');
    this.buttons = buttons;
    this.art = art;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.harvest = null;
    this.effects = [];
    this.lift = this.buttons.map(() => 0);
    this.cache = '';
  }

  resize() {
    const { width: w, height: h } = this.ctx.canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2.5, Math.sqrt(2800000 / (w * h)));
    for (const ctx of [this.ground, this.ctx]) {
      ctx.canvas.width = Math.round(w * dpr);
      ctx.canvas.height = Math.round(h * dpr);
      ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
    }
    this.w = w;
    this.h = h;
    this.cache = '';
    this.tall = w / h <= .9;
    this.name = this.tall ? 'ravine' : 'valley';
    const map = this.tall ? ravine : valley;
    const scaleX = w / map.width, scaleY = h / map.height;
    this.unit = Math.min(w * (this.tall ? .132 : .096), h * .09);
    this.banks = map.plots.map((row, id) => {
      const sign = id % 2 ? 1 : -1;
      const farms = row.map(([l, t, width, height], i) => ({
        x: (l + width / 2) * scaleX, y: (t + height / 2) * scaleY,
        w: width * scaleX, h: height * scaleY, index: id * 4 + i,
      }));
      const y = this.tall ? (farms[0].y + farms[3].y) / 2 : farms[0].y;
      const padding = this.tall ? .048 : .026;
      const x = farms[0].x - sign * (farms[0].w / 2 + padding * w);
      const target = this.buttons[id].style;
      target.left = x + 'px';
      target.top = y + 'px';
      target.width = Math.min(w * (this.tall ? .2 : .113), Math.max(48, this.unit * 1.3)) + 'px';
      target.height = Math.min(h * .091, Math.max(48, this.unit * 1.17)) + 'px';
      return { x, y, sign, farms };
    });
  }

  event(name, gate) {
    if (name === 'won') this.harvest = this.time;
    if (gate && ['shoo', 'fill', 'open', 'close', 'sit', 'flood'].includes(name)) {
      this.effects.push({ name, time: this.time, id: gate.id, farm: gate.full - 1 });
    }
  }

  plot(ctx, farm, golden, level, sign) {
    const { x, y, w, h, index } = farm;
    const image = this.art[this.name + (golden ? '-gold' : '-jade')];
    if (level < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - sign * w / 2, y - h / 2, sign * w * level, h);
      ctx.clip();
    }
    ctx.drawImage(image, (index % 8) * 200, Math.floor(index / 8) * 144, 200, 144,
      x - w / 2, y - h / 2, w, h);
    if (level < 1) ctx.restore();
  }

  landscape(game) {
    const golden = game.phase === 'won';
    const key = this.name + game.watered + golden;
    if (this.cache === key) return;
    this.cache = key;
    this.ground.drawImage(this.art[this.name], 0, 0, this.w, this.h);
    for (const gate of game.gates) {
      const bank = this.banks[gate.id];
      for (let i = 0; i < gate.full; i++) this.plot(this.ground, bank.farms[i], golden, 1, bank.sign);
    }
  }

  waterfall(t) {
    const { ctx, w, h, unit } = this;
    const falls = this.tall
      ? [[.012, .249, .32], [.054, .35, .39], [.071, .395, .45], [.125, .764, .915]]
      : [[.008, .245, .294], [.048, .439, .488], [.066, .553, .62], [.091, .711, .896]];
    ctx.save();
    ctx.lineCap = 'round';
    for (const [width, top, bottom] of falls) {
      const length = (bottom - top) * h;
      for (let i = 0; i < 22; i++) {
        const progress = frac(i * 4.31 + t * (1.3 + .6 * (i % 3)));
        const x = w * (.5 + width * (frac(i * .32) * 2 - 1) * (.9 + progress * .12));
        const y = top * h + progress * length;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + length * .13);
        stroke(ctx, '#edffff70', Math.max(1, unit * .028));
        disk(ctx, x, bottom * h - unit * .16 * Math.sin(Math.PI * progress),
          unit * .042 * (1 - progress), '#edffffab');
      }
    }
    // Drifting sun flecks and foam on the current.
    for (let i = 0; i < 42; i++) {
      const y = .33 + .63 * frac(t * .075 + i * .086);
      const x = .5 + (.018 + (y - .33) * .115) * Math.sin(43 * i + t * .48);
      const size = Math.sin(t * 3.8 + i * 12) * unit;
      sparkle(ctx, x * w, y * h, size * .089, '#fff');
    }
    ctx.restore();
  }

  channel(gate, bank, t, streams) {
    const { ctx, unit, w } = this;
    const { x, y, sign, farms } = bank;
    const width = unit * (.078 + .101 / Math.sqrt(streams)) * (this.tall ? .78 : 1);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w / 2, y - unit * .47);
    ctx.bezierCurveTo(w / 2, y + .04 * unit, x - sign * unit * .46, y + .08 * unit, x, y + unit * .08);
    let lastX = x, lastY = y + unit * .08;
    for (const f of farms.slice(0, gate.full + 1)) {
      const bendX = (lastX + f.x) * .5;
      const bendY = (lastY + f.y) * .5 + f.h * .29;
      const endY = f.y + f.h * .24;
      ctx.quadraticCurveTo(bendX, bendY, f.x, endY);
      lastX = f.x;
      lastY = endY;
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    stroke(ctx, '#064957aa', width * 1.47);
    stroke(ctx, '#039cd7', width * 1.17);
    stroke(ctx, '#25dbff', width);
    stroke(ctx, '#aafffa', width * .53);
    ctx.setLineDash([width * .75, width * .65, width * .26, width * 1.3]);
    ctx.lineDashOffset = -t * unit * 1.4;
    stroke(ctx, '#ffffff', width * .4);
    for (let i = 0; i < 5; i++) {
      disk(ctx, lastX + Math.sin(i * 5 + t * 4) * width * .62, lastY - width * frac(i * .41 + t * 2),
        width * (.09 + .034 * i), '#ddffffd9');
    }
    ctx.restore();
  }

  sluice(gate, bank, t, ready) {
    const { ctx, unit: s, art } = this;
    const lift = this.lift[gate.id];
    const jam = gate.duck === 0;
    const warning = gate.open && gate.full === 4;
    ctx.save();
    ctx.translate(bank.x, bank.y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.ellipse(0, .29, .53, .15, 0, 0, tau);
    ctx.fillStyle = '#132d21a8';
    ctx.fill();
    const image = art.gate;
    if (lift > .01) {
      const { width, height } = image;
      for (const side of [0, .81]) {
        ctx.drawImage(image, side * width, 0, .19 * width, height, side - .5, -.395, .19, .79);
      }
      ctx.beginPath();
      ctx.moveTo(-.32, -.22);
      ctx.lineTo(.32, -.22);
      ctx.lineTo(.32, .07);
      ctx.quadraticCurveTo(0, .23, -.32, .07);
      const water = ctx.createLinearGradient(0, -.22, 0, .16);
      water.addColorStop(0, '#045558');
      water.addColorStop(.65, '#0fdfff');
      water.addColorStop(1, '#e2fffa');
      ctx.fillStyle = water;
      ctx.fill();
      for (let i = 0; i < 9; i++) {
        disk(ctx, (i - 4) * .069, .09 + .04 * Math.sin(t * 7 + 2 * i), .037, '#efffffc0');
      }
    }
    ctx.drawImage(image, -.5, -.395 - lift * .076, 1, .79 - lift * .4);
    if (gate.full === 4 && !gate.open && !jam) {
      disk(ctx, 0, 0, .23, '#0e614b');
      ctx.beginPath();
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.moveTo(-.11, -.005);
      ctx.lineTo(-.027, .09);
      ctx.lineTo(.115, -.1);
      stroke(ctx, '#d6ff9f', .067);
    } else if (ready && gate.id === 0) {
      const y = -.54 - .055 * Math.sin(t * 5);
      ctx.beginPath();
      ctx.moveTo(-.19, y - .15);
      ctx.lineTo(0, y);
      ctx.lineTo(.19, y - .15);
      ctx.lineCap = ctx.lineJoin = 'round';
      stroke(ctx, '#632e0a', .17);
      stroke(ctx, '#fff78b', .1);
    }
    if (warning) {
      ctx.beginPath();
      ctx.arc(0, 0, .5, 0, tau);
      stroke(ctx, '#7b1d0d', .1);
      stroke(ctx, '#ffded1', .055);
      ctx.beginPath();
      ctx.arc(0, 0, .5, -Math.PI / 2, tau * gate.pressure - Math.PI / 2);
      stroke(ctx, '#ff3b13', .115);
      const cx = bank.sign * .49;
      disk(ctx, cx, 0, .235 + .018 * Math.sin(t * 9), '#fff2b8');
      disk(ctx, cx, 0, .204, '#d83714');
      ctx.font = '900 32px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.scale(.01, .01);
      ctx.textAlign = 'center';
      ctx.fillText('!', cx * 100, 11);
    }
    ctx.restore();
    if (jam) {
      duck(ctx, art.duck, 2, bank.x, bank.y + s * (.375 + .015 * Math.sin(t * 4)), 1.32 * s, -bank.sign);
    } else if (gate.duck !== null) {
      const progress = 1 - gate.duck / walkTime;
      const x = lerp(bank.farms[1].x, bank.x, progress);
      const y = lerp(bank.farms[1].y + s * .27, bank.y + s * .24, progress);
      duck(ctx, art.duck, Math.floor(t * 6) % 2, x, y - Math.abs(Math.sin(t * 17)) * .07 * s, 1.08 * s, -bank.sign);
    }
  }

  effectsAt(t) {
    const { ctx, art, unit: s } = this;
    this.effects = this.effects.filter(e => t - e.time < .78);
    for (const e of this.effects) {
      const bank = this.banks[e.id];
      const p = (t - e.time) / .78;
      const fill = e.name === 'fill';
      const { x, y } = fill ? bank.farms[e.farm] : bank;
      ctx.save();
      ctx.globalAlpha = Math.min(1, 2 * (1 - p));
      if (e.name === 'shoo') {
        duck(ctx, art.duck, 3, x - bank.sign * s * p * 1.38,
          y + s * (.25 - Math.sin(p * Math.PI) * 1.15), s, -bank.sign);
      }
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.4;
        const r = s * (.25 + p * .64);
        const px = x + r * Math.cos(angle), py = y + r * Math.sin(angle) * .64 - s * .5 * Math.sin(p * Math.PI);
        if (fill) sparkle(ctx, px, py, s * (1 - p) * .17, '#ffffab');
        else {
          const size = s * .17 * (1 - p);
          ctx.drawImage(art.drop, px - size * .5, py - size * .5, size, size);
        }
      }
      ctx.restore();
    }
  }

  draw(game, dt, reduced) {
    this.landscape(game);
    this.time += dt;
    const t = reduced ? 0 : this.time;
    const { ctx, unit } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    if (!reduced) this.waterfall(t);
    const won = game.phase === 'won';
    const streams = game.channels;
    for (const gate of game.gates) {
      const { id, open, fill, full } = gate;
      const bank = this.banks[id];
      const direction = this.tall && full > 1 ? -bank.sign : bank.sign;
      if (fill > 0) this.plot(ctx, bank.farms[full], false, fill, direction);
      if (open && !won) this.channel(gate, bank, t, streams);
      if (open && full === 4 && !won) {
        const f = bank.farms[0];
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.w * .48, f.h * (.39 + .075 * gate.pressure), 0, 0, tau);
        if (gate.pressure >= .999) {
          ctx.fillStyle = '#14aedce6';
          ctx.fill();
        }
        stroke(ctx, '#ff4415', unit * (.04 + gate.pressure * .08));
      }
      for (const f of bank.farms.slice(0, full)) {
        const p = Math.sin(3 * t + f.index * 5);
        sparkle(ctx, f.x + .24 * f.w * p, f.y - .23 * f.h, unit * (won ? .24 : .12) * p, '#ffffcc');
      }
      if (!won) {
        this.lift[id] = lerp(this.lift[id], Number(open), reduced ? 1 : clip(17 * dt));
        this.sluice(gate, bank, t, game.phase === 'ready');
      }
    }
    if (won && !reduced) {
      const elapsed = t - this.harvest;
      if (elapsed < 1.8) {
        const y = (.15 + elapsed * .62) * this.h;
        const beam = ctx.createLinearGradient(0, y - unit * 2, 0, y + unit);
        beam.addColorStop(0, '#ffd14400');
        beam.addColorStop(.68, '#ffef85b0');
        beam.addColorStop(1, '#ffed6200');
        ctx.fillStyle = beam;
        ctx.fillRect(0, y - unit * 2, this.w, unit * 3);
      }
      for (let i = 0; i < 74; i++) {
        const p = frac(.18 * t + i * .46);
        const x = (.5 + .45 * Math.sin(i * 38) + Math.sin(i + t * 2) * .03) * this.w;
        sparkle(ctx, x, (1 - p) * this.h, unit * .135 * Math.sin(p * Math.PI), '#fff18e');
      }
    }
    if (!reduced) this.effectsAt(t);
    else this.effects = [];
  }
}
