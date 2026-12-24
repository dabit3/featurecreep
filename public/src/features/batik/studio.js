import { SIZE, TAU } from './motifs.js';
import { PEEL, PERIOD, WASH } from './cloth.js';
import { outline, printMotif, dot } from './print.js';
import { Wax } from './wax.js';

const ink = [[255, 255, 255], [255, 181, 43], [205, 83, 43], [24, 55, 115]];
const clamp = x => Math.max(0, Math.min(1, x));
const grain = new Float32Array(SIZE * SIZE);
for (let i = 0; i < grain.length; i++) {
  const x = i % SIZE, y = Math.floor(i / SIZE);
  grain[i] = ((x * 151 ^ y * 313 ^ (x + 41) * y) & 31) / 31 - .5 +
    .5 * Math.sin(x * .11 + Math.sin(y * .22)) + .4 * Math.cos(y * .1 - Math.sin(x * .3));
}

function stain(pixels, cloth, progress) {
  const { wave, colors } = cloth;
  const front = progress * (wave.last + 45);
  const data = pixels.data;
  for (let i = 0; i < colors.length; i++) {
    const next = ink[colors[i]], prev = ink[wave.before[i]];
    const d = front - wave.time[i];
    const f = grain[i];
    const wet = clamp((d + 12 + f * 7) / 30);
    const rim = clamp(1 - Math.abs(d - 18) / 24);
    const shine = clamp(1 - Math.abs(d - 5) / 6) * (42 + f * 22);
    const texture = f * 12;
    for (let j = 0; j < 3; j++) {
      let dye = next[j];
      if (prev !== next && progress < 1) {
        dye = prev[j] + (next[j] - prev[j]) * wet - rim * 36 + shine;
      }
      data[i * 4 + j] = dye + texture;
    }
    data[i * 4 + 3] = 255;
  }
}

function guides(ctx, cloth) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const loop of cloth.loops) {
    const path = outline(loop.points);
    if (loop.stage < cloth.stage) continue;
    if (loop.stage > cloth.stage) {
      ctx.setLineDash([2, 3.8]);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = cloth.stage ? '#69320b8c' : '#8b46119c';
      ctx.stroke(path);
      ctx.setLineDash([]);
      continue;
    }
    ctx.fillStyle = '#ffe15238';
    ctx.fill(path);
    ctx.save();
    ctx.shadowBlur = 23;
    ctx.shadowColor = '#ffae00';
    ctx.strokeStyle = '#a44b0a';
    ctx.lineWidth = 5.8;
    ctx.stroke(path);
    ctx.shadowBlur = 9;
    ctx.shadowColor = '#ffbd00';
    ctx.lineWidth = 4.7;
    ctx.strokeStyle = '#ffb000';
    ctx.stroke(path);
    ctx.shadowBlur = 4;
    ctx.lineWidth = 2.35;
    ctx.strokeStyle = '#ffffa4';
    ctx.stroke(path);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'white';
    ctx.stroke(path);
    ctx.restore();
  }
  ctx.restore();
}

function glow(ctx, p, radius, tint) {
  const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
  gradient.addColorStop(0, tint);
  gradient.addColorStop(1, tint.slice(0, 7) + '00');
  dot(ctx, p.x, p.y, radius, gradient);
}

function glint(ctx, p, r) {
  glow(ctx, p, r * 1.7, '#fff347cd');
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.lineTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
  }
  ctx.fill();
  ctx.restore();
}

function pin(ctx, p, sealed, pulse, washing = false) {
  if (!sealed) {
    ctx.strokeStyle = '#ff5633';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + pulse * 6, 0, TAU);
    ctx.stroke();
    if (washing) {
      // Leave the actual breach visible while the dye wicks through it.
      p = { x: p.x + (p.x < SIZE / 2 ? -15 : 15), y: p.y + (p.y < SIZE / 2 ? -15 : 15) };
    }
  }
  dot(ctx, p.x, p.y, 8.2, '#fff7cf');
  dot(ctx, p.x, p.y, 7.1, sealed ? '#24654c' : '#bf3821');
  ctx.lineWidth = 1.8;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  if (sealed) {
    ctx.moveTo(p.x - 3.2, p.y);
    ctx.lineTo(p.x - .8, p.y + 2.7);
    ctx.lineTo(p.x + 3.7, p.y - 2.6);
  } else {
    dot(ctx, p.x, p.y + 3.2, 1, '#fff');
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 3.6);
    ctx.lineTo(p.x, p.y + .55);
  }
  ctx.stroke();
}

