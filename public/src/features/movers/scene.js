import { DEVIN, GOLD, HZ, SILL, clamp, grip, remaining } from './carry.js';
import { jobs } from './plans.js';

// Match the orthographic camera at (0, -6, 10) used to light the models.
const S = 10 / Math.sqrt(136);
const lift = 0.65 * 6 / Math.sqrt(136);
const circle = Math.PI * 2;
const mint = '#81ffdc', honey = '#ffcc48', coral = '#ff5234', navy = '#072237';
const tone = end => end === GOLD ? honey : mint;
const cache = new Map();

export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;

// Refit only the lintel, jambs and mat. Never resize the floor or fixtures:
// a centimetre on the player's tape must still be a centimetre in the scan.
function resizeDoor(image, plan) {
  const plate = document.createElement('canvas');
  plate.width = image.width;
  plate.height = image.height;
  const ctx = plate.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const scale = image.width / (plan.width + 1);
  const center = (plan.door + 0.5) * scale;
  const h = Math.round(2.16 * scale);
  const edges = gap => [-1.14, -gap / 2, gap / 2, 1.14].map(dx => Math.round(center + dx * scale));
  const src = edges(jobs[0].gap), dst = edges(plan.gap);
  ctx.clearRect(dst[0], 0, dst[3] - dst[0], h);
  for (let i = 0; i < 3; i++) {
    ctx.drawImage(image, src[i], 0, src[i+1] - src[i], h, dst[i], 0, dst[i+1] - dst[i], h);
  }
  return plate;
}

export async function loadArt(plan) {
  const assets = {};
  await Promise.all([plan.art, 'truck', 'crew', 'turns', 'tunnel', 'orbit'].map(async name => {
    if (!cache.has(name)) {
      const image = new Image();
      image.src = artUrl(name);
      cache.set(name, image.decode().then(() => image).catch(error => {
        cache.delete(name);
        throw error;
      }));
    }
    assets[name] = await cache.get(name);
  }));
  if (plan.measured) assets[plan.art] = resizeDoor(assets[plan.art], plan);
  return assets;
}

function ease(n) {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
}

export function framing(plan, width, height, approach) {
  const wide = height <= 540 && width > height;
  const stacked = !wide && (width <= 820 || width / height <= 1.2);
  const top = wide ? 6 : 63;
  const bottom = height - (wide ? 51 : stacked ? (height <= 700 ? 212 : 232) : 86);
  const available = bottom - top;
  const room = plan.depth * S + 0.48;
  const view = width - (wide ? 251 : stacked ? 8 : 380);
  const scale = Math.min(view / (plan.width + 0.75), available / (room + 2.46));
  const extra = Math.max(0, (available - (room + 7.15) * scale) / 2);
  const start = bottom - extra - room * scale;
  const zoom = scale * (1 + 0.09 * approach);
  const door = width / 2 + (plan.door - plan.width / 2) * scale;
  const target = Math.min(top + 7.1 * zoom, top + available * 0.76);
  return {
    x: width / 2 - plan.width / 2 * zoom + (width / 2 - door) * approach * 0.77,
    y: start + (Math.max(target, start) - start) * approach, zoom,
  };
}

function halo(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function box(ctx, x, y, width, height, r, color) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, r);
  ctx.fillStyle = color;
  ctx.fill();
}

// One soft occlusion mask for all 64 angles, projected down the same sun
// vector as the window mullions in the apartment plates.
function makeShadow() {
  const mask = document.createElement('canvas');
  mask.width = 450;
  mask.height = 170;
  const ctx = mask.getContext('2d');
  ctx.translate(225, 85);
  ctx.filter = 'blur(7px)';
  box(ctx, -171, -40, 342, 80, 17, '#31172ace');
  ctx.filter = 'blur(3px)';
  for (const pin of [GOLD, DEVIN]) box(ctx, pin * 146 - 31, -39, 62, 78, 9, '#120c19e3');
  return mask;
}

function tag(ctx, text, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.font = '800 11px Azeret, monospace';
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 13;
  box(ctx, -width / 2, -10, width, 19, 4, navy);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 3.5);
  ctx.restore();
}

