import { drawExplorer } from './crew.js';
import { drawPiece } from './kit.js';
import { pieces, trace, point } from './mission.js';

const tau = Math.PI * 2;
const mint = '#71ffdf';

export async function loadArt() {
  const art = {};
  await Promise.all(['vault', 'ice', 'forge', 'rover', 'pod', 'shard'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function line(c, x, y, dx, dy, color, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(dx, dy);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function disk(c, x, y, radius, fill) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  c.fillStyle = fill;
  c.fill();
}

function light(c, x, y, size, color) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, size);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  disk(c, x, y, size, gradient);
}

function label(c, x, y, text, size, color, bg) {
  c.font = '800 ' + size + 'px Epilogue, sans-serif';
  const w = c.measureText(text).width + size * 1.55;
  c.fillStyle = bg;
  c.beginPath();
  c.roundRect(x - w / 2, y - size, w, size * 2, 4);
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, x, y + 1);
}

function support(c, x, from, to, scale, far) {
  c.save();
  c.translate(x, from);
  c.scale(scale, (far ? 1 : -1) * scale);
  const h = Math.abs(to - from) / scale;
  const steel = c.createLinearGradient(-5, 0, 5, 0);
  steel.addColorStop(0, far ? '#0d1421' : '#3b2a27');
  steel.addColorStop(.24, far ? '#798cba' : '#fff0bd');
  steel.addColorStop(.43, far ? '#474e70' : '#a68269');
  steel.addColorStop(1, '#211e2c');
  c.fillStyle = steel;
  c.fillRect(-5, 0, 10, h);
  for (let y = 12; y < h - 8; y += 18) {
    c.fillStyle = '#202330';
    c.fillRect(-6, y, 12, 5);
    c.fillStyle = far ? '#668dbe' : '#f09b31';
    c.fillRect(-5, y, 10, 1.5);
  }
  c.fillStyle = '#151a29';
  c.fillRect(-14, -3, 28, 9);
  c.fillStyle = far ? '#657ca8' : '#feaa3e';
  c.fillRect(-12, 2, 24, 3);
  c.restore();
}

function pin(c, x, y, size, far) {
  disk(c, x, y + size * .16, size, '#181927');
  disk(c, x, y, size * .83, far ? '#8696af' : '#ffe2a1');
  disk(c, x, y, size * .65, '#232434');
  disk(c, x, y, size * .32, far ? '#9fe8ff' : '#ff952d');
}