function peel(ctx, wax, progress, still) {
  if (still) {
    wax.style.clipPath = '';
    wax.style.opacity = String(1 - progress);
    return;
  }
  wax.style.opacity = '';
  const edge = (SIZE + 152) * progress - 56;
  const right = edge + 90;
  wax.style.clipPath = 'polygon(0 0,100% 0,100% ' + (SIZE - edge) / SIZE * 100 + '%,0 ' +
    (SIZE - right) / SIZE * 100 + '%)';
  ctx.save();
  ctx.translate(0, SIZE - right);
  ctx.transform(1, .25, 0, 1, 0, 0);
  const roll = ctx.createLinearGradient(0, -22, 0, 34);
  for (const [stop, color] of [[0, '#ed950000'], [.34, '#ffbd52b0'], [.42, '#fffcea'],
    [.51, '#ffdc79ce'], [.62, '#ffb2296b'], [.76, '#492a274a'], [1, '#fff3cf00']]) {
    roll.addColorStop(stop, color);
  }
  ctx.fillStyle = roll;
  ctx.fillRect(0, -22, SIZE, 56);
  for (let i = 0; i < 72; i++) {
    const t = ((i * .41 + progress * 2) % 1);
    ctx.globalAlpha = 1 - t;
    dot(ctx, i * 5 + 6 * Math.sin(t * 5 + i), t * 45, (i % 4 + 1) * (1 - t), '#ffdd87');
  }
  ctx.restore();
}

export class Studio {
  constructor(root) {
    this.waxCanvas = root.querySelector('#btf-wax');
    this.wax = new Wax(this.waxCanvas);
    this.dye = root.querySelector('#btf-dye').getContext('2d');
    this.pixels = this.dye.createImageData(SIZE, SIZE);
    this.print = root.querySelector('#btf-print').getContext('2d');
    this.fx = root.querySelector('#btf-cloth').getContext('2d');
    this.tip = root.querySelector('#btf-tip');
    for (const ctx of [this.print, this.fx]) ctx.scale(ctx.canvas.width / SIZE, ctx.canvas.height / SIZE);
  }

  reset(cloth, index) {
    this.cloth = cloth;
    this.index = index;
    this.waxCanvas.style.clipPath = '';
    this.waxCanvas.style.opacity = '';
    this.wax.reset([]);
    this.cooling = [];
    this.dye.clearRect(0, 0, SIZE, SIZE);
    this.lastPhase = null;
    this.lastDye = -1;
  }

  trail(a, b) {
    this.wax.paint(a, b);
    this.cooling.push({ a, b, at: this.cloth.elapsed });
  }

  sheen(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.7;
    ctx.strokeStyle = '#fff4a0';
    for (const { a, b, at } of this.cooling) {
      ctx.globalAlpha = .44 * (1 - (this.cloth.elapsed - at) / 680) ** 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(now, point, pouring, still) {
    const cloth = this.cloth;
    const { phase, stage, drawable, preview } = cloth;
    const after = cloth.elapsed - (stage + 1) * PERIOD;
    const washing = phase === 'washing', done = phase === 'finished';
    if (this.lastPhase !== phase || this.lastStage !== stage) {
      this.print.clearRect(0, 0, SIZE, SIZE);
      printMotif(this.print, cloth.motif, this.index, stage + !drawable, phase === 'peeling' || done);
      if (drawable) guides(this.print, cloth);
      this.lastPhase = phase;
      this.lastStage = stage;
    }
    if (cloth.wave && ((washing && !still) || this.lastDye !== cloth.wave)) {
      stain(this.pixels, cloth, washing && !still ? after / WASH : 1);
      this.dye.putImageData(this.pixels, 0, 0);
      this.lastDye = washing && !still ? null : cloth.wave;
    }
    const ctx = this.fx;
    ctx.clearRect(0, 0, SIZE, SIZE);
    this.tip.hidden = !point || !drawable;
    this.waxCanvas.hidden = done;
    if (done) return;
    if (phase === 'peeling') {
      peel(ctx, this.waxCanvas, clamp((after - WASH) / PEEL), still);
      return;
    }
    const pulse = still ? 0 : .5 + .5 * Math.sin(now / 180);
    if (this.cooling.length) {
      this.cooling = this.cooling.filter(drop => cloth.elapsed - drop.at < 680);
      if (!still) this.sheen(ctx);
    }
    cloth.active.forEach((loop, i) => {
      const rating = preview[i];
      if (rating?.sealed && !washing) {
        pin(ctx, loop, true, 0);
      } else if (rating?.crack && !pouring && (washing || rating.coverage > .68)) {
        const reached = !washing || still || rating.crack.time < after / WASH * (cloth.wave.last + 45);
        if (reached) pin(ctx, rating.crack, false, pulse, washing);
      }
      if (!washing && !still && !rating?.sealed) {
        const { points } = loop;
        const p = points[Math.floor((now / 17 + i * 120) % points.length)];
        if (!cloth.wax[Math.floor(p.y) * SIZE + Math.floor(p.x)]) glint(ctx, p, 6 + pulse * 3);
      }
    });
    if (point && drawable) {
      const { x, y } = point;
      this.tip.style.left = x / SIZE * 100 + '%';
      this.tip.style.top = y / SIZE * 100 + '%';
      if (pouring) {
        glow(ctx, point, 13 + pulse * 2, '#ffb428b8');
        dot(ctx, x, y, 4, '#e48500');
        dot(ctx, x - 1.2, y - 1.4, 1.8, '#fff6bc');
      } else {
        ctx.strokeStyle = '#703107';
        ctx.lineWidth = .9;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, TAU);
        ctx.stroke();
        dot(ctx, x, y, 2.8, '#ffb812');
      }
    }
  }
}
