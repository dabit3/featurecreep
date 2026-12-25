import { clamp, groceries } from './floor.js';
import { Trolley } from './cart.js';
import { drawFloor, drawGrocery, drawLane, drawStack, gleam, oval, pill, stamp } from './market.js';

const tau = 2 * Math.PI;

export async function loadArt() {
  const assets = [
    'tile', 'cart', 'rim', 'caster', 'stack', 'rolling', 'drinks', 'flakes', 'bakes', 'sacks',
    'produce', 'dairy', 'checkout', 'till', 'belt', ...groceries.map(g => g.id),
  ];
  const art = {};
  await Promise.all(assets.map(async id => {
    const image = new Image();
    image.alt = '';
    image.src = new URL('./art/' + id + '.webp', import.meta.url);
    await image.decode();
    art[id] = image;
  }));
  return art;
}

// Bake lighting and headings once, so even an eight-pyramid pileup needs
// only one sprite blit per tin and no canvas matrix changes per frame.
function tinAtlas(image) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 12 * 56;
  const ctx = sheet.getContext('2d');
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 12; j++) {
      ctx.setTransform(1, 0, 0, 1, i * 56 + 28, j * 56 + 28);
      oval(ctx, -2, 7, 21, 12, '#4623154f');
      ctx.rotate(j * tau / 12);
      ctx.drawImage(image, i % 4 * 96, Math.floor(i / 4) * 96, 96, 96, -21, -21, 42, 42);
    }
  }
  return sheet;
}

function drawCans(ctx, sheet, cans, reduced) {
  for (const can of cans) {
    const z = reduced ? 0 : can.z;
    if (z > 4) oval(ctx, can.x, can.y + 4, 9, 5, '#45211047');
    const column = Math.floor((reduced ? can.phase : can.spin) * 12) % 12;
    const row = Math.round((reduced ? can.phase : Math.atan2(-can.vx, can.vy)) * 12 / tau + 12) % 12;
    const size = 28 + z * .071;
    ctx.drawImage(sheet, column * 56, row * 56, 56, 56,
      can.x - size / 2, can.y - size / 2 - z, size, size);
  }
}

function drawCue(ctx, floor) {
  const narrow = floor.narrow;
  ctx.save();
  ctx.translate(narrow ? 596 : 640, narrow ? 1119 : 538);
  ctx.rotate(-.074);
  const ink = '#095b53';
  stamp(ctx, 'Grab all 5', 0, -17, 39, ink, '@px WcPencil, cursive');
  stamp(ctx, 'then check out!', 0, 18, 32, ink, '@px WcPencil, cursive');
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (narrow) {
    ctx.moveTo(-102, 2);
    ctx.quadraticCurveTo(-124, 9, -139, -9);
    ctx.lineTo(-121, -12);
    ctx.moveTo(-139, -9);
    ctx.lineTo(-139, 9);
  } else {
    ctx.moveTo(28, 50);
    ctx.quadraticCurveTo(67, 78, 20, 114);
    ctx.lineTo(22, 88);
    ctx.moveTo(20, 114);
    ctx.lineTo(46, 115);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAim(ctx, { cart, destination }) {
  if (!destination) return;
  const { x, y } = destination;
  ctx.save();
  ctx.strokeStyle = '#0e5e58a8';
  ctx.setLineDash([3, 14]);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cart.x, cart.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.setLineDash([]);
  oval(ctx, x, y, 20, 16, '#fffac685');
  ctx.strokeStyle = '#176955';
  ctx.stroke();
  oval(ctx, x, y, 6, 5, '#176955');
  ctx.restore();
}

function burst(ctx, fx, time) {
  const age = (time - fx.at) / fx.duration;
  const { x, y } = fx;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - age) * 3);
  for (let i = 0; i < 11; i++) {
    const angle = tau * i / 11;
    const r = 24 + Math.sqrt(age) * (64 + (i % 4) * 13);
    gleam(ctx, x + Math.sin(angle) * r, y + Math.cos(angle) * r * .8 - 18,
      16 * (1 - age), i % 2 ? '#fffcb4' : '#ffab00');
  }
  if (fx.label) {
    ctx.translate(x, y - 72 - age * 70);
    ctx.rotate(-.09);
    const w = fx.label.length * 17 + 26;
    pill(ctx, -w / 2, -23, w, 51, 13, '#743115');
    pill(ctx, -w / 2, -26, w, 48, 13, '#ffda4a');
    stamp(ctx, fx.label, 0, 0, 30, '#912611', '@px WcGrocer, Georgia, serif');
  }
  ctx.restore();
}

