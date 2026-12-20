import { claimTime, floors, footprint, gap, lift } from './run.js';

const mix = (a, b, t) => a + (b - a) * t;
const unit = t => Math.min(1, Math.max(0, t));
const smooth = t => unit(t) ** 2 * (3 - 2 * unit(t));
const stride = .77;

export async function artwork() {
  const images = {};
  await Promise.all(['slabs', 'clerk', 'runner', 'lift', 'lift-doors', floors[0].room].map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    images[name] = img;
  }));
  return images;
}

// All measurements are in tile widths. The back of the floor narrows slightly
// toward the lift; picking uses the same row projection as painting.
export function project(run, width, height) {
  const span = 2.31 + (run.height - 1) * stride;
  const size = Math.min(width / (run.width + .22), height / span);
  const middle = width / size / 2;
  const top = (height / size - span) / 2 + 1.64;
  const points = run.cells.map((_, i) => {
    const row = Math.floor(i / run.width);
    const scale = .93 + .07 * row / (run.height - 1);
    const x = middle + (i % run.width - (run.width - 1) / 2) * scale;
    return { x, y: top + row * stride, scale };
  });
  return { points, size };
}

function halo(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  ramp.addColorStop(0, color);
  ramp.addColorStop(1, 'transparent');
  ctx.fillStyle = ramp;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function sprite(ctx, image, cell, columns, x, y, w, h) {
  const side = image.width / columns;
  ctx.drawImage(image, cell % columns * side, Math.floor(cell / columns) * side,
    side, side, x, y, w, h);
}

function prints(ctx) {
  ctx.save();
  ctx.scale(.85, .67);
  ctx.rotate(.32);
  ctx.fillStyle = '#ffe8ad';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(.129 * side, -.096 * side);
    ctx.rotate(.15 * side);
    ctx.beginPath();
    ctx.ellipse(0, -.061, .087, .123, 0, 0, 2 * Math.PI);
    ctx.roundRect(-.072, .087, .144, .088, .035);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export class Atrium {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.art = art;
    this.ctx = canvas.getContext('2d');
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }

  reset(run) {
    this.run = run;
    this.clock = 0;
    this.finish = null;
    this.claim = null;
    this.effects = [];
    this.hover = -1;
    this.facing = 1;
    this.resize();
  }

  resize() {
    if (!this.run) return;
    // Keep a valid projection until ResizeObserver reports the visible size.
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_000_000 / (w * h)));
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    const { size, points } = project(this.run, w, h);
    this.points = points;
    this.size = size;
    const density = size * ratio;
    this.ctx.setTransform(density, 0, 0, density, 0, 0);
    this.ctx.imageSmoothingQuality = 'medium';
    this.width = w / size;
    this.height = h / size;
    this.draw(0);
  }

  pick(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / this.size;
    const y = (event.clientY - rect.top) / this.size;
    const e = this.points[this.run.exit];
    if (Math.abs(e.x - x) < .59 && y < e.y && y >= e.y - 1.58) return this.run.exit;
    return this.points.findIndex(p => Math.abs(p.x - x) < p.scale * .5 && Math.abs(p.y - y) <= stride / 2);
  }

  react(event) {
    const { kind, cell } = event;
    const impact = { kind, cell, at: this.clock };
    if (kind === 'take' || kind === 'full') {
      const left = this.run.neighbor(cell, 'left');
      const right = this.run.neighbor(cell, 'right');
      const rank = i => i < 0 ? 0 : this.run.cells[i] === gap ? 1 : 2;
      const centerSide = this.points[cell].x > this.width / 2 ? -1 : 1;
      this.claim = { ...impact, side: Math.sign(rank(right) - rank(left)) || centerSide };
    }
    if (kind === 'remove' && this.claim) this.claim.departure = Math.max(this.claim.at + .35, this.clock);
    if (kind === 'win' || kind === 'fall' || kind === 'stranded') this.finish = impact;
    if (!this.motion.matches && cell >= 0) this.effects.push(impact);
  }

  draw(dt) {
    const { ctx, run, points, width, height } = this;
    this.clock += dt;
    const t = this.motion.matches ? 0 : this.clock;
    this.effects = this.effects.filter(e => this.clock - e.at < .72);
    const end = this.finish ? this.clock - this.finish.at : 0;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    if (t) this.dust(t);
    const impact = this.effects.findLast(e => e.kind === 'slap' || e.kind === 'full' || e.kind === 'take');
    if (impact) {
      const age = this.clock - impact.at;
      ctx.translate(0, Math.sin(53 * age) * Math.exp(-17 * age) * .046);
    }
    const targets = run.landingZones;
    for (let i = 0; i < run.cells.length; i++) {
      const p = points[i];
      if (run.cells[i] === gap) {
        if (targets.includes(i)) this.landingZone(p, t);
        continue;
      }
      const delay = (run.height - 1 - Math.floor(i / run.width)) * .024;
      const enter = this.motion.matches ? 1 : smooth((t + .08 - delay) / .25);
      ctx.save();
      ctx.translate(p.x, p.y + (1 - enter) * .33);
      ctx.scale(p.scale, 1);
      ctx.globalAlpha = enter;
      this.tile(i, t);
      ctx.restore();
    }
    this.elevator(end);
    this.effects.forEach(e => this.impact(e));
    this.player(end, t);
    if (run.status === 'won') this.doors(end);
    if (this.claim && (run.deadline !== null || this.clock - this.claim.departure < .22)) this.clerk();
    if (!run.hop) targets.forEach(i => this.plus(points[i], t));
    ctx.restore();
  }

  dust(t) {
    const { ctx, width, height } = this;
    ctx.fillStyle = '#fff3b9';
    for (let i = 0; i < 58; i++) {
      const light = Math.sin(i * 63.12 + t * .81);
      if (light <= 0) continue;
      const x = width * ((i * .618) % 1) + .13 * Math.sin(.31 * t + 7 * i);
      const y = height - ((i * 1.74 + t * (.11 + i % 5 * .02)) % height);
      ctx.globalAlpha = light * .42;
      ctx.beginPath();
      ctx.arc(x, y, .008 + i % 4 * .004, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  tile(i, t) {
    const { ctx, run, art } = this;
    const surface = run.cells[i];
    const warning = run.position === i && run.deadline !== null;
    const color = warning ? 4 : surface === footprint ? 3 : surface === lift ? 5 : (i * 7 + Math.floor(i / 4)) % 3;
    const pressed = this.effects.findLast(e => e.cell === i && ['land', 'slap', 'take', 'full'].includes(e.kind));
    if (pressed) {
      const age = this.clock - pressed.at;
      ctx.translate(0, Math.sin(age * 27) * Math.exp(-12 * age) * .105);
    }
    if (warning) ctx.translate(Math.sin(t * 60) * .013, .02);
    sprite(ctx, art.slabs, color, 3, -.5, -.384, 1, 1);
    // A soft strip of skylight crosses the polished tops, never the cut faces.
    const gleam = Math.sin(t * .58 - this.points[i].x * .7 - this.points[i].y * .35);
    if (gleam > .4) {
      ctx.fillStyle = 'rgba(255,251,211,' + (.17 * (gleam - .4)) + ')';
      ctx.fillRect(-.45, -.345, .9, .68);
    }
    if (surface === footprint && !warning) {
      if (run.bridges.has(i)) {
        ctx.strokeStyle = '#ffda6f';
        ctx.lineWidth = .043;
        ctx.strokeRect(-.438, -.319, .876, .638);
      }
      prints(ctx);
    }
    if (i === this.hover && run.aim(i)) {
      ctx.strokeStyle = '#ffb332';
      ctx.lineWidth = .037;
      ctx.strokeRect(-.43, -.319, .86, .638);
    }
  }

  landingZone(p, t) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.scale, 1);
    ctx.beginPath();
    ctx.roundRect(-.437, -.31, .874, .62, .047);
    ctx.fillStyle = 'rgba(255,191,61,' + (.26 + .09 * Math.sin(t * 7)) + ')';
    ctx.fill();
    ctx.strokeStyle = '#ffe484';
    ctx.lineWidth = .028;
    ctx.setLineDash([.078, .035]);
    ctx.stroke();
    ctx.restore();
  }

  // Paint the target above the raised slab, even when the gap is directly north.
  plus(p, t) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(p.x, p.y - .044);
    const size = Math.max(1, 48 / this.size) + .06 * Math.sin(t * 7);
    ctx.scale(size, size);
    ctx.fillStyle = '#362008';
    ctx.strokeStyle = '#ffdc71';
    ctx.lineWidth = .025;
    ctx.beginPath();
    ctx.arc(0, 0, .178, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe188';
    ctx.fillRect(-.108, -.028, .216, .056);
    ctx.fillRect(-.028, -.108, .056, .216);
    ctx.restore();
  }

  elevator(end) {
    const { ctx, run, points, art } = this;
    const { x, y } = points[run.exit];
    const size = 1.66;
    halo(ctx, x, y - .74, 1.55, 1.68, '#ffc84499');
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - .435, y - .11, .87, .45);
    ctx.clip();
    ctx.globalAlpha = .31;
    ctx.translate(x, y - .09);
    ctx.scale(1, -.49);
    ctx.drawImage(art.lift, -size / 2, -.96 * size, size, size);
    ctx.restore();
    halo(ctx, x, y, .78, .2, '#4d1b02bf');
    ctx.drawImage(art.lift, x - size / 2, y - size * .96 - .04, size, size);
    for (const side of [-1, 1]) halo(ctx, x + side * .54, y - .89, .3, .38, '#ffe68066');
    if (end > 0) halo(ctx, x + .168, y - 1.31, .12, .12, '#ff5a22');
  }

  doors(end) {
    const { ctx, run, points, art } = this;
    const { x, y } = points[run.exit];
    const fraction = this.motion.matches ? 1 : smooth((end - .32) / .34);
    ctx.save();
    ctx.translate(x - .83, y - 1.66 * .96 - .04);
    ctx.scale(1.66 / 800, 1.66 / 800);
    ctx.beginPath();
    ctx.rect(208, 256, 384, 480);
    ctx.clip();
    for (const start of [208, 400]) {
      const offset = (start === 208 ? -1 : 1) * (1 - fraction) * 192;
      ctx.drawImage(art['lift-doors'], start, 256, 192, 480, start + offset, 256, 192, 480);
    }
    ctx.restore();
  }

  player(end, t) {
    const { ctx, art, run, points } = this;
    const hop = run.hop;
    const from = points[run.position];
    const to = points[run.target];
    const phase = hop ? unit((run.time - hop.start) / hop.duration) : 0;
    const pct = smooth(phase);
    const dx = to.x - from.x;
    if (dx) this.facing = Math.sign(dx);
    const x = mix(from.x, to.x, pct);
    const y = mix(from.y, to.y, pct) + .16;
    const arc = this.motion.matches ? 0 : Math.sin(Math.PI * phase);
    const fall = run.status === 'fell' ? unit(end / .55) : 0;
    const won = run.status === 'won' ? smooth(end / .38) : 0;
    const height = arc * (hop?.slap ? .42 : .235);
    const size = (1.08 - won * .34) * (1 - fall) * mix(from.scale, to.scale, pct);
    const cell = fall ? 4 : run.carrying ? 5 : !hop ? 0 : dx ? (phase < .55 ? 2 : 3) : 1;
    if (hop?.slap) {
      ctx.save();
      const flight = smooth(phase / .84);
      ctx.translate(mix(from.x, to.x, flight), mix(from.y - .98, to.y, flight));
      ctx.rotate(-.26 * Math.sin(flight * Math.PI));
      sprite(ctx, art.slabs, 5, 3, -.49, -.38, .98, mix(.52, 1, flight));
      ctx.restore();
    }
    if (fall === 1 || (won && end > .66)) return;
    if (!fall) {
      halo(ctx, x + .09, y - .026, size * .51, size * .21, '#492504ae');
      halo(ctx, x, y - .03, size * (.38 - height * .26), size * .10, '#1b0c06d9');
    }
    ctx.save();
    ctx.translate(x, y - height - won * .38 + fall ** 2 * 2.6);
    if (!fall && !won && !hop) {
      ctx.save();
      ctx.globalAlpha = .17;
      ctx.scale(this.facing * size, -.29 * size);
      sprite(ctx, art.runner, cell, 3, -.5, -.94, 1, 1);
      ctx.restore();
    }
    ctx.rotate(dx * .12 * arc + fall * 2.4);
    ctx.scale(size * this.facing, size * (1 + .021 * Math.sin(t * 4) + .045 * arc));
    sprite(ctx, art.runner, cell, 3, -.5, -.94, 1, 1);
    if (run.carrying && !fall) sprite(ctx, art.slabs, 5, 3, -.44, -1.265, .88, .41);
    ctx.restore();
    if (run.deadline !== null) {
      const left = (run.deadline - run.time) / claimTime;
      ctx.fillStyle = '#680f08';
      ctx.fillRect(x - .42, y + .045, .84, .078);
      ctx.fillStyle = '#fff2a9';
      ctx.fillRect(x - .4, y + .057, .8 * left, .05);
    }
  }

  clerk() {
    const { ctx, run, art, points, claim } = this;
    const age = this.clock - claim.at;
    const p = points[claim.cell];
    const side = claim.side;
    const retreat = run.deadline !== null ? 0 : smooth((this.clock - claim.departure) / .22);
    const scale = this.motion.matches ? 1 : (.48 + .52 * smooth(age / .1)) * (1 - retreat);
    const raised = age < .08 || age > .48;
    ctx.save();
    ctx.translate(p.x + side * (.83 + .29 * retreat), p.y + .03 - (raised ? .095 : 0));
    ctx.scale(side * scale, scale);
    halo(ctx, 0, -.02, .53, .18, '#231206b0');
    sprite(ctx, art.clerk, raised ? 0 : 1, 2, -.5, -.96, 1, 1);
    ctx.restore();
  }

  impact({ kind, cell, at }) {
    const { ctx, art, points } = this;
    const age = this.clock - at;
    const { x, y } = points[cell];
    if (kind === 'remove') {
      const f = unit(age / .42);
      ctx.save();
      ctx.translate(x, y + f ** 2 * 1.45);
      ctx.scale(1 - f, 1 - f);
      ctx.rotate(f * .8);
      sprite(ctx, art.slabs, 4, 3, -.5, -.38, 1, 1);
      ctx.restore();
    } else if (kind === 'missing') {
      ctx.save();
      ctx.globalAlpha = 1 - unit(age / .46);
      ctx.strokeStyle = '#ff8661';
      ctx.lineWidth = .041;
      ctx.strokeRect(x - .43, y - .32, .86, .64);
      ctx.restore();
    } else if (kind === 'slap' || kind === 'win' || kind === 'take' || kind === 'full') {
      ctx.save();
      const f = unit(age / .64);
      ctx.globalAlpha = 1 - f;
      const spread = kind === 'win' ? 2 : 1;
      for (let i = 0; i < 18; i++) {
        const angle = 2.4 * i;
        const radius = (.2 + .83 * f) * spread;
        ctx.fillStyle = ['#fff1ba', '#ffb53d', '#fff7e1'][i % 3];
        ctx.fillRect(x + Math.sin(angle) * radius, y + Math.cos(angle) * radius * .48
          - 4 * f * (1 - f) * (.22 + i % 4 * .16) * spread, .042, .073);
      }
      ctx.restore();
    }
  }
}
