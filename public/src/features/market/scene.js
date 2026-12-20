import { laws } from './exchange.js';
import { globeLayer, inclinations, readMap, ringAspect } from './globe.js';
import { World } from './orbits.js';

const TAU = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, n));
const fract = n => n - Math.floor(n);
const beams = ['#ffaf59', '#8bf2ff', '#77e8ff'];

function glow(ctx, x, y, radius, tint, strength = 1) {
  const brush = ctx.createRadialGradient(x, y, 0, x, y, radius);
  brush.addColorStop(0, '#fffce6');
  brush.addColorStop(.08, tint);
  brush.addColorStop(.33, tint + '54');
  brush.addColorStop(1, tint + '00');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= strength;
  ctx.fillStyle = brush;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

function flare(ctx, x, y, size, color) {
  glow(ctx, x, y, size, color, .48);
  glow(ctx, x, y, size * .23, color);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2.8, .024);
  glow(ctx, 0, 0, size, color, .85);
  ctx.restore();
}

// A low-gravity atmosphere comes apart at three latitudes. Draw the exposed
// cross sections between the projected cloud belts, not over the outer limb.
function bands(ctx, disc, r, amount, time) {
  if (amount < .002) {
    ctx.drawImage(disc, -r, -r, 2 * r, 2 * r);
    return;
  }
  const cuts = [-1, -.46, .045, .47, 1];
  const gaps = [0, 1, 0, 2].map(i => r * .165 * clamp(amount * 3 - i));
  const offsets = [-(gaps[1] + gaps[2] + gaps[3]) / 2];
  for (let i = 1; i < 4; i++) offsets.push(offsets[i - 1] + gaps[i]);
  for (let i = 0; i < 4; i++) {
    const y = r * cuts[i] + offsets[i];
    const dh = r * (cuts[i + 1] - cuts[i]);
    const dx = Math.sin(i * 4 + time * .9) * .032 * r * amount;
    const sy = (1 + cuts[i]) * disc.height * .5;
    ctx.drawImage(disc, 0, sy, disc.width, dh / (2 * r) * disc.height,
      dx - r, y, 2 * r, dh + .35);
    if (!i || gaps[i] < .5) continue;
    const w = r * Math.sqrt(1 - cuts[i] ** 2);
    const heat = ctx.createLinearGradient(-w, y, w, y);
    heat.addColorStop(0, '#ab5e35');
    heat.addColorStop(.26, '#fffbc1');
    heat.addColorStop(.48, '#ffba52');
    heat.addColorStop(.88, '#963826');
    heat.addColorStop(1, '#271015');
    ctx.fillStyle = heat;
    ctx.beginPath();
    ctx.ellipse(dx, y, w, gaps[i] * .32, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(dx - w * .11, y);
    ctx.scale(1, .12);
    glow(ctx, 0, 0, w, '#ff862d', .74);
    ctx.restore();
    for (let j = 0; j < 44; j++) {
      const t = fract(j * .3747 + .44 * time);
      const x = Math.sin(j * 453 + i) * w;
      ctx.fillStyle = j % 4 ? '#ffce9866' : '#fff4d7bb';
      ctx.fillRect(x, y - t * gaps[i], r * .008, r * .006);
    }
  }
}

function rings(ctx, image, r, world, front) {
  const width = r * 2.11 * (1 + world.repulsion * .22);
  const height = width * ringAspect;
  const half = image.height / 2;
  ctx.save();
  const frozen = world.loss;
  if (frozen > .004) {
    // As local time runs out, the orbiting ice gets caught in discrete ticks.
    ctx.scale(1, ringAspect);
    ctx.beginPath();
    const step = TAU / 24;
    for (let i = 0; i < 24; i++) {
      const a = i * step - world.turn * 20;
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, width * 1.1, a, a + step * (1 - frozen * (i % 3 ? .07 : .54)));
      ctx.closePath();
    }
    ctx.clip();
    ctx.scale(1, 1 / ringAspect);
  }
  ctx.drawImage(image, 0, front ? half : 0, image.width, half,
    -width, front ? 0 : -height, width * 2, height);
  ctx.restore();
}