export class MarketView {
  constructor(canvas, art) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.trolley = new Trolley(art);
    this.tins = tinAtlas(art.rolling);
    this.scenery = document.createElement('canvas');
    this.reset();
  }

  reset() {
    this.effects = [];
    this.tracks = [];
    this.refresh = true;
  }

  resize(floor) {
    const { canvas } = this.ctx;
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = clamp(devicePixelRatio, width < 780 ? 2 : 1, 2.5);
    this.labelSize = clamp(10.5 * floor.height / height, 22, 39);
    canvas.width = this.scenery.width = Math.min(floor.width * 2, Math.round(width * ratio));
    canvas.height = this.scenery.height = Math.min(floor.height * 2, Math.round(height * ratio));
    this.sx = canvas.width / floor.width;
    this.sy = canvas.height / floor.height;
    this.reset();
  }

  effect(event, run) {
    const spill = event.type === 'spill';
    if (spill) this.refresh = true;
    if (spill || event.type === 'drop') {
      const pos = spill ? event.display : event.item;
      this.effects.push({ x: pos.x, y: pos.y, at: run.time, duration: spill ? 1.05 : .5,
        label: spill ? '200 CANS!' : '' });
    }
  }

  skid(ctx, { cart, time }) {
    const last = this.tracks.at(-1);
    if (!last || Math.hypot(cart.x - last.x, cart.y - last.y) > 10) {
      const toe = Math.sin(4 * cart.wheel) * 4;
      this.tracks.push({ x: cart.x, y: cart.y, at: time,
        tx: cart.x + Math.sin(cart.angle) * 42 - Math.cos(cart.angle) * (40 + toe),
        ty: cart.y - Math.cos(cart.angle) * 34 - Math.sin(cart.angle) * (32 + toe) });
    }
    while (this.tracks.length && time - this.tracks[0].at > .74) this.tracks.shift();
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#50391f';
    ctx.lineCap = 'round';
    for (let i = 1; i < this.tracks.length; i++) {
      const from = this.tracks[i - 1], to = this.tracks[i];
      ctx.globalAlpha = .34 * (1 - (time - from.at) / .74);
      ctx.beginPath();
      ctx.moveTo(from.tx, from.ty);
      ctx.lineTo(to.tx, to.ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(run, reduced, clock) {
    const { ctx, scenery, art, sx, sy } = this;
    if (!scenery.width || !scenery.height) return;
    const { floor, phase, time } = run;
    if (this.refresh) {
      const background = scenery.getContext('2d', { alpha: false });
      background.setTransform(sx, 0, 0, sy, 0, 0);
      background.imageSmoothingQuality = 'high';
      drawFloor(background, art, floor);
      for (const stack of floor.displays) drawStack(background, art, stack, 92, 126);
      this.refresh = false;
    }
    const t = reduced ? 0 : phase === 'ready' ? clock : time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scenery, 0, 0);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    drawLane(ctx, run, t);
    if (phase === 'ready') drawCue(ctx, floor);
    else if (!reduced) this.skid(ctx, run);
    drawAim(ctx, run);
    drawCans(ctx, this.tins, run.cans, reduced);
    for (const item of floor.items) drawGrocery(ctx, art, item, t, this.labelSize);
    this.trolley.draw(ctx, run, t, reduced);
    this.effects = this.effects.filter(fx => time - fx.at < fx.duration);
    if (!reduced) for (const fx of this.effects) burst(ctx, fx, time);
  }
}
