import { DOCK, GEMS, H, W, gate, security } from './flight.js';

const TAU = Math.PI * 2;
const motes = Array.from({ length: 76 }, (_, i) => [
  (Math.sin(i * 233) + 1) / 2, (Math.cos(i * 156.2) + 1) / 2, i * 2.39996,
]);

export async function loadArt() {
  const files = ['vault', 'cobalt', 'dock', 'lens', 'ion', 'flux', 'dart', 'crystal'];
  const images = {};
  await Promise.all(files.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    images[name] = img;
  }));
  return images;
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function ring(ctx, x, y, r, color, width = 1, from = 0, to = TAU) {
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function draw(ctx, img, x, y, w, h = w) {
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
}

// Bake soft lights once, rather than running a blur pass on the whole field.
const lights = new Map();
function glow(ctx, x, y, w, h, color) {
  if (!lights.has(color)) {
    const bitmap = document.createElement('canvas');
    bitmap.width = bitmap.height = 128;
    const c = bitmap.getContext('2d');
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0,'ff'], [.12,'ce'], [.33,'61'], [.62,'1a'], [1,'00']]) {
      g.addColorStop(at, color + alpha);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    lights.set(color, bitmap);
  }
  draw(ctx, lights.get(color), x, y, w, h);
}

function caption(ctx, label, x, y, color) {
  ctx.save();
  ctx.font = '650 16px Tektur, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '1.8px';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#02091dae';
  ctx.lineWidth = 5;
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
  ctx.restore();
}

function dock({ ctx, p, w, h, art, t, f, still, stacked }) {
  const px = still ? 0 : Math.cos(t / 5) * 2 - f.x * .007;
  const py = still ? 0 : Math.sin(t / 7) * 2 - f.y * .01;
  ctx.drawImage(art.cobalt, px - 8, py - 8, w + 16, h + 16);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [u, v, a] of motes) {
    const ox = u * w + px * 2, oy = v * h + py * 2;
    ctx.globalAlpha = .48 + .34 * Math.sin(a + t);
    ctx.fillStyle = '#acd8ff';
    ctx.fillRect(ox, oy, 1.5, 1.5);
    if (a % 18 < 2) glow(ctx, ox, oy, 10, 10, '#77bdff');
  }
  ctx.restore();
  const [x, y] = p(DOCK.x, DOCK.y);
  ctx.save();
  ctx.translate(x, y);
  const size = Math.min(140, w * .25, h * .33);
  ctx.scale(size / 140, size / 140);
  glow(ctx, 0, 10, 225, 205, '#000000');
  ctx.rotate(t * .055);
  draw(ctx, art.dock, 0, 0, 136);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, 200, 200, f.shift ? '#88520c' : '#003a88');
  const light = f.shift ? '#ffdc70' : '#6ffaff';
  ctx.rotate(-t * .37);
  for (let i = 0; i < 3; i++) {
    ring(ctx, 0, 0, 72, light, 2, 0, .63);
    ring(ctx, 0, 0, 77, '#98deff88', 1, .14, .89);
    glow(ctx, 72, 0, 27, 27, light);
    ctx.rotate(TAU / 3);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, 78, 78, f.shift ? '#bd6510' : '#005d86');
  ctx.strokeStyle = light;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const float = 2 * Math.sin(3 * t);
  ctx.beginPath();
  ctx.moveTo(0, -14 + float);
  ctx.lineTo(0, 7 + float);
  ctx.moveTo(-8, -1 + float);
  ctx.lineTo(0, 7 + float);
  ctx.lineTo(8, -1 + float);
  ctx.moveTo(-12, 14);
  ctx.lineTo(12, 14);
  ctx.stroke();
  ctx.restore();
  const label = stacked ? [x + size * .5 + 78, y] : [x, y + size * .5 + 22];
  caption(ctx, 'DROP-OFF', ...label, f.shift ? '#ffe88b' : '#d2faff');
}

