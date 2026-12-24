import { CENTER, ZENITH, clamp, height } from './spire.js';

const colors = ['#39e6ff', '#ff3caa', '#ffae32', '#b1ff38', '#9755ff', '#f3ceff'];
const color = tier => colors[Math.min(tier, 5)];
const RAD = Math.PI / 180;
const LANE = 76, METER = 18, PIVOT = 40;
const exhibit = [[0], [2, 0, 3], [4, 1, 2, 0], [0, 3, 1], [2, 0]];
const laneX = lane => (lane - CENTER) * LANE;
const worldY = altitude => -PIVOT - altitude * METER;

async function load(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url);
  await image.decode();
  return image;
}

export async function loadArt() {
  const [slate, crystals, plinth] = await Promise.all(['slate', 'crystals', 'plinth'].map(load));
  return { slate, crystals, plinth };
}

function lamp(hex) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 160;
  const ctx = sheet.getContext('2d');
  const halo = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  for (const [stop, alpha] of [[0, 'ff'], [.19, 'b2'], [.42, '53'], [.67, '1a'], [1, '00']]) {
    halo.addColorStop(stop, hex + alpha);
  }
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 160, 160);
  return sheet;
}

function line(ctx, x, y, a, b, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(a, b);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function diamond(ctx, x, y, w, h, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Cache the engraved scale rather than stroking hundreds of ticks per frame.
function protractor() {
  const plate = document.createElement('canvas');
  plate.width = plate.height = 1200;
  const ctx = plate.getContext('2d');
  ctx.translate(600, 600);
  ctx.scale(2, 2);
  for (const radius of [221, 248, 278]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, .74 * Math.PI, 2.26 * Math.PI);
    ctx.strokeStyle = radius === 248 ? '#cceeff45' : '#b6d8f121';
    ctx.stroke();
  }
  for (let a = -132; a <= 132; a++) {
    ctx.save();
    ctx.rotate(a * RAD);
    const major = a % 15 === 0;
    line(ctx, 0, -248, 0, -248 - (major ? 16 : a % 5 ? 4 : 8), major ? '#c5e6ff9e' : '#d6edff50');
    if (a % 45 === 0) diamond(ctx, 0, -278, 2.3, 4.6, '#ccefffbe');
    ctx.restore();
  }
  return plate;
}

export class Studio {
  constructor(canvas, art) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) throw new Error('Canvas unavailable');
    this.art = art;
    this.ring = protractor();
    this.lights = [...colors, '#ffffff', '#ff4534', '#000000'].map(lamp);
    this.dust = Array.from({ length: 108 }, () => ({
      x: Math.random() * 880 - 440, y: Math.random() * 660,
      size: .32 + Math.random() ** 4 * 1.9, speed: 8 + Math.random() * 24,
    }));
    this.reset();
  }

  reset() {
    this.effects = [];
    this.fragments = [];
    this.elapsed = 0;
    this.zoom = 1;
  }

  resize(width, height, field) {
    this.width = width;
    this.height = height;
    this.field = field;
    const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2200000 / (width * height)));
    this.ctx.canvas.width = Math.max(1, Math.round(width * ratio));
    this.ctx.canvas.height = Math.max(1, Math.round(height * ratio));
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.background = null;
  }

  laneAt(clientX, clientY) {
    const x = (clientX - this.cx) / this.scale;
    const y = clamp((clientY - this.cy) / this.scale, worldY(this.altitude), 0);
    return clamp(Math.round((x * Math.cos(this.angle) + y * Math.sin(this.angle)) / LANE) + CENTER, 0, 4);
  }

  effect(type, data) {
    if (type === 'merge') {
      const previous = this.effects.findLast(e => e.type === 'merge');
      if (previous && this.elapsed - previous.start < .5) {
        if (previous.lane === data.lane) data.points += previous.points;
        previous.points = 0;
      }
    }
    this.effects.push({ ...data, type, start: this.elapsed });
    if (type === 'lost') this.fragments = [];
  }

  glow(tier, x, y, w, h, alpha) {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.lights[tier], x - w, y - h, w * 2, h * 2);
    ctx.globalAlpha = 1;
  }

  gem(ctx, tier, x, y, w, h, rank = false) {
    const atlas = this.art.crystals;
    const cell = atlas.width / 5;
    ctx.drawImage(atlas, Math.min(4, tier) * cell, 0, cell, atlas.height, x - w / 2, y - h + 4, w, h);
    if (!rank) return;
    if (tier > 4) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(tier + 1, x, y - h / 2);
      return;
    }
    const cy = y - h / 2 + 4;
    this.glowForRank(ctx, tier, x, cy);
  }

  glowForRank(ctx, tier, x, y) {
    ctx.drawImage(this.lights[8], x - 28, y - 13, 56, 26);
    for (let i = 0; i <= tier; i++) {
      diamond(ctx, x + (i - tier / 2) * 7, y, 2.3, 3.5, '#ffffff');
    }
  }

  preview(canvas, tiers) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width / tiers.length;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    tiers.forEach((tier, i) => {
      const h = height(tier) * 18 + 6;
      const scale = Math.min(w * .73 / 72, canvas.height * .87 / (tiers.length > 1 ? 150 : h));
      ctx.save();
      ctx.translate(w * (i + .5), canvas.height / 2);
      ctx.scale(scale, scale);
      this.gem(ctx, tier, 0, h / 2 - 4, 72, h, true);
      ctx.restore();
    });
  }

  // Bake the slate texture and instrument into a full-resolution plate once
  // per composition. Re-sampling a large photo every frame is costly on CPU.
  backdrop(ringY, ready) {
    const { ctx, width, height, cx, cy, scale } = this;
    if (!this.background) {
      this.background = document.createElement('canvas');
      this.background.width = ctx.canvas.width;
      this.background.height = ctx.canvas.height;
      const plate = this.background.getContext('2d', { alpha: false });
      plate.setTransform(ctx.getTransform());
      const size = Math.max(height, (height - cy) / .48, cx / 1.59, (width - cx) / 1.59);
      plate.drawImage(this.art.slate, cx - size * 1.6, cy + 42 * scale - size, size * 3.2, size * 1.48);
      plate.translate(cx, cy);
      plate.scale(scale, scale);
      plate.globalAlpha = ready ? 1 : .58;
      plate.drawImage(this.ring, -300, ringY - 300, 600, 600);
    }
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(this.background, 0, 0);
    ctx.restore();
  }

  draw(game, phase, dt, reduced) {
    const { ctx, field } = this;
    const ready = phase === 'ready';
    const broken = phase === 'lost' || phase === 'falling';
    const playing = phase === 'playing' || phase === 'falling';
    this.elapsed += dt;
    this.reduced = reduced;
    this.motion = reduced ? 0 : this.elapsed;
    this.altitude = game.altitude;
    const zoom = Math.min(1, 30 / (this.altitude + (game.piece ? 10 : 3)));
    this.zoom += (zoom - this.zoom) * (reduced ? 1 : Math.min(1, dt * 7));
    this.zoom = Math.min(zoom * 1.04, this.zoom);
    const span = ready ? 528 : playing ? 650 / this.zoom : 106 + METER * (this.altitude + 2);
    const scale = Math.max(.01, Math.min(field.width / (ready ? 505 : 494), field.height / span));
    this.scale = scale;
    this.cx = field.left + field.width / 2;
    this.cy = field.top + (field.height + span * scale) / 2 - 52 * scale;
    const wobble = game.critical ? Math.sin(this.motion * 22) * (1 + game.strain * .48) : 0;
    this.angle = RAD * (ready ? -3.2 + Math.sin(this.motion * .78) * 1.65 : game.lean + wobble);
    const t = this.elapsed;
    this.effects = this.effects.filter(e => t - e.start < 1.24);

    const ringY = ready ? -202 : -224;
    this.backdrop(ringY, ready);
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.scale(scale, scale);
    this.air(game.gravity, ringY, ready);
    const columns = ready ? exhibit : game.columns;
    this.floor(columns, broken);
    ctx.save();
    ctx.rotate(this.angle);
    this.beam(ready ? null : game);
    if (broken) this.breakApart(columns);
    else {
      if (playing && !game.endless) this.zenith(game);
      this.tower(columns, ready, game.danger);
    }
    ctx.restore();
    if (ready) {
      ctx.save();
      ctx.translate(20, -445 + Math.sin(this.motion * 1.9) * 7);
      ctx.rotate(.14 + .08 * Math.sin(this.motion));
      this.glow(0, 0, 0, 120, 80, .35);
      this.gem(ctx, 0, 0, 23, 77, 46);
      this.glint(-22, -15, 1);
      ctx.restore();
    } else if (game.piece && !broken && playing) this.falling(game);
    if (!broken) this.flashes();
    ctx.restore();
  }

  air(gravity, ringY, ready) {
    const { ctx, motion } = this;
    ctx.save();
    ctx.translate(0, ringY);
    ctx.setLineDash([2, 7]);
    line(ctx, 0, -290, 0, 166, '#e6f5ff63');
    ctx.setLineDash([]);
    ctx.rotate((ready ? Math.sin(motion * .8) * .06 : gravity * RAD));
    line(ctx, 0, -273, 0, -230, '#baffffe0', 1.5);
    diamond(ctx, 0, -247, 4.5, 8, '#a4ffff');
    this.glow(0, 0, -247, 18, 21, .4);
    ctx.restore();
    const drift = Math.tan(gravity * RAD);
    for (const particle of this.dust) {
      const { size, speed, y } = particle;
      const py = (y + motion * speed) % 660 - 600;
      const x = particle.x + Math.sin(y + motion * .33) * 8 + drift * (py + 290);
      const alpha = (.35 + .19 * Math.sin(motion + y)) * clamp(Math.min(20 - py, py + 590) / 100, 0, 1);
      ctx.globalAlpha = alpha;
      if (size < 1.6) {
        ctx.fillStyle = '#d4ecff';
        ctx.fillRect(x, py, size, size);
      } else {
        line(ctx, x, py, x + 9 * drift, py + 9, '#cdfbff', 1.1);
      }
    }
    ctx.globalAlpha = 1;
  }

  floor(columns, broken) {
    const { ctx } = this;
    this.glow(8, 0, 40, 345, 34, .97);
    this.glow(8, 0, 46, 185, 16, 1);
    ctx.globalCompositeOperation = 'lighter';
    columns.forEach((stack, lane) => {
      if (!stack.length) return;
      const x = laneX(lane);
      const tier = Math.min(stack[0], 5);
      this.glow(tier, x, 71, 82, 135, .07);
      this.glow(tier, x, 52, 90, 9, .19);
      this.glow(tier, x + 10, 70, 58, 2, .08);
    });
    ctx.globalCompositeOperation = 'source-over';
    // The deck rocks on a fixed machined bearing.
    const metal = ctx.createLinearGradient(-64, 0, 64, 0);
    for (const [n, c] of [[0, '#151d27'], [.14, '#889ba9'], [.29, '#192531'], [.54, '#050914'], [.85, '#343945'], [1, '#9193a6']]) {
      metal.addColorStop(n, c);
    }
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(-70, 40); ctx.lineTo(-24, -8);
    ctx.lineTo(24, -8); ctx.lineTo(70, 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#080c12';
    ctx.fillRect(-71, 40, 142, 5);
    line(ctx, -70, 39, 70, 39, '#94b5ce83');
    if (!broken) this.glow(0, 0, 11, 75, 9, .19);
  }

  beam(game) {
    const ctx = this.ctx;
    ctx.drawImage(this.art.plinth, -211, -50, 422, 58);
    const light = game?.critical ? 7 : game?.danger ? 2 : 0;
    const rim = light === 7 ? '#ff4534' : colors[light];
    ctx.globalCompositeOperation = 'lighter';
    this.glow(light, 0, -10, 320, 8, game?.danger ? .8 : .24);
    ctx.globalCompositeOperation = 'source-over';
    if (game?.danger) {
      line(ctx, -208, -10, 208, -10, rim, 3);
      this.glow(light, Math.sign(game.load) * 188, -9, 110, 45, .51);
    }
    if (!game) return;
    for (let i = 0; i < 5; i++) {
      const x = laneX(i);
      const selected = game.piece?.lane === i;
      line(ctx, x - 24, -22, x + 24, -22, selected ? '#fffffc' : '#d9faff55', selected ? 3 : 1);
      if (selected) this.glow(0, x, -22, 63, 21, .52);
    }
  }

  zenith(game) {
    const ctx = this.ctx;
    const y = worldY(ZENITH);
    const stroke = game.altitude >= ZENITH ? '#b0ffdf' : '#cee6ff94';
    ctx.setLineDash([5, 6]);
    line(ctx, -209, y, 209, y, stroke, 1.3);
    ctx.setLineDash([]);
    for (const side of [-1, 1]) diamond(ctx, side * 211, y, 4, 6, stroke);
    ctx.fillStyle = '#d7e9fb';
    ctx.textAlign = 'left';
    ctx.font = '500 ' + clamp(11 / this.scale, 11, 19) + 'px "Prism Mono", monospace';
    ctx.fillText('ZENITH  24 m', -208, y - 12);
  }

  tower(columns, ready, danger) {
    const { ctx, motion } = this;
    const pieces = [];
    columns.forEach((stack, lane) => {
      let top = 0;
      for (const tier of stack) {
        const y = worldY(top), x = laneX(lane);
        const h = height(tier) * METER + 6;
        const light = Math.min(5, tier);
        pieces.push({ x, y, h, tier, light });
        top += height(tier);
      }
    });
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, h, light } of pieces) {
      this.glow(light, x, y - h * .4, 125, h + 64, .19 + light * .018);
      this.glow(light, x, y + 3, 91, 23, .38);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const { x, y, h, tier, light } of pieces) {
      ctx.save();
      ctx.translate(x, y);
      const twist = danger ? .028 : .005;
      ctx.rotate(Math.sin(x + y + motion * (danger ? 21 : 2)) * twist);
      this.gem(ctx, tier, 0, 0, 72, h, !ready);
      ctx.globalCompositeOperation = 'lighter';
      this.glow(light, 0, 0, 53, 9, .35);
      const shine = Math.max(0, Math.sin(motion * 1.9 + x + y)) ** 18;
      if (shine > .02) this.glint(23, 5 - h, shine);
      ctx.restore();
      if (danger) {
        const sign = Math.sign(this.angle);
        for (let i = 0; i < 3; i++) {
          const y1 = y + 7 - i * 6;
          line(ctx, x + 36 * sign, y1, x + (44 + 4 * i) * sign, y1 - i * 4, '#ffca84', 1.4);
        }
      }
    }
  }

  glint(x, y, strength) {
    this.glow(6, x, y, 35, 2, strength);
    this.glow(6, x, y, 2, 19, strength);
    this.glow(6, x, y, 8, 8, strength);
  }

  falling(game) {
    const { ctx, angle } = this;
    const { lane, tier, y } = game.piece;
    const targetY = worldY(game.tops[lane]);
    const tx = laneX(lane) * Math.cos(angle) - targetY * Math.sin(angle);
    const ty = laneX(lane) * Math.sin(angle) + targetY * Math.cos(angle);
    const lift = (y - game.tops[lane]) * METER;
    const limit = this.field.width / this.scale / 2 - 38;
    const px = clamp(tx - lift * Math.tan(game.gravity * RAD), -limit, limit);
    const py = ty - lift;
    const h = height(tier) * METER + 6;
    const match = game.columns[lane].at(-1) === tier;
    if (lift > h) {
      ctx.setLineDash([2, 7]);
      line(ctx, px, py, tx, ty - h / 2, color(tier) + 'aa', 1.7);
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(angle);
      ctx.strokeStyle = color(tier);
      ctx.lineWidth = 1.6;
      ctx.fillStyle = color(tier) + '26';
      ctx.beginPath();
      ctx.roundRect(-34, -h + 5, 68, h - 6, 7);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 16px "Prism Sans", sans-serif';
      ctx.textAlign = 'center';
      if (match) ctx.fillText('Fuse', 0, -h / 2 + 8);
      else {
        line(ctx, -9, -h / 2, 0, 7 - h / 2, color(tier), 2);
        line(ctx, 9, -h / 2, 0, 7 - h / 2, color(tier), 2);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle * clamp(1 - lift / 80, 0, 1));
    this.glow(tier, 0, -h / 2, 116, 90, .45);
    this.gem(ctx, tier, 0, 0, 72, h, true);
    this.glint(-20, 6 - h, .88);
    ctx.restore();
  }

  flashes() {
    const { ctx, angle, elapsed, reduced } = this;
    for (const e of this.effects) {
      const t = elapsed - e.start;
      if (e.type !== 'merge' && e.type !== 'land' && e.type !== 'won') continue;
      const win = e.type === 'won';
      const x = win ? 0 : laneX(e.lane);
      const y = worldY(win ? ZENITH : e.top);
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(x, y);
      if (e.type === 'land') {
        if (t < .14 && !reduced) {
          this.glow(e.tier, 0, -73, 40, 130, .36 * (1 - t / .14));
          line(ctx, 0, 0, 0, (e.top - e.y) * METER, color(e.tier) + '9a', 2);
        }
      } else {
        if (!reduced) {
          const light = win ? 6 : Math.min(5, e.tier);
          ctx.globalCompositeOperation = 'lighter';
          this.glow(light, 0, 0, 220, 145, Math.max(0, .85 - t * 2.2));
          this.glint(0, 0, Math.max(0, 1 - t * 2));
          ctx.globalCompositeOperation = 'source-over';
          for (let i = 0; i < (win ? 88 : 21); i++) {
            const pace = (65 + 162 * Math.sin(i * 8.71) ** 2) * (win ? 2 : 1);
            const dx = Math.sin(i * 2.4) * t * pace;
            const dy = -Math.cos(i * 2.4) * t * pace + 158 * t * t;
            ctx.globalAlpha = clamp(1.22 - t * (win ? 1 : 1.6), 0, 1);
            diamond(ctx, dx, dy, 2.2, 4.5, win ? color(i % 5) : i % 2 ? '#fff' : color(e.tier));
          }
        }
        if (!win && e.points) {
          ctx.rotate(-angle);
          ctx.globalAlpha = clamp((1 - t) * 4, 0, 1);
          const left = x * Math.cos(angle) - y * Math.sin(angle) > 0;
          const tx = left ? -53 : 53;
          ctx.textAlign = left ? 'right' : 'left';
          ctx.font = '600 ' + clamp(11 / this.scale, 20, 29) + 'px "Prism Sans", sans-serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#081223bb';
          ctx.fillStyle = '#fff';
          const label = '+' + e.points + '  ·  ' + e.top + ' m';
          const lift = reduced ? -12 : -6 - t * 38;
          ctx.strokeText(label, tx, lift);
          ctx.fillText(label, tx, lift);
        }
      }
      ctx.restore();
    }
  }

  breakApart(columns) {
    const { ctx, elapsed, fragments } = this;
    if (!fragments.length) {
      columns.forEach((column, lane) => {
        let top = 0;
        for (const tier of column) {
          for (let i = 0; i < 6; i++) {
            fragments.push({
              x: laneX(lane), y: worldY(top + height(tier) * Math.random()),
              vx: (Math.random() - .5) * 430 + Math.sign(this.angle) * 95,
              vy: -Math.random() * 220, spin: Math.random() * 17 - 8, tier,
              start: elapsed, size: 9 + Math.random() * 24,
            });
          }
          top += height(tier);
        }
      });
    }
    for (const f of fragments) {
      const t = this.reduced ? 1 : Math.min(1, elapsed - f.start);
      const x = f.x + f.vx * t;
      const floor = 32 - f.size / 2 - x * Math.tan(this.angle);
      const y = Math.min(floor, f.y + f.vy * t + 1400 * t * t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * f.spin);
      this.glow(Math.min(f.tier, 5), 0, 0, f.size * 1.5, f.size, .38);
      ctx.beginPath();
      ctx.moveTo(-f.size * .5, -f.size * .25);
      ctx.lineTo(f.size * .35, -f.size * .43);
      ctx.lineTo(f.size * .16, f.size * .42);
      ctx.clip();
      this.gem(ctx, f.tier, 0, f.size * .5, f.size, f.size);
      ctx.restore();
    }
  }
}
