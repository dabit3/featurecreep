import { clamp, curve, grade, routes, surface } from './drive.js';
import { car, grandma, shadow, sprig, thread } from './puppets.js';

const sprites = [
  'meadow', 'cable', 'cathedral', 'sheep', 'daisies', 'caps', 'roses', 'fir', 'cypress',
  'apple', 'blossom', 'grip', 'ice', 'arch', 'garden', 'grandma', 'hand-left', 'hand-right',
  'sleeve', 'car', 'cans', 'ball', 'frost',
];

export async function loadArt() {
  const art = {};
  await Promise.all(sprites.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

// Prefilter distant rows vertically. A second copy lets a scanline span
// a tile boundary without a cut, even at the far end of the needles.
function fabric(image) {
  return [64, 128, 256, 512, 1024].map(h => {
    const tile = document.createElement('canvas');
    const c = tile.getContext('2d', { alpha: false });
    tile.width = Math.min(1024, h * 3);
    tile.height = h * 2;
    c.imageSmoothingQuality = 'high';
    for (let y = 0; y < 2; y++) c.drawImage(image, 0, y * h, tile.width, h);
    return tile;
  });
}

const lens = 10;
const close = 9;

class Chase {
  constructor(s, w, h, motion) {
    const tall = w < h * .98;
    const stacked = (w <= 740 || tall) && h > 496;
    const square = w <= 600 && h <= 506;
    const horizon = tall ? .33 : w < 645 ? .305 : .23;
    this.horizon = h * (horizon - grade(s) * .014);
    this.tires = stacked ? Math.min(h * .744, h - Math.min(w * .26, 117) - 85) : h * .751;
    const approach = clamp(1 - (routes[s.stage].length - s.distance) / 7, 0, 1);
    const parked = Math.max(h * .61, h - (w < 741 ? 112 : 86));
    this.tires -= Math.max(0, this.tires - parked) * approach;
    this.rise = this.tires - this.horizon;
    this.width = Math.min(h * .875, w * (tall ? .89 : .68));
    this.origin = w / 2 - s.lane * this.width * (motion ? .095 : 0);
    this.limit = Math.min(w * (square ? .069 : tall ? .155 : .206), this.width * .4);
    this.clearance = square ? 47 : tall ? Math.min(213, h * .278) : 12;
    // Integrate the changing heading from the front axle into the distance.
    let heading = 0;
    const path = this.path = [0];
    for (let z = 1; z <= 64; z++) {
      heading += curve(routes[s.stage], s.distance + z - .5);
      path[z] = path[z - 1] + heading * .0062 * this.width;
    }
  }

  center(z, scale) {
    if (z <= 0) return this.origin;
    const i = Math.min(63, Math.floor(z));
    const bend = this.path[i] + (this.path[i + 1] - this.path[i]) * (z - i);
    return this.origin + Math.tanh(bend * scale / this.limit) * this.limit;
  }

  point(z) {
    const scale = lens / (lens + z);
    return { x: this.center(z, scale), y: this.horizon + this.rise * scale, width: this.width * scale };
  }
}

const scenery = [
  ['daisies', 'apple', 'sheep', 'caps', 'blossom', 'roses', 'sheep', 'daisies'],
  ['fir', 'caps', 'daisies', 'sheep', 'fir', 'roses', 'fir', 'sheep'],
  ['cypress', 'roses', 'blossom', 'sheep', 'roses', 'cypress', 'apple', 'daisies'],
];
const sizes = { daisies: .134, roses: .157, caps: .103, blossom: .32, fir: .28, apple: .32, sheep: .185, cypress: .158 };

function hills(ctx, art, s, cam, w, h, motion) {
  const view = art[routes[s.stage].scene];
  const pan = motion ? (cam.point(25).x - w / 2) * .24 : 0;
  const width = Math.max(w * 1.12, h * 1.27);
  ctx.drawImage(view, (w - width) / 2 - pan, -h * .025, width, h * 1.06);
  const objects = scenery[s.stage];
  for (let index = Math.floor((s.distance + 40) / 3.7); index >= 0; index--) {
    const z = index * 3.7 - s.distance;
    if (z < -5) break;
    const side = index % 2 ? 1 : -1;
    const object = objects[index % objects.length];
    const pos = cam.point(z);
    const size = sizes[object] * pos.width;
    const y = pos.y + Math.max(0, h - pos.y) * .35;
    const x = pos.x + side * (.65 + sizes[object] * .72 + .08 * Math.sin(index * 77)) * pos.width;
    if (x + size < 0 || x - size > w) continue;
    const hop = object === 'sheep' && motion ? Math.max(0, Math.sin(s.time * 5 + index)) * size * .08 : 0;
    ctx.globalAlpha = clamp((40 - z) / 12, 0, 1);
    shadow(ctx, x, y, size * .7, size * .15, .4);
    ctx.save();
    ctx.translate(x, y - hop);
    if (side > 0) ctx.scale(-1, 1);
    sprig(ctx, art[object], 0, 0, size);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

function shoulder(ctx, cam, edge, h) {
  const path = new Path2D();
  for (const side of [1, -1]) {
    for (let j = 0; j <= 36; j++) {
      const y = edge.y + (h - edge.y + 4) * (side > 0 ? j : 36 - j) / 36;
      const scale = (y - cam.horizon) / cam.rise;
      path.lineTo(cam.center(lens / scale - lens, scale) + side * cam.width * .5 * scale, y);
    }
  }
  path.closePath();
  ctx.save();
  ctx.translate(5, cam.width * .031);
  ctx.fillStyle = '#32182848';
  ctx.fill(path);
  ctx.translate(-3, -cam.width * .016);
  ctx.fillStyle = '#58252cc7';
  ctx.fill(path);
  ctx.restore();
}

function highway(ctx, wool, s, cam, edge, h, dpr) {
  shoulder(ctx, cam, edge, h);
  const horizon = cam.horizon * dpr;
  const rise = cam.rise * dpr;
  ctx.save();
  ctx.resetTransform();
  let section = s.stitches.length - 1;
  // Project the same world-space stitches past the tires as the car moves.
  for (let y = Math.floor(edge.y * dpr); y < h * dpr; y++) {
    const scale = (y - horizon) / rise;
    const z = lens / scale - lens;
    const at = s.distance + z;
    while (section > 0 && at < s.stitches[section].at) section--;
    const size = cam.width * scale * dpr;
    const step = lens / (scale * (y + 1 - horizon)) / close;
    const level = step > .018 ? 0 : step > .009 ? 1 : step > .0045 ? 2 : step > .0022 ? 3 : 4;
    const tile = wool[Number(s.stitches[section].ice)][level];
    const from = Math.ceil(at / close) - at / close;
    ctx.drawImage(tile, 0, from * tile.height / 2, tile.width, step * tile.height / 2,
      cam.center(z, scale) * dpr - size / 2, y, size, 1);
  }
  ctx.restore();
}

function glints(ctx, s, cam) {
  if (!s.honks) return;
  const last = Math.min(s.edge, s.distance + 21);
  for (let i = Math.max(0, Math.floor((s.distance - 3) * 2)); i < last * 2; i++) {
    if (!surface(s.stitches, i / 2)) continue;
    const shine = Math.sin(i * 8.7 + s.time * 4);
    if (shine < .56) continue;
    const p = cam.point(i / 2 - s.distance);
    const x = p.x + Math.sin(i * 1.7) * p.width * .38;
    const r = p.width * .016 * (shine - .56) * 2;
    ctx.fillStyle = '#fffff2e0';
    ctx.beginPath();
    ctx.moveTo(x, p.y - r * 1.6);
    ctx.quadraticCurveTo(x, p.y, x + r, p.y);
    ctx.quadraticCurveTo(x, p.y, x, p.y + r * 1.6);
    ctx.quadraticCurveTo(x, p.y, x - r, p.y);
    ctx.quadraticCurveTo(x, p.y, x, p.y - r * 1.6);
    ctx.fill();
  }
}

function cuffs(ctx, art, s, cam, motion) {
  for (const cuff of s.sleeves) {
    const z = cuff.at - s.distance;
    if (z < -5) continue;
    const p = cam.point(z);
    const grow = motion ? clamp((s.time - cuff.born) * 2, 0, 1) : 1;
    const size = p.width * .61 * grow;
    ctx.save();
    ctx.translate(p.x + cuff.side * p.width * .31, p.y);
    ctx.scale(cuff.side, .82);
    ctx.rotate(-.36);
    shadow(ctx, size * .56, size * .12, size * .66, size * .24, .55);
    ctx.drawImage(art.sleeve, 0, -size * .2, size, size * .49);
    for (let j = -2; j <= 3; j++) {
      const y = j * size * .055;
      thread(ctx, -size * .023, y, size * .035, y - size * .019, '#8b2a29', size * .029, -size * .01);
      thread(ctx, -size * .023, y, size * .035, y - size * .019, '#ffdfac', size * .013, -size * .018);
    }
    ctx.restore();
  }
}

function garland(ctx, w, h, length) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(w / 2, h);
    ctx.scale(side, 1);
    const y = n => (.08 * Math.sin(n * Math.PI) - n * .095) * length;
    for (let i = 0; i < 12; i++) {
      const start = i / 12, end = (i + 1) / 12;
      thread(ctx, start * length, y(start), end * length, y(end), '#82644b', 2);
      ctx.fillStyle = ['#ffeece', '#e4576b', '#ecad36', '#448e8b'][i % 4];
      ctx.beginPath();
      ctx.moveTo(start * length, y(start));
      ctx.lineTo(end * length, y(end));
      ctx.lineTo((start + end) * length / 2, y(start) + length * .086);
      ctx.fill();
    }
    ctx.restore();
  }
}

function wedding(ctx, art, edge, width, w) {
  garland(ctx, w, edge.y - width * .57, Math.min(w * .53, width * 2.5));
  for (const side of [-1, 1]) {
    shadow(ctx, edge.x + side * width * .41, edge.y, width * .16, width * .041, .52);
    sprig(ctx, art.roses, edge.x + side * width * .51, edge.y, width * .185);
  }
  sprig(ctx, art.arch, edge.x, edge.y + 3, width);
}

function confetti(ctx, w, h, time) {
  for (let i = 0; i < 94; i++) {
    const x = w * (.5 + Math.sin(i * 7.5 + time * .45) * (.1 + (i * 19 % 41) / 100));
    const y = h * ((i * .37 + time * (.21 + (i % 11) * .012)) % 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i * 4 + time * 3);
    ctx.fillStyle = ['#fff2c0', '#ea536c', '#ffb847', '#ffb5cd', '#5db5ab'][i % 5];
    ctx.fillRect(-3, -5, 6, 10);
    ctx.restore();
  }
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.wool = [fabric(art.grip), fabric(art.ice)];
    this.resize();
  }

  resize() {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2500000 / (this.w * this.h)));
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.scale(this.dpr, this.dpr);
  }

  paint(s, motion, idle, end) {
    const { ctx, art, w, h } = this;
    if (!w || !h) return;
    const cam = new Chase(s, w, h, motion);
    const edge = cam.point(Math.max(0, s.edge - s.distance));
    const finished = s.edge >= routes[s.stage].length;
    hills(ctx, art, s, cam, w, h, motion);
    const arch = Math.min(edge.width * 1.16, h * .83, w * .98, Math.max(0, edge.y - 35) * 1.22);
    if (finished) {
      shadow(ctx, edge.x, edge.y, arch * .78, arch * .11, .5);
      sprig(ctx, art.garden, edge.x, edge.y + arch * .084, arch * 1.32);
    } else {
      grandma(ctx, art, s, edge, cam.clearance, h, motion, idle);
    }
    highway(ctx, this.wool, s, cam, edge, h, this.dpr);
    if (motion) glints(ctx, s, cam);
    cuffs(ctx, art, s, cam, motion);
    if (finished) wedding(ctx, art, edge, arch, w);
    car(ctx, art, s, cam, surface(s.stitches, s.distance), motion, end);
    if (s.mode === 'won' && motion) confetti(ctx, w, h, end);
  }
}