function beam(ctx, x, y, endX, endY, t) {
  const length = Math.hypot(endX - x, endY - y);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(endY - y, endX - x));
  ctx.globalCompositeOperation = 'lighter';
  // An out-of-focus return on the floor under the tight scattering core.
  glow(ctx, length / 2, 9, length * 1.75, 88, '#6c0516');
  const g = ctx.createLinearGradient(0, -19, 0, 19);
  for (const [stop, color] of [[0,'#fe002400'], [.27,'#ef00112a'], [.42,'#ff062a91'],
    [.486,'#ff9988'], [.5,'#fffdea'], [.514,'#ff9988'], [.58,'#ff032391'],
    [.73,'#ef00112a'], [1,'#fe002400']]) g.addColorStop(stop, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, -19, length, 38);
  ctx.fillStyle = '#ffd6cc';
  ctx.fillRect(0, -.91, length, 1.82);
  const flash = 1 + .15 * Math.sin(t * 6 + x);
  for (const dx of [0, length]) {
    glow(ctx, dx, 0, 42 * flash, 37, '#ed0b16');
    glow(ctx, dx, 0, 8, 25, '#ff5e33');
    disc(ctx, dx, 0, 2.4, '#fff5d8');
  }
  ctx.restore();
}

function jewel({ ctx, art, t, p, f }, i) {
  const [x, y] = p(GEMS[i].x, GEMS[i].y);
  ctx.save();
  ctx.translate(x, y);
  glow(ctx, 0, 10, 100, 65, '#030303');
  disc(ctx, 0, 0, 24, '#100f1bda');
  ring(ctx, 0, 0, 24, '#534043', 2);
  ring(ctx, 0, 0, 28, '#100b17', 2);
  if (!f.taken[i]) {
    const a = t * 2 + i;
    const frame = (Math.floor(t * 20) + i * 7) % 24;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 10, 120, 135, '#a54303');
    glow(ctx, 0, 21, 75, 18, '#ef8f18');
    for (let j = 0; j < 4; j++) {
      const angle = a * .51 + j * Math.PI / 2;
      ring(ctx, 0, 0, 29, '#ffc86c', 1.35, angle, angle + .60);
    }
    const lift = -7 + 3 * Math.sin(a);
    glow(ctx, 0, lift, 86, 85, '#f48208');
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(art.crystal, frame % 6 * 192, Math.floor(frame / 6) * 192, 192, 192,
      -26, lift - 26, 52, 52);
    ctx.globalCompositeOperation = 'lighter';
    const shine = Math.max(0, Math.cos(a * 1.7)) ** 8;
    glow(ctx, 7, lift - 8, 68 * shine + 3, 5, '#fff598');
    glow(ctx, 7, lift - 8, 5, 39 * shine + 3, '#ffe7a1');
    for (let j = 0; j < 7; j++) {
      const k = (t * .66 + j * .37) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI);
      ctx.fillStyle = '#ffdf69';
      ctx.fillRect(Math.cos(j * 79) * 23, 20 - k * 68, 2.4, 2.4);
    }
  }
  ctx.restore();
}

function vault(view) {
  const { ctx, art, p, t, f, w, h } = view;
  const { beams, rotors } = security(f);
  ctx.drawImage(art.vault, 0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = .63 + .13 * Math.sin(t * 2);
  for (const [x, y] of [[.26,.07], [.73,.07], [.27,.92], [.75,.92]]) {
    glow(ctx, x * w, y * h, 190, 120, '#8e0612');
  }
  for (const [x, y, a] of motes) {
    ctx.globalAlpha = .33 + .24 * Math.sin(a + t);
    ctx.fillStyle = '#ff7c69';
    ctx.fillRect(x * w + Math.sin(a + t) * 6, (y * h + h - (t * 6) % h) % h, 1.6, 1.5);
  }
  ctx.restore();
  for (const { x, y } of rotors) {
    const [u, v] = p(x, y);
    glow(ctx, u + 2, v + 8, 105, 96, '#000000');
    ring(ctx, u, v, 32, '#69596769', 1.5);
  }
  if (!f.shift) {
    beams.forEach(([x, y, endX, endY], i) => {
      const [ax, ay] = p(x, y);
      if (i < 4) draw(ctx, art.lens, ax, ay, 26);
      beam(ctx, ax, ay, ...p(endX, endY), t);
    });
  }
  for (const rotor of rotors) {
    ctx.save();
    ctx.translate(...p(rotor.x, rotor.y));
    ctx.rotate(view.direction(rotor.angle));
    draw(ctx, art.lens, 0, 0, 53);
    if (f.shift) disc(ctx, 0, 0, 22, '#090711bd');
    else {
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, 0, 0, 64, 64, '#e51a21');
      glow(ctx, 0, 0, 93, 6, '#ff856d');
    }
    ctx.restore();
  }
  GEMS.forEach((gem, i) => jewel(view, i));
}

