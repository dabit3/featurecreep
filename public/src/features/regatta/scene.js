import { CAPACITY, HZ, pressure } from './race.js';

const TAU = Math.PI * 2;
const START = -Math.PI * .77;
const ASPECT = 456 / 1100;
const PATCHES = [[.83, .49], [.605, .12], [.35, .875], [.356, .127], [.144, .49]];
// Traced around the inside of the gunwale in the boat's 1100 × 456 artwork.
const BILGE = new Path2D('M157 150 Q157 70 221 64 C430 30 707 27 846 77 Q942 99 942 224 Q942 352 846 379 C630 431 319 399 207 366 Q157 353 157 283 Z');

async function artwork() {
  const images = {};
  await Promise.all(['caustics', 'hull', 'foam', 'jet', 'spoon', 'thumb', 'duck', 'buoy'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ripples(ctx, x, y, width, t) {
  ctx.save();
  ctx.strokeStyle = '#fcffef';
  for (let i = 0; i < 3; i++) {
    const p = (t * .7 + i / 3) % 1;
    const r = width * (.52 + p * .42);
    ctx.lineWidth = Math.max(1, width * .016);
    ctx.globalAlpha = .72 * (1 - p);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * .57, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function spray(ctx, x, y, size, t, count) {
  for (let i = 0; i < count; ++i) {
    const f = (t + i * .618) % 1;
    const dx = Math.sin(i * 83) * size * f;
    const dy = size * (.4 + .4 * Math.cos(i * 65)) * 4 * f * (1 - f);
    const r = size * .048 * (1.4 - f);
    ellipse(ctx, x + dx, y - dy, r, r * 1.15, '#089ce7cc');
    ellipse(ctx, x + dx - .25 * r, y - dy - .4 * r, r * .7, r * .6, '#effdff');
  }
}

function shimmer(ctx, art, bounds, t) {
  const { cx, cy, rx, ry, length, portrait } = bounds;
  const s = length * .26;
  for (let i = 0; i < 5; i++) {
    const a = (i * 1.31 + .23) + .13 * Math.sin(t * .35 + i);
    const x = cx + (rx + s * .11) * Math.cos(a);
    const y = cy + (ry + s * .1) * Math.sin(a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ry * Math.cos(a), -rx * Math.sin(a)));
    ctx.globalAlpha = .47;
    ctx.drawImage(art.foam, -s * .52, -s * .11, s, s * .23);
    ctx.globalAlpha = 1;
    for (let j = 0; j < 5; j++) {
      const r = s * (.012 + j * .004);
      const dx = s * Math.sin(16 * j + i) * .47;
      const dy = s * Math.cos(23 * j + i + .44 * t) * .092;
      ellipse(ctx, dx, dy, r, r, '#adf2fc4d');
      ctx.strokeStyle = '#fff9e7bc';
      ctx.stroke();
      ellipse(ctx, dx - r * .4, dy - r * .4, r * .3, r * .3, '#fffcf4');
    }
    ctx.restore();
  }
  for (let i = 0; i < 85; i++) {
    const brightness = Math.sin(24 * i + 3 * t);
    if (brightness < .62) continue;
    const a = i * 2.4;
    const r = .74 + (portrait ? .31 : .37) * (.5 + .5 * Math.cos(i * 15));
    const x = cx + rx * r * Math.cos(a) + 4 * Math.sin(i + t);
    const y = cy + ry * r * Math.sin(a) + 3 * Math.cos(i + t);
    const length = brightness * Math.min(rx, ry) * .027;
    ellipse(ctx, x, y, length, .9, '#fffde2dd');
    ellipse(ctx, x, y, .85, length, '#fffff3cd');
  }
}

function course(ctx, art, bounds, race, t) {
  const { cx, cy, rx, ry, length, portrait } = bounds;
  const direction = race.course.number === 'II' ? -1 : 1;
  const position = START + direction * TAU * race.fraction;
  const size = Math.max(31, length * .108);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = Math.max(2, size * .047);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.setLineDash([size * .13, size * .16]);
  ctx.strokeStyle = '#ffffffbf';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, START, position, direction < 0);
  ctx.strokeStyle = '#ffdd56';
  ctx.stroke();
  for (let i = 0; i < 4; ++i) {
    const a = START + TAU * i / 4;
    const flag = i % 2 === 0;
    const s = size * (flag ? .97 : .62);
    const x = (rx + s * .47) * Math.cos(a);
    const y = (ry + s * .47) * Math.sin(a) + 2 * Math.sin(t * 2 + i);
    ripples(ctx, x, y, s * .7, t + i * .3);
    ellipse(ctx, x + s * .05, y + s * .17, s * .35, s * .21, '#15566662');
    if (flag) {
      ctx.drawImage(art.buoy, x - .32 * s, y - .78 * s, s, 1.1 * s);
    } else {
      ctx.drawImage(art.buoy, 0, 165, 226, 231, x - .32 * s, y - .32 * s, .64 * s, .65 * s);
    }
  }
  const x = Math.cos(position) * rx;
  const y = Math.sin(position) * ry;
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ry * Math.cos(position), -rx * Math.sin(position)) + (direction < 0 ? Math.PI : 0));
  if (race.mode === 'racing') {
    ctx.drawImage(art.foam, -size * 1.75, -size * .27, size * 1.8, size * .54);
  }
  ellipse(ctx, 0, 2, size * .5, size * .235, '#034c6c8a');
  ctx.drawImage(art.hull, -size * .5, -size * .207, size, size * ASPECT);
  ctx.restore();

  const duck = size * (portrait ? 1.28 : 1.65);
  const dx = cx - (portrait ? .8 : .91) * rx + Math.sin(t * .7) * duck * .045;
  const dy = cy + ry * (portrait ? .85 : .59) + Math.sin(t * 1.7) * duck * .04;
  ripples(ctx, dx, dy + duck * .25, duck * .95, t * .46);
  ctx.save();
  ctx.translate(dx, dy);
  ctx.rotate(Math.sin(t * 1.5) * .05);
  ellipse(ctx, duck * .06, duck * .26, duck * .42, duck * .22, '#06515a4d');
  ctx.drawImage(art.duck, -duck / 2, -duck * .47, duck, duck * .945);
  ctx.restore();
}

function bilge(ctx, art, level, t, portrait) {
  if (!level) return;
  ctx.save();
  ctx.scale(1 / 1100, 1 / 1100);
  ctx.clip(BILGE);
  // In portrait the bow points up. Keep the waterline horizontal in screen space.
  if (portrait) {
    ctx.translate(1100, 0);
    ctx.rotate(Math.PI / 2);
  }
  const w = portrait ? 456 : 1100;
  const h = portrait ? 1100 : 456;
  const base = portrait ? 948 - 797 * level : 414 - 377 * level;
  const wave = new Path2D();
  for (let x = 0; x <= w + 6; x += 6) {
    const y = base + Math.sin(x / 76 + t * 3) * 9 + Math.sin(x / 26 - t * 4) * 4 + Math.sin(x / 14 + t * 4) * 2;
    wave.lineTo(x, y);
  }
  wave.lineTo(w, h);
  wave.lineTo(0, h);
  ctx.clip(wave);
  const tint = ctx.createLinearGradient(0, base, 0, h);
  tint.addColorStop(0, '#74f9ffde');
  tint.addColorStop(.28, '#01a9e3d5');
  tint.addColorStop(1, '#023e87de');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = .42;
  ctx.drawImage(art.caustics, -52 + 45 * Math.sin(t), -28 + 22 * Math.cos(t * 1.45), w + 104, h + 56);
  ctx.globalAlpha = .92;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#f6fffd';
  ctx.stroke(wave);
  ctx.globalAlpha = .72;
  ctx.drawImage(art.foam, w * .24 + 70 * Math.sin(.93 * t), base - 21, 248, 58);
  for (let i = 1; i < 34; i++) {
    const y = base + ((i * 27 - t * 26) % 207 + 207) % 207;
    const x = (i * 147) % w + 6 * Math.sin(i + t);
    ellipse(ctx, x, y, 3 + i % 5, 2 + i % 5, '#efffff91');
  }
  ctx.restore();
}

function hull(ctx, art, bounds, race, t) {
  const { cx, cy, length, portrait } = bounds;
  ctx.save();
  ctx.translate(cx, cy);
  if (portrait) ctx.rotate(-Math.PI / 2);
  ctx.scale(length, length);
  ctx.translate(-.5, -ASPECT / 2);
  if (race.mode === 'racing') {
    const tail = .26 + Math.sin(12 * t) * .025;
    for (const y of [.06, .25]) {
      ctx.drawImage(art.foam, .14 - tail, y, tail, .119);
    }
  }
  ctx.globalAlpha = .26;
  ctx.drawImage(art.hull, .007, .012, 1, ASPECT);
  ctx.globalAlpha = 1;
  ctx.drawImage(art.hull, 0, 0, 1, ASPECT);
  bilge(ctx, art, race.water / CAPACITY, t, portrait);
  ctx.restore();
}

function leak(ctx, art, point, length, n, race, t, portrait, still) {
  const { x, y } = point;
  const strong = pressure(race, n) > 6;
  const w = (strong ? .235 : .144) * length;
  ctx.save();
  ctx.translate(x, y);
  if (strong && !still && race.mode === 'racing' && race.thumb !== n) {
    const pulse = (race.tick / HZ * 1.55) % 1;
    ctx.beginPath();
    ctx.arc(0, 0, (1 + pulse) * Math.max(17, length * .042), 0, TAU);
    ctx.strokeStyle = 'rgba(255,251,195,' + (1 - pulse) + ')';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (race.thumb === n) {
    const size = Math.max(66, length * .251);
    const angle = (portrait ? [-1.04, -2.96, .24, 2.88, 2.18] : [-.36, -.63, 2.54, -2.62, -3.03])[n - 1];
    const right = Math.cos(angle) > 0;
    ctx.rotate(angle - (right ? -.48 : -Math.PI + .48));
    if (right) ctx.scale(-1, 1);
    ctx.drawImage(art.thumb, -.85 * size, -.576 * size, size, size * .68);
  } else {
    // The arc's feet are the splash (left) and the hole (right).
    const flip = portrait ? n === 2 || n === 4 : n >= 3;
    if (flip) ctx.scale(-1, 1);
    const angle = (portrait ? [-.95, -.12, .3, .08, 1.05] : [0, -.5, .57, -.55, 0])[n - 1];
    ctx.rotate(angle);
    const size = w * (.96 + .04 * Math.sin(t * 17));
    ctx.drawImage(art.jet, -.93 * size, -.58 * size, size, .61 * size);
    ripples(ctx, -.789 * size, 0, size * .34, t * 3);
    spray(ctx, -.789 * size, 0, size * .23, t * 2.8, strong ? 19 : 9);
    if (strong) spray(ctx, -.34 * size, -.51 * size, size * .23, t * 2, 12);
  }
  ctx.restore();
}

function tossWater(ctx, x, y, dx, dy, length, age) {
  const head = Math.min(1, 1.6 * age);
  const tail = Math.max(0, 1.6 * age - .46);
  if (tail < 1) {
    const path = new Path2D();
    for (let i = 0; i <= 30; ++i) {
      const f = tail + (head - tail) * i / 30;
      const px = x + f * dx;
      const py = y + f * dy - length * .172 * 4 * f * (1 - f);
      path.lineTo(px, py);
      if (i % 3 === 0) {
        const r = length * (.003 + .004 * Math.abs(Math.sin(i)));
        const sx = px + length * .024 * Math.sin(i * 5.2);
        const sy = py + length * .038 * Math.sin(i * 4.5);
        ellipse(ctx, sx, sy, r, r, '#08a2df');
        ellipse(ctx, sx, sy - r * .35, r * .65, r * .53, '#e2ffff');
      }
    }
    ctx.lineCap = 'round';
    for (const [width, color] of [[.017, '#0685dbb8'], [.011, '#45d8fdce'], [.004, '#f3fffc']]) {
      ctx.lineWidth = length * width;
      ctx.strokeStyle = color;
      ctx.stroke(path);
    }
    ctx.lineWidth = 1;
  }
  if (age > .6) {
    ripples(ctx, x + dx, y + dy, length * .13, age);
    spray(ctx, x + dx, y + dy, length * .105, 2 * (age - .6), 20);
  }
}

function teaspoon(ctx, art, bounds, race, t, still) {
  const { length, cx, cy, portrait } = bounds;
  const p = !race.scooping || race.finished ? 0 : still ? .5 : race.progress / HZ;
  const dip = .5 - .5 * Math.cos(TAU * p);
  const depth = portrait ? Math.max(.04, .25 - .72 * race.water / CAPACITY) : .04;
  const width = length * (portrait ? .51 : .485);
  const x = cx + length * (portrait ? .066 : .077);
  const y = cy + length * .09;
  const toss = (race.tick - race.lastScoop) / (HZ * .43);
  if (toss < 1 && race.lastVolume && !still && !race.finished) {
    tossWater(ctx, x, y, length * (portrait ? .23 : .375), length * (portrait ? .07 : .16), length, toss);
  }
  ctx.save();
  ctx.translate(x - length * .093 * dip, y + length * (.012 * Math.sin(t * 1.7) + dip * depth));
  ctx.rotate((portrait ? .84 + dip * (.32 - 3 * depth) : .405 - dip * .17) - Math.sin(p * TAU) * .148);
  ctx.scale(width / 960, width / 960);
  ellipse(ctx, 9, 18, 168, 115, '#0724564f');
  ctx.drawImage(art.spoon, -175, -118);
  if (p > .27 && race.water > 0) {
    const fill = Math.min(1, (p - .27) * 4, (1 - p) * 6);
    ellipse(ctx, -5, 5, 141 * fill, 79 * fill, '#039ceedd');
    ctx.clip();
    ctx.globalAlpha = .53;
    ctx.drawImage(art.caustics, -155, -83, 342, 184);
    ctx.globalAlpha = 1;
    ellipse(ctx, -25, -22, 95 * fill, 35 * fill, '#6eeaff66');
    ellipse(ctx, -60, -34, 42 * fill, 8 * fill, '#ffffffd3');
  }
  ctx.restore();
}

function confetti(ctx, w, h, time) {
  for (let i = 0; i < 98; i++) {
    const f = (i * .13 + time * (.23 + i % 5 * .033)) % 1;
    const x = (i * .618 % 1) * w + 34 * Math.cos(i + 3 * time);
    ctx.save();
    ctx.translate(x, f * h);
    ctx.rotate(i + time * 4);
    ctx.fillStyle = ['#ff3924', '#fff8cd', '#ffe246', '#07589b'][i % 4];
    ctx.fillRect(-3, -5, 6 * Math.cos(i + 6 * time), 12);
    ctx.restore();
  }
}

export async function createScene(root, buttons) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const boat = root.querySelector('#rg-boat');
  const art = await artwork();
  let bounds;

  function resize() {
    const w = root.clientWidth;
    const h = root.clientHeight;
    const pixels = Math.min(devicePixelRatio, 2, Math.sqrt(2900000 / (w * h)));
    canvas.width = Math.round(w * pixels);
    canvas.height = Math.round(h * pixels);
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
    const portrait = getComputedStyle(root).getPropertyValue('--portrait').trim() === '1';
    const rail = root.querySelector('.rg-rail');
    const deck = root.querySelector('.rg-console');
    const top = Math.max(h * .174, rail.offsetTop + rail.offsetHeight);
    const bottom = Math.min(h * (portrait ? .865 : .793), deck.offsetTop);
    const available = bottom - top;
    const cx = w * (portrait ? .5 : .486);
    const cy = (top + bottom) / 2;
    const rx = w * (portrait ? .303 : .368);
    const ry = available * .438;
    const length = portrait ? Math.min(w * 1.06, available * .702) : Math.min(w * .565, available * 1.52);
    const width = length * (portrait ? ASPECT : 1);
    const height = length * (portrait ? 1 : ASPECT);
    Object.assign(boat.style, {
      width: width + 'px', height: height + 'px', left: cx - width / 2 + 'px', top: cy - height / 2 + 'px',
    });
    boat.style.setProperty('--size', Math.min(56, Math.max(28, length * .071)) + 'px');
    const points = PATCHES.map(([u, v], i) => {
      const x = (portrait ? v : u) * width;
      const y = (portrait ? 1 - u : v) * height;
      buttons[i].style.left = x + 'px';
      buttons[i].style.top = y + 'px';
      return { x: cx + x - width / 2, y: cy + y - height / 2 };
    });
    bounds = { w, h, portrait, cx, cy, rx, ry, length, points };
  }

  function draw(race, clock, still) {
    const t = still ? 0 : clock;
    const { w, h, points, length, portrait } = bounds;
    ctx.clearRect(0, 0, w, h);
    shimmer(ctx, art, bounds, t);
    course(ctx, art, bounds, race, t);
    hull(ctx, art, bounds, race, t);
    if (race.mode !== 'sunk') {
      for (let n = 1; n <= race.lap; n++) {
        leak(ctx, art, points[n - 1], length, n, race, t, portrait, still);
      }
      teaspoon(ctx, art, bounds, race, t, still);
    } else {
      ellipse(ctx, bounds.cx, bounds.cy, length * (portrait ? .25 : .53), length * (portrait ? .53 : .25), '#05b4ae80');
    }
    if (race.mode === 'won' && !still) confetti(ctx, w, h, t);
  }
  resize();
  return { resize, draw };
}