export class Planet {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.base = document.createElement('canvas');
    this.dust = Array.from({ length: 68 }, (_, i) => ({
      x: i * .618 % 1, y: (i * .379) % 1, speed: 3 + i % 14,
    }));
    this.resize();
  }

  resize() {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.ratio = Math.min(2.5, devicePixelRatio, Math.sqrt(4000000 / (this.w * this.h)));
    this.unit = Math.min(this.h * (this.h < 420 ? .062 : .07), this.w * .113);
    this.scale = Math.max(.44, this.unit / 55);
    this.font = Math.max(11, Math.min(15, this.w * .016, this.h * .022));
    for (const layer of [this.canvas, this.base]) {
      layer.width = Math.round(this.w * this.ratio);
      layer.height = Math.round(this.h * this.ratio);
      layer.getContext('2d').scale(this.ratio, this.ratio);
    }
    this.key = '';
  }

  x(i) { return this.w * (.14 + .72 * i / this.stage.spans); }
  y(level, far) { return this.h / 2 + (far ? 1 : -1) * (.107 * this.h + this.unit * level); }

  // Cache the untouched rock, tools and both truss assemblies between edits.
  landscape(game, aim, kind) {
    const { base, w, h, stage, unit, scale } = this;
    const c = base.getContext('2d');
    const plate = this.art[stage.view];
    const crop = Math.min(1, w / h * .66);
    const offset = stage.view === 'forge' ? .23 : .77;
    c.drawImage(plate, (1 - crop) * offset * plate.width, 0, crop * plate.width, plate.height, 0, 0, w, h);
    const fade = c.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, '#12222c12');
    fade.addColorStop(.35, '#ffb34e00');
    fade.addColorStop(.57, '#1e156900');
    fade.addColorStop(.69, '#0c0b3644');
    fade.addColorStop(1, '#03071e80');
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h);
    const path = trace(stage.start, game.slots);
    const plan = aim === null ? null : game.preview(aim, kind);
    const ghost = plan?.path && game.slots[aim] !== kind;
    for (const far of [false, true]) {
      const ground = h * (far ? .565 : .435);
      const sign = far ? 1 : -1;
      const y = level => this.y(level, far);
      c.save();
      if (game.phase === 'build' || game.phase === 'lost') {
        c.setLineDash([2, 6]);
        for (let i = 0; i <= stage.spans; i++) {
          const x = this.x(i);
          line(c, x, y(0), x, y(3), far ? '#d1f7ff4d' : '#52332052');
          for (let j = 0; j <= 3; j++) disk(c, x, y(j), 2.2 * scale, far ? '#e0faff99' : '#6d452d99');
        }
        c.setLineDash([]);
      }
      for (let i = 0; i <= stage.spans; i++) {
        const x = this.x(i);
        const built = i === 0 || game.slots[i] || game.slots[i - 1];
        const top = y(path[i]);
        if (!far) {
          const shadow = c.createRadialGradient(x, ground, 0, x, ground, 32 * scale);
          shadow.addColorStop(0, '#301b18bb');
          shadow.addColorStop(1, '#301b1800');
          c.fillStyle = shadow;
          c.beginPath();
          c.ellipse(x, ground, 32 * scale, 5 * scale, 0, 0, tau);
          c.fill();
        }
        if (built) support(c, x, ground, top, scale, far);
        else pin(c, x, ground, 6 * scale, far);
      }
      for (const [i, part] of game.slots.entries()) {
        const x = this.x(i), endX = this.x(i + 1);
        if (part) {
          drawPiece(c, { kind: part, x, endX, y: y(path[i]), endY: y(path[i + 1]), far, unit });
        } else if (!ghost || aim !== i) {
          c.setLineDash([4 * scale, 7 * scale]);
          line(c, x, y(path[i]), endX, y(path[i]), far ? '#b5dbff80' : '#44230c88', 2 * scale);
          c.setLineDash([]);
        }
        if (ghost && i > aim && part && plan.path[i] !== path[i]) {
          c.save();
          c.globalAlpha = .38;
          drawPiece(c, { kind: part, x, endX, y: y(plan.path[i]), endY: y(plan.path[i + 1]), far, unit });
          c.restore();
        }
        if (i === aim && ghost) {
          const from = y(plan.path[i]), to = y(plan.path[i + 1]);
          c.save();
          c.globalAlpha = .68;
          drawPiece(c, { kind, x, y: from, endX, endY: to, far, unit });
          c.restore();
          const color = far ? '#9cfaff' : '#fffcdb';
          const outline = far ? '#065179' : '#b74313';
          c.setLineDash([6, 4]);
          const route = [0, .25, .75, 1].map(t => point(kind, t));
          for (const [j, a] of route.slice(0, -1).entries()) {
            const b = route[j + 1];
            const pos = p => [x + (endX - x) * p.x, from + (p.drop + .08) * unit * sign];
            line(c, ...pos(a), ...pos(b), outline, 5 * scale);
            line(c, ...pos(a), ...pos(b), color, 2.5 * scale);
          }
          c.setLineDash([]);
          disk(c, endX, to, 8 * scale, outline);
          disk(c, endX, to, 5 * scale, color);
          if (game.phase === 'build') {
            const level = Math.max(plan.path[i], plan.path[i + 1]);
            const tagY = y(level) + sign * Math.max(unit * .62, this.font * 1.55);
            if (tagY > 55 && tagY < h * .875) {
              label(c, (x + endX) / 2, tagY, far ? pieces[kind].copy : pieces[kind].name,
                this.font, color, far ? '#123a58ef' : '#873312ee');
            }
          }
        }
      }
      for (const [i, level] of path.entries()) {
        if (i === 0 || game.slots[i] || game.slots[i - 1]) pin(c, this.x(i), y(level), 8 * scale, far);
      }
      c.restore();
    }
    this.machines(c);
  }

  machines(c) {
    const { w, h, scale, art, stage } = this;
    const x = this.x(0);
    const width = Math.min(.125 * w, .17 * h);
    const shadow = c.createLinearGradient(0, 0, width, 0);
    shadow.addColorStop(0, '#30130c24');
    shadow.addColorStop(.4, '#30130ceb');
    shadow.addColorStop(1, '#30130c00');
    c.fillStyle = shadow;
    c.beginPath();
    c.ellipse(x * .52, h * .433, width * .59, width * .057, 0, 0, tau);
    c.fill();
    const height = width * art.rover.height / art.rover.width;
    c.drawImage(art.rover, x * .5 - width / 2, h * .435 - height, width, height);

    const hand = this.y(stage.start, true);
    const left = x * .24;
    for (const a of [left, x * .83]) line(c, a, h * .55, a, hand, '#20283c', 4 * scale);
    line(c, left, hand, x, hand, '#0c1728', 10 * scale);
    line(c, left, hand, x, hand, '#fd9e40', 4 * scale);
    pin(c, left, hand, 8 * scale, true);

    const end = this.x(stage.spans);
    const dock = this.y(stage.end, true);
    const px = w * .93;
    const tall = Math.min(w * .163, h * .176);
    const wide = tall * art.pod.width / art.pod.height;
    for (const dx of [-1, 1]) {
      const cable = px + dx * wide * .28;
      line(c, cable, h * .55, cable, dock, '#122131', 4 * scale);
      line(c, cable, h * .55, cable, dock, '#a8c6df', scale);
    }
    line(c, end, dock, px, dock, '#0d2534', 11 * scale);
    line(c, end, dock, px, dock, mint, 4 * scale);
    light(c, px, dock + tall * .18, tall * .86, '#27feb486');
    c.drawImage(art.pod, px - wide / 2, dock - tall * .29, wide, tall);
    disk(c, end, dock, 7 * scale, '#033943');
    disk(c, end, dock, 4.5 * scale, mint);
  }

  targets(c, game, time) {
    const { stage, scale, unit } = this;
    for (const [joint, at] of stage.rocks) {
      const x = this.x(joint), y = this.y(at, true);
      const size = unit * .86;
      light(c, x, y, size * .94, '#ff481594');
      c.drawImage(this.art.shard, x - size / 2, y - size / 2, size, size);
      for (let n = 0; n < 5; n++) {
        const p = (time * .55 + n * .2) % 1;
        disk(c, x + Math.sin(n * 5) * p * size, y - p * size * .7, scale * 2 * (1 - p), '#ff8233');
      }
    }
    for (const [joint, at] of stage.rings) {
      const x = this.x(joint), y = this.y(at, true);
      const radius = Math.max(12, Math.min(unit * .41, this.w * .048));
      const done = game.collected.has(joint);
      const color = done ? mint : '#8eefff';
      light(c, x, y, radius * 2.25, '#39cafe92');
      disk(c, x, y, radius, '#083659');
      c.strokeStyle = color;
      c.lineWidth = radius * .125;
      c.stroke();
      for (let k = 0; k < 3; k++) {
        const a = time * 1.3 + tau * k / 3;
        c.beginPath();
        c.arc(x, y, radius * 1.21, a, a + 1.22);
        c.lineWidth = 1.4;
        c.stroke();
      }
      c.font = '800 ' + Math.round(radius * .88) + 'px Epilogue, sans-serif';
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(done ? '+3' : 'O₂', x, y + 1);
    }
    const x = this.w * .93;
    const dock = this.y(stage.end, true);
    const tall = Math.min(this.w * .163, this.h * .176);
    light(c, x, dock - tall * .24, tall * (.2 + .05 * Math.sin(time * 4)), '#67fff9cd');
  }

  explorers(c, game, time) {
    const path = trace(this.stage.start, game.slots);
    const size = Math.min(this.h * .09, this.w * .094);
    for (const [index, person] of game.crew.entries()) {
      const { span, elapsed, saved } = person;
      const part = game.slots[span];
      let x = this.x(span);
      let y = this.y(path[span], true);
      let pose = 'idle';
      let fade = 1;
      if (elapsed < 0) {
        x -= this.w * (index ? .083 : .034) * Math.min(1, -elapsed / (index ? 1.09 : .4));
      } else if (span === this.stage.spans && path[span] === this.stage.end) {
        const u = Math.min(1, elapsed / .42);
        x += this.w * .067 * u;
        fade = 1 - u * u;
        pose = 'saved';
      } else if (part) {
        const p = point(part, elapsed / pieces[part].seconds);
        x += (this.x(span + 1) - x) * p.x;
        y += p.drop * this.unit;
        pose = { stairs: 'ladder', ramp: 'zip', bridge: 'rail', wall: 'drop' }[part];
      }
      if (saved) continue;
      c.save();
      c.globalAlpha = fade;
      drawExplorer(c, { x, y, size, pose, phase: time * (pose === 'idle' ? 2 : 10) + index * 2, second: !!index });
      c.restore();
    }
  }

  render(game, aim, kind, time, effect) {
    const { c, w, h } = this;
    this.stage = game.stage;
    const key = [w, h, game.level, game.phase, ...game.slots, aim, kind].join(':');
    if (key !== this.key) {
      this.landscape(game, aim, kind);
      this.key = key;
    }
    c.drawImage(this.base, 0, 0, w, h);
    if (time) {
      for (const p of this.dust) {
        const x = (p.x * w + time * p.speed) % w;
        disk(c, x, (.29 + p.y * .14) * h, .5 + p.speed / 16, '#fff1b48c');
        disk(c, w * p.x, (.59 + p.y * .4) * h, .85 + .5 * Math.sin(time * 2 + p.speed), '#dcf3ffa3');
      }
    }
    this.targets(c, game, time);
    this.explorers(c, game, time);
    if (effect && time - effect.time < .48) {
      const t = (time - effect.time) / .48;
      for (const far of [false, true]) {
        const x = this.x(effect.index + .5), y = this.y(effect.level, far);
        c.save();
        c.globalAlpha = (1 - t) ** 2;
        light(c, x, y, this.unit * 1.4, far ? '#5cffffcc' : '#fff5b2ee');
        for (let j = 0; j < 16; j++) {
          const dx = this.unit * Math.sin(j * 23) * t;
          const dy = this.unit * (.6 * t * t - Math.cos(j * 19) * t) * (far ? 1 : -1);
          disk(c, x + dx, y + dy, this.scale * 2.4, far ? '#bdffff' : '#ffd27b');
        }
        c.restore();
      }
    }
  }
}