function portal({ ctx, p, room, f, linked, art, t, stacked, still }) {
  const [x, y] = p(room ? 0 : W, gate(f, room));
  ctx.save();
  ctx.translate(x, y);
  if (stacked) ctx.rotate(Math.PI / 2);
  if (!room) ctx.scale(-1, 1);
  const size = (linked ? 1.07 : .97) + .023 * Math.sin(t * 2);
  ctx.translate(18, 0);
  ctx.scale(size, size);
  // A glimpse of the opposite room, pinched toward the throat. The outer
  // caustic and the inner eddy counter-rotate at different angular speeds.
  ctx.save();
  ctx.scale(.36, 1);
  ctx.beginPath();
  ctx.arc(0, 0, 95, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#04011a';
  ctx.fillRect(-96, -96, 192, 192);
  ctx.globalAlpha = linked ? .75 : .29;
  for (let i = -90; i < 91; i += 6) {
    const spread = Math.sqrt(1 - i * i / 9100);
    const width = 340 * spread;
    const img = room ? art.cobalt : art.vault;
    ctx.drawImage(img, img.width * .53 - width, img.height * .5 + i * 4, width * 2, 25, -95, i, 190, 6.25);
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 12, 0, 150, 362, room ? '#5118be' : '#0e4994');
  glow(ctx, -14, 0, 20, 280, room ? '#ad58ff' : '#55d0ff');
  ctx.save();
  ctx.scale(.38, 1);
  ctx.rotate(t * .56);
  const texture = room ? art.flux : art.ion;
  draw(ctx, texture, 0, 0, 327);
  ctx.rotate(-t * 1.55);
  ctx.globalAlpha = linked ? .91 : .53;
  draw(ctx, texture, 0, 0, 264);
  ctx.restore();
  for (let j = 0; j < 36; j++) {
    const a = j * 2.4 + t * (1 + j % 4 * .4);
    const r = (t * .43 + j * .211) % 1;
    ctx.globalAlpha = Math.sin(r * Math.PI);
    ctx.fillStyle = room ? '#de9dff' : '#87cdff';
    ctx.fillRect((100 - 80 * r) * Math.cos(a), (146 - 67 * r) * Math.sin(a), 1 + j % 3, 1.6);
  }
  ctx.globalAlpha = 1;
  if (linked && room === f.room && room === Number(!!f.shift)) {
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = still ? .8 : .58 + .36 * Math.cos(t * 4 + j * 1.5);
      ctx.beginPath();
      ctx.moveTo(69 + j * 14, -9);
      ctx.lineTo(60 + j * 14, 0);
      ctx.lineTo(69 + j * 14, 9);
      ctx.strokeStyle = '#c1caff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  if (!still && f.warp > 0) {
    ctx.globalAlpha = f.warp;
    glow(ctx, 12, 0, 306, 300, '#85bdff');
  }
  ctx.restore();
}

function exhaust(ctx, length, y, t) {
  ctx.save();
  ctx.translate(-29, y);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, -length * .36, 0, length * 2.1, 25, '#036eff');
  glow(ctx, 0, 0, 40, 23, '#42bcff');
  const g = ctx.createLinearGradient(0, 0, -length, 0);
  g.addColorStop(0, '#eeffff');
  g.addColorStop(.35, '#57dcff');
  g.addColorStop(1, '#5974ff00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(1, -3.4);
  ctx.lineTo(-length, Math.sin(t * 52));
  ctx.lineTo(1, 3.4);
  ctx.fill();
  ctx.restore();
}

function ship(view) {
  const { ctx, room, f, p, direction, art, t, linked, still } = view;
  const own = room === f.room;
  const sx = f.x + (own ? 0 : room ? -W : W);
  const sy = f.y + gate(f, room) - gate(f, f.room);
  if (!own && (!linked || Math.abs(sy - gate(f, room)) > 66 || sx < -86 || sx > W + 86)) return;
  const [x, y] = p(sx, sy);
  const speed = Math.min(1, Math.hypot(f.vx, f.vy) / 255);
  ctx.save();
  ctx.translate(x, y);
  if (room) {
    glow(ctx, 3, 11, 101, 84, '#000000');
    glow(ctx, 4, 16, 75, 55, '#000000');
  }
  if (f.loot) {
    for (let i = 0; i < f.loot; i++) {
      const a = t * 2 + i * TAU / 3;
      const dx = Math.cos(a) * 38, dy = Math.sin(a) * 38;
      glow(ctx, dx, dy, 21, 21, '#ff9505');
      disc(ctx, dx, dy, 3.4, '#fff5aa');
    }
  }
  if (f.phase || (f.immune && !f.warp)) {
    const safe = f.phase > 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, 136, 136, safe ? '#0f7d97' : '#b13032');
    ring(ctx, 0, 0, 36, safe ? '#81fafa' : '#ffb477', 2);
    ring(ctx, 0, 0, 41, '#ffffff97', 2, -1.57, -1.57 + TAU * (f.phase / 1.25 || f.immune / 1.4));
    ctx.restore();
  }
  ctx.rotate(direction(f.angle));
  const thrust = 22 + speed * 46 + Math.cos(t * 33) * 4;
  exhaust(ctx, thrust, -9.6, t);
  exhaust(ctx, thrust, 9.6, t + 1);
  draw(ctx, art.dart, 0, 0, 70);
  if (room) {
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 14, 54, 32, '#4e0816');
  }
  ctx.restore();
  if (!still && (f.hit || f.spark)) {
    const a = Math.max(f.hit / .46, f.spark / .62);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    ring(ctx, x, y, 18 + 61 * (1 - a), f.hit ? '#f55262' : '#ffcd60', 1.8);
    glow(ctx, x, y, 158, 158, f.hit ? '#ef372e' : '#eb911a');
    for (let i = 0; i < 24; i++) {
      const r = (1 - a) * (56 + 12 * (i % 6));
      const angle = i * 2.4;
      glow(ctx, x + r * Math.sin(angle), y + r * Math.cos(angle), 11, 8, '#ffbd65');
    }
    ctx.restore();
  }
  if (own && !f.started && Math.abs(f.x - 321) < 2 && Math.abs(f.y - H / 2) < 2) {
    if (view.stacked) {
      caption(ctx, 'YOU', x + 76, y, '#ffffff');
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-x, -y);
    } else caption(ctx, 'YOU', x, y - 60, '#ffffff');
    ctx.fillStyle = '#e8f9ff';
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 47);
    ctx.lineTo(x + 5, y - 47);
    ctx.lineTo(x, y - 41);
    ctx.fill();
    if (view.stacked) ctx.restore();
  }
}