function jets(ctx, r, world, front) {
  const power = clamp((world.jet - 1) / 2);
  if (!power) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const start = front ? 0 : Math.PI;
  for (let i = 0; i < 58; i++) {
    const radius = r * (.98 + power * .35 * fract(i * .724));
    const y = r * .53 * Math.sin(i * 47);
    const a = start + Math.PI * fract(-world.turn * (6 + i % 4) + i * .587);
    ctx.strokeStyle = i % 5 ? '#51ccff' : '#e7fbff';
    ctx.globalAlpha = power * (.18 + .24 * Math.sin(i * 55) ** 2);
    ctx.lineWidth = r * (.003 + (i % 4) * .001);
    ctx.beginPath();
    ctx.ellipse(0, y, radius, radius * .12, 0, a, Math.min(start + Math.PI, a + .75 * power));
    ctx.stroke();
  }
  ctx.restore();
}

function moons(ctx, image, r, world, front) {
  for (const m of world.moons) {
    if ((m.z >= 0) !== front) continue;
    const x = m.x * r;
    const y = (m.z * .33 + Math.cos(m.x) * .08) * r;
    const size = r * m.size * Math.max(.5, 1 + .13 * m.z);
    if (Math.abs(x) > r * 4 || Math.abs(y) > r * 3) continue;
    if (front && x * x + y * y < r * r * .7 && !world.loss) {
      const shade = ctx.createRadialGradient(x + size * .82, y + size, 0, x + size * .82, y + size, size * .94);
      shade.addColorStop(0, '#0b09109c');
      shade.addColorStop(.63, '#0b09106b');
      shade.addColorStop(1, '#0b091000');
      ctx.fillStyle = shade;
      ctx.fillRect(x - size, y - size, size * 3, size * 3);
    }
    ctx.drawImage(image, x - size, y - size, size * 2, size * 2);
  }
}

function skimmer(ctx, image, r, time, level, flash, burst, index, reduced) {
  const color = burst ? '#ff472e' : beams[index];
  const energy = clamp(level * 1.45 + flash);
  const sx = r * (1.01 - energy * .044);
  const sy = r * (-.88 + Math.sin(time * 1.2) * .027);
  const width = r * .77;
  const height = width * image.height / image.width;
  const angle = .70 + .025 * Math.sin(time * .9);
  const length = r * .53;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);
  ctx.translate(0, height * .43);
  const mouth = r * (.019 + .153 * energy);
  const beam = ctx.createLinearGradient(-mouth, 0, mouth, 0);
  beam.addColorStop(0, color + '00');
  beam.addColorStop(.45, color + '8a');
  beam.addColorStop(.5, '#fffede');
  beam.addColorStop(.55, color + '8a');
  beam.addColorStop(1, color + '00');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-mouth * .21, 0);
  ctx.lineTo(-mouth, length);
  ctx.lineTo(mouth, length);
  ctx.lineTo(mouth * .21, 0);
  ctx.closePath();
  ctx.fill();
  glow(ctx, 0, length, r * (.14 + energy * .33), color, .7);
  for (let j = 0; j < 4; j++) {
    const t = fract(time * 1.45 + j * .25);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(.7, r * .005);
    ctx.globalAlpha = (.45 + energy * .54) * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, length, r * (.03 + .13 * t), r * (.013 + .068 * t), 0, 0, TAU);
    ctx.stroke();
  }
  for (let j = 0; j < (reduced ? 0 : 12 + energy * 115); j++) {
    const t = fract(j * .716 + time * (1.12 + (j % 5) * .32));
    const x = Math.sin(j * 84 + time * 6) * (1 - t) ** 2 * mouth * 2;
    ctx.globalAlpha = Math.sin(t * Math.PI);
    ctx.fillStyle = j % 4 ? color : '#fffad8';
    ctx.fillRect(x, length * (1 - t), r * .008, r * (.012 + energy * .03));
  }
  ctx.restore();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  glow(ctx, 0, height * .43, r * (.11 + energy * .22), color);
  ctx.restore();
}