function drawCourse(ctx, course, zoom) {
  const { points, clear } = course;
  const tip = points.at(-1);
  ctx.save();
  ctx.scale(1, S);
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.setLineDash([0.11, 0.085]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#142a33ab';
  ctx.lineWidth = 4 / zoom;
  ctx.stroke();
  ctx.strokeStyle = clear ? '#fff9d7' : coral;
  ctx.lineWidth = 2.1 / zoom;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(tip.x, tip.y);
  ctx.beginPath();
  ctx.arc(0, 0, 0.34, 0, circle);
  ctx.fillStyle = clear ? '#92ffdb60' : '#ff53264a';
  ctx.fill();
  ctx.stroke();
  if (!clear) {
    ctx.beginPath();
    ctx.moveTo(-0.12, -0.12); ctx.lineTo(0.12, 0.12);
    ctx.moveTo(-0.12, 0.12); ctx.lineTo(0.12, -0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTeam(ctx, move, art, shadow, clock, zoom, labels) {
  const { x, y, angle, pin } = move;
  const braked = grip(move, pin);
  ctx.save();
  ctx.scale(1, S);
  for (const [dx, dy, opacity] of [[0.76, 0.51, 0.41], [0.41, 0.28, 0.35], [0, 0, 0.87]]) {
    ctx.save();
    ctx.translate(x + dx, y + dy);
    ctx.rotate(angle);
    ctx.globalAlpha = opacity;
    ctx.drawImage(shadow, -2.25, -0.85, 4.5, 1.7);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(braked.x, braked.y, 0.59 + 0.025 * Math.sin(clock * 6), 0, circle);
  ctx.strokeStyle = '#15252f';
  ctx.lineWidth = 5 / zoom;
  ctx.stroke();
  ctx.lineWidth = 2.65 / zoom;
  ctx.strokeStyle = tone(pin);
  ctx.stroke();
  ctx.restore();

  // Small affine corrections around the nearest model pose keep the forks
  // moving continuously, with high-resolution resting poses for long drives.
  const sheet = move.pivot ? art.turns : art.crew;
  const cols = move.pivot ? 8 : 2;
  const n = cols ** 2;
  const frame = Math.round(angle / circle * n);
  const index = (frame % n + n) % n;
  const size = sheet.width / cols;
  const offset = angle - frame * circle / n;
  const c = Math.cos(offset), s = Math.sin(offset);
  const bounce = move.moving ? Math.sin(clock * 28) * 0.012 : 0;
  ctx.save();
  ctx.translate(x, y * S - lift - bounce);
  ctx.transform(c, S * s, -s / S, c, 0, 0);
  ctx.drawImage(sheet, index % cols * size, Math.floor(index / cols) * size, size, size, -2, -2, 4, 4);
  ctx.restore();
  for (const end of [GOLD, DEVIN]) {
    const p = grip(move, end);
    const blink = Math.sin(clock * 5 - end * 2) > 0.45;
    if (blink && end === DEVIN) halo(ctx, p.x, p.y * S - 0.68, 0.25, '#ff922e86');
    if (labels && !move.pivot) {
      tag(ctx, end === GOLD ? 'YOU' : 'DEVIN', p.x, p.y * S - 1.19, clamp(zoom / 60, 0.89, 1.23) / zoom, tone(end));
    }
  }
}

function sparks(ctx, hit, age) {
  ctx.save();
  ctx.translate(hit.x, hit.y * S - 0.17);
  ctx.globalAlpha = 1 - age;
  halo(ctx, 0, 0, 0.8, '#ff5627ee');
  ctx.lineWidth = 0.044;
  for (let i = 0; i < 13; i++) {
    ctx.rotate(2.4);
    const d = 0.15 + age * (0.3 + i / 20);
    ctx.strokeStyle = i % 2 ? '#fff6cc' : '#ff8d22';
    ctx.beginPath();
    ctx.moveTo(0, d);
    ctx.lineTo(0, d + 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function jets(ctx, clock, zoom) {
  for (const side of [-1, 1]) {
    const x = side * 2.48;
    const r = 0.81 + 0.07 * Math.sin(clock * 45);
    ctx.save();
    ctx.translate(x, -0.42);
    ctx.scale(1, 2.8);
    halo(ctx, 0, 0.39, r * zoom, '#00efffed');
    halo(ctx, 0, 0.28, r * zoom / 2, '#fffad8fe');
    ctx.restore();
  }
}

function warp(ctx, art, width, height, progress) {
  const extent = Math.max(width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const u = ((progress + i / 4) % 1);
    const size = extent * u ** 2 * 2.6;
    ctx.globalAlpha = Math.sin(Math.PI * u);
    ctx.rotate(progress * 0.82 + i);
    ctx.drawImage(art.tunnel, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(width / 2, height * (0.5 + 0.77 * (1 - ease(progress * 2))));
  const k = Math.min(width, height) * (0.084 - ease(progress) * 0.071);
  ctx.scale(k, k);
  ctx.rotate(-0.22 + progress * 0.5);
  jets(ctx, progress, 2);
  ctx.drawImage(art.truck, -4, -4, 8, 8);
  ctx.restore();
}

export class Scan {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.shadow = makeShadow();
    this.sky = document.createElement('canvas');
  }

  resize() {
    const { canvas, sky } = this;
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    this.dpr = Math.min(devicePixelRatio, 2.5, Math.sqrt(1500000 / (this.width * this.height)));
    canvas.width = sky.width = Math.round(this.width * this.dpr);
    canvas.height = sky.height = Math.round(this.height * this.dpr);
    this.skyReady = false;
  }

  // Pre-scale the night sky so each frame is a single opaque surface
  // instead of compositing the full window through transparent layers.
  makeSky(image) {
    const { width, height } = this.sky;
    const ctx = this.sky.getContext('2d', { alpha: false });
    const scale = Math.max(width / image.width, height / image.height);
    const w = image.width * scale, h = image.height * scale;
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    ctx.fillStyle = '#02142070';
    ctx.fillRect(0, 0, width, height);
    this.skyReady = true;
  }

  draw(move, art, clock, flight, release, course, reduce) {
    const { ctx, width, height, dpr } = this;
    const { plan, impact } = move;
    const { door, gap, depth } = plan;
    if (!width || !height) return;
    if (!this.skyReady) this.makeSky(art.orbit);
    ctx.resetTransform();
    ctx.drawImage(this.sky, 0, 0);
    ctx.scale(dpr, dpr);
    if (flight < 1) {
      warp(ctx, art, width, height, flight);
      return;
    }
    if (reduce) clock = 0;
    const focus = ease((2.75 - move.y) / 4.75) * ease(2.35 - Math.abs(move.x - door));
    const camera = framing(plan, width, height, focus);
    const zoom = camera.zoom;
    const depart = move.phase === 'loaded' && !reduce ? ease((release - 0.42) / 1.32) : 0;
    const hitAge = impact ? (move.ticks - impact.tick) / HZ : 1;
    const shake = reduce ? 0 : Math.max(0, 1 - hitAge * 4) * 3;
    ctx.save();
    ctx.translate(camera.x + Math.sin(clock * 90) * shake, camera.y + Math.cos(clock * 64) * shake);
    ctx.scale(zoom, zoom);
    ctx.save();
    ctx.translate(door, -SILL * S - depart * 8);
    if (depart > 0) jets(ctx, clock, 1.3);
    ctx.drawImage(art.truck, -4, -8, 8, 8);
    ctx.restore();
    ctx.drawImage(art[plan.art], -0.5, -1.5, plan.width + 1, depth * S + 2);

    if (flight < 2) {
      ctx.save();
      const line = (flight - 1) * (depth * S + 2) - 1.5;
      const beam = ctx.createLinearGradient(0, line - 1.8, 0, line);
      beam.addColorStop(0, '#36eec700');
      beam.addColorStop(1, '#36eec768');
      ctx.fillStyle = beam;
      ctx.fillRect(-0.23, line - 1.8, plan.width + 0.46, 1.8);
      ctx.fillStyle = '#bafff3';
      ctx.fillRect(-0.23, line, plan.width + 0.46, 1.5 / zoom);
      ctx.restore();
    }
    if (move.phase !== 'loaded') {
      for (const side of [-1, 1]) {
        halo(ctx, door + (gap / 2 + 0.1) * side, -1.12, 0.4, '#52ffccb0');
      }
      if (move.y > 1.75 || Math.abs(move.x - door) > 1.15) {
        const size = clamp(zoom / 60, 0.92, 1.24) / zoom;
        tag(ctx, 'SHIP', door, -1.78, size, mint);
        ctx.save();
        ctx.translate(door, -1.31 + Math.sin(clock * 4) * 0.06);
        ctx.lineWidth = 2.5 * size;
        ctx.strokeStyle = mint;
        ctx.beginPath();
        ctx.moveTo(-0.22, 0.04); ctx.lineTo(0, -0.12); ctx.lineTo(0.22, 0.04);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (course) drawCourse(ctx, course, zoom);
    ctx.translate(0, -depart * 8);
    drawTeam(ctx, move, art, this.shadow, clock, zoom, move.phase === 'ready');
    if (hitAge < 0.4) sparks(ctx, impact, reduce ? 0.3 : hitAge / 0.4);
    ctx.restore();
    const dawn = 1 - remaining(move) / plan.seconds;
    if (dawn > 0.2) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.7 * ease((dawn - 0.2) / 0.8);
      halo(ctx, width, height * 0.86, width * 0.92, '#ff8336ad');
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