export function field(canvas, room, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = { ctx, art, room };
  function size(stacked) {
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const density = Math.min(devicePixelRatio, 2.25, 1700 / width);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const scale = Math.sqrt((width * height) / (W * H));
    const w = width / scale, h = height / scale;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    const p = (x, y) => stacked ? [w * y / H, h * x / W] : [w * x / W, h * y / H];
    const direction = angle => {
      const [dx, dy] = p(Math.cos(angle), Math.sin(angle));
      return Math.atan2(dy, dx);
    };
    Object.assign(view, { w, h, p, direction, stacked });
  }
  function paint(f, time, linked, still, target) {
    if (!view.p) return;
    Object.assign(view, { f, t: still ? 0 : time, linked, still });
    if (room) vault(view);
    else dock(view);
    portal(view);
    if (target?.room === room && (f.room !== room || Math.hypot(target.x - f.x, target.y - f.y) > 24)) {
      const [x, y] = view.p(target.x, target.y);
      ring(ctx, x, y, 14, '#eeedffca', 1.6);
      disc(ctx, x, y, 2.2, '#fff');
    }
    ship(view);
    if (f.hit && !still && f.room === room) {
      ctx.save();
      ctx.globalAlpha = f.hit;
      ctx.strokeStyle = '#ff455b';
      ctx.lineWidth = 12;
      ctx.strokeRect(0, 0, view.w, view.h);
      ctx.restore();
    }
  }
  return { size, paint };
}