export function loadArt() {
  const names = [...laws.map(law => law.planet.toLowerCase()), 'rings', 'moon', 'skimmer'];
  return Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return image;
  }));
}

export class Scene {
  constructor(canvas, images) {
    this.canvas = canvas;
    // CPU-backed maps change continuously. Keep composition on the same side
    // of the GPU boundary instead of uploading the full disc on each turn.
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.images = images;
    this.layers = [];
    this.reset();
  }

  reset() {
    this.worlds = laws.map((_, i) => new World(i));
    this.elapsed = 0;
    this.flash = this.travel = this.wave = 0;
    this.index = 0;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.w = w;
    this.h = h;
    const scale = Math.min(devicePixelRatio, 2, 1550 / Math.max(w, h));
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const size = Math.min(864, Math.ceil(Math.min(w, h) * scale * .68 / 64) * 64);
    if (this.size !== size) this.layers = [];
    this.size = size;
  }

  launch(index, reduced = false) {
    this.worlds[index].launch(reduced);
    this.wave = reduced ? 0 : 1;
  }

  draw(game, level, dt, reduced) {
    const { ctx, images, w, h, worlds } = this;
    if (!w || !h) return;
    const i = game.index;
    if (i !== this.index) {
      this.index = i;
      this.travel = reduced ? 0 : 1;
      this.flash = 0;
    }
    this.elapsed += dt;
    this.flash = Math.max(0, this.flash - dt * 2.35);
    this.travel = Math.max(0, this.travel - dt * 3.3);
    this.wave = Math.max(0, this.wave - dt * .82);
    const world = worlds[i];
    const time = reduced ? 0 : this.elapsed;
    const r = Math.min(w * (i === 1 ? .216 : .317), h * (i === 1 ? .262 : .322), (h - 84) * .42);
    for (let remaining = dt; remaining > 0; remaining -= 1 / 120) {
      worlds.forEach((body, j) => body.step(Math.min(1 / 120, remaining), game.supply[j], game.amendment, reduced));
    }
    const layer = this.layers[i] ??= globeLayer(this.size, i, readMap(images[i]));
    const disc = layer(world.turn, reduced ? 0 : Math.sin(world.time * .4) * .004 * world.jet);
    const separation = Math.max(world.repulsion, i === 0 ? world.loss : 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * (i === 1 ? .5 : .475), Math.max(h * .475, 42 + r * 1.21));
    const zoom = 1 - this.travel ** 2 * .14 + (reduced ? 0 : .038 * level + .017 * this.flash);
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = 1 - this.travel ** 2 * .58;
    ctx.save();
    ctx.rotate(inclinations[i]);
    if (i === 1) rings(ctx, images[3], r, world, false);
    moons(ctx, images[4], r, world, false);
    jets(ctx, r, world, false);
    ctx.save();
    ctx.scale(1, i === 1 ? .91 : i === 0 ? .946 : .98);
    const air = ctx.createRadialGradient(0, 0, r * .985, 0, 0, r * 1.15);
    const tint = i === 2 ? '#399cff' : i === 1 ? '#ffcb86' : '#ffb279';
    air.addColorStop(0, tint + '7b');
    air.addColorStop(.14, tint + '27');
    air.addColorStop(1, tint + '00');
    ctx.fillStyle = air;
    ctx.save();
    ctx.globalAlpha *= 1 - separation;
    ctx.fillRect(-r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
    ctx.restore();
    bands(ctx, disc, r, separation, time);
    ctx.restore();
    jets(ctx, r, world, true);
    if (i === 1) rings(ctx, images[3], r, world, true);
    moons(ctx, images[4], r, world, true);
    ctx.restore();
    flare(ctx, -r * .839, -r * (.53 + separation * .16), r * .51, tint);
    if (game.phase === 'trade' && game.supply[i] > 0) {
      skimmer(ctx, images[5], r, time, level, this.flash, this.burst, i, reduced);
    }
    if (this.wave > 0 && !reduced) {
      ctx.globalAlpha = this.wave * .75;
      ctx.lineWidth = r * .018 * this.wave;
      ctx.strokeStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(0, 0, r * (2.7 - this.wave * 2), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}
