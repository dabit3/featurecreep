import { clamp, ease, mix } from './tide.js';

const tau = Math.PI * 2;
const asset = name => new URL(`./art/${name}.webp`, import.meta.url);

export async function loadArt() {
  const art = {};
  const names = ['sea', 'vertical', 'rise', 'aurora', 'ember', 'bergen', 'reef',
    'harbor', 'pump', 'skimmer', 'pip', 'raft', 'swell'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = asset(name);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

export function light(c, x, y, rx, ry, color, alpha = 1) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  c.globalAlpha *= clamp(alpha);
  c.globalCompositeOperation = 'lighter';
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  halo.addColorStop(0, color);
  halo.addColorStop(0.28, color + '62');
  halo.addColorStop(1, color + '00');
  c.fillStyle = halo;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function beacon(c, x, y, size, time) {
  const pulse = Math.pow(Math.max(0, Math.cos(4 * time)), 8);
  light(c, x, y, size * (2 + 6 * pulse), size, '#ff6022', 0.42 + pulse);
  light(c, x, y, size * 0.5, size * 0.5, '#ffb853', 0.9);
}

export function ship(c, art, x, y, size, rotation, time, thrust) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  const height = size * 510 / 1300;
  const jet = size * (0.25 + 0.95 * thrust) * (1 + 0.08 * Math.sin(time * 26));
  const tail = -size * 0.47;
  const plume = c.createLinearGradient(tail - jet, 0, tail, 0);
  plume.addColorStop(0, '#53d4ff00');
  plume.addColorStop(0.72, '#08c5ffaa');
  plume.addColorStop(1, '#e3ffff');
  c.fillStyle = plume;
  c.beginPath();
  c.moveTo(tail, -height * 0.12);
  c.lineTo(tail - jet, 0);
  c.lineTo(tail, height * 0.12);
  c.fill();
  light(c, tail, 0, jet * 1.4, height * 0.27, '#008bea', 0.68);
  c.drawImage(art.skimmer, -size / 2, -height * 0.58, size, height);
  light(c, tail, 0, size * 0.21, height * 0.25, '#41dfff', 0.55);
  beacon(c, -size * 0.387, -height * 0.567, size * 0.042, time);
  c.restore();
}

export function winch(c, x, y, endX, endY, hook, locked) {
  c.save();
  c.strokeStyle = '#07121b';
  c.lineWidth = Math.max(2, hook * 0.14);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(endX, endY);
  c.stroke();
  c.setLineDash([4, 5]);
  c.strokeStyle = '#ffe9bf';
  c.lineWidth *= 0.55;
  c.stroke();
  c.setLineDash([]);
  c.translate(endX, endY);
  c.scale(hook, hook);
  c.lineWidth = 0.18;
  c.strokeStyle = '#251d19';
  c.beginPath();
  c.arc(0, 0.21, 0.29, -Math.PI / 2, 0.16, true);
  c.stroke();
  c.strokeStyle = '#e8ebd9';
  c.lineWidth = 0.07;
  c.stroke();
  c.fillStyle = '#14202e';
  c.fillRect(-0.34, -0.74, 0.68, 0.74);
  c.fillStyle = locked ? '#78ffe1' : '#ff9737';
  c.fillRect(-0.3, -0.6, 0.6, 0.47);
  light(c, 0, -0.36, 1.5, 1, locked ? '#28ffa3' : '#ff7618', 0.84);
  c.restore();
}

// Reflect a sprite across the moving contact line, shearing the reflection
// in thin bands rather than flipping an undisturbed copy of the hull.
export function reflection(c, image, x, water, size, time, opacity) {
  if (opacity <= 0) return;
  const h = size * image.height / image.width;
  c.save();
  c.translate(x, water);
  c.scale(1, -0.68);
  for (let i = 0; i < 11; i++) {
    const d = i / 11;
    c.globalAlpha = opacity * (1 - d);
    const roll = size * 0.028 * Math.sin(i * 2.5 + time * (i % 3 + 2));
    c.drawImage(image, 0, image.height * (10 - i) / 11, image.width, image.height / 11,
      -size / 2 + roll, -(i + 1) * h / 11, size, h / 11 + 0.4);
  }
  c.restore();
}

export function lifeboat(c, art, x, y, size, time, roll, lift, rise) {
  const h = size * 0.4667;
  const rim = -size * 113 / 900;
  c.save();
  c.translate(x, y);
  c.rotate(roll);
  c.fillStyle = '#011423a6';
  c.beginPath();
  c.ellipse(0, 0, size * 0.53, size * 0.053, 0, 0, tau);
  c.fill();
  reflection(c, art.raft, 0, 0, size, time, 0.58);
  c.drawImage(art.raft, -size / 2, -size * 242 / 900, size, size * 282 / 900);
  light(c, 0, 0, size * 0.71, size * 0.075, '#13ecfd', 0.33);
  c.strokeStyle = '#c8ffffae';
  c.lineWidth = Math.max(1, size * 0.006);
  for (let i = 0; i < 7; i++) {
    const t = time * 2 + i * 2.3;
    const dx = Math.cos(t * 0.25) * size * 0.51;
    c.beginPath();
    c.moveTo(dx, (0.032 + Math.cos(t) * 0.017) * size);
    c.lineTo(dx + size * 0.105, (0.031 + Math.sin(t) * 0.012) * size);
    c.stroke();
  }
  if (lift < 1) {
    c.beginPath();
    c.rect(-size, -rise - size, size * 2, size + rise + rim + 0.6);
    c.clip();
    c.rotate(-roll * lift);
    c.translate(0, rim - 0.72 * h - rise * lift);
    c.scale(1 - ease((lift - 0.68) / 0.32) * 0.7, 1 - ease((lift - 0.68) / 0.32));
    c.drawImage(art.pip, -h * 0.498, 0, h * 896 / 900, h);
    beacon(c, h * 0.255, h * 0.032, h * 0.16, time);
  }
  c.restore();
}

export function spray(c, x, y, w, h, time, count, wind) {
  c.save();
  c.fillStyle = '#deffff';
  const radius = clamp(w / 65, 0.9, 3.7);
  for (let i = 0; i < count; i++) {
    const phase = (time * (1.8 + (i % 9) / 11) + 0.618 * i) % 1;
    const span = (i * 0.5763) % 1;
    const spread = (i * 0.287) % 1;
    const dx = wind * phase * w * (0.16 + span);
    const dy = h * 4 * phase * (1 - phase) * spread ** 3;
    c.globalAlpha = (1 - phase) * 0.75;
    const r = radius * (0.4 + span);
    c.fillRect(x + dx, y - dy + Math.sin(i) * r, 1.8 * r, r);
  }
  c.restore();
}

function coverSea(c, image, w, h, portrait, time) {
  const scale = Math.max(w / image.width, h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const x = (w - width) * (portrait ? 0.57 : 0.48);
  const y = (h - height) * (portrait ? 0.64 : 0.52);
  const horizon = y + height * 0.615;
  c.drawImage(image, x, y, width, height);
  for (let i = 0; i < 36; i++) {
    const f = i / 36;
    const row = mix(horizon, h, f * f);
    const next = mix(horizon, h, ((i + 1) / 36) ** 2);
    const swing = 3 * f * Math.sin(time * 1.4 + f * 17);
    const chop = 2 * f * Math.cos(time * 2 + f * 12);
    const depth = next - row + 1;
    c.drawImage(image, 0, (row - y + chop) / scale, image.width, depth / scale,
      x + swing - 4, row, width + 8, depth);
  }
}

export function cover(c, art, w, h, time) {
  const portrait = w <= h && h > 500;
  coverSea(c, portrait ? art.vertical : art.sea, w, h, portrait, time);
  const size = portrait ? Math.min(w * 0.56, h * 0.29) : Math.min(w * 0.35, h * 0.626);
  const raft = size * (portrait ? 0.64 : 0.53);
  const drop = Math.sin(1.54 * time);
  const x = w * (portrait ? 0.465 : 0.742) + 0.009 * size * drop;
  const y = (portrait ? 0.466 : 0.378) * h + size * 0.011 * Math.sin(1.9 * time);
  const rx = x + size * (0.06 + 0.015 * Math.sin(time * 1.4));
  const ry = (portrait ? 0.68 : 0.735) * h + 0.019 * raft * Math.cos(time * 2.8);
  const yaw = 0.035 + drop * 0.016;
  winch(c, x + size * 0.015, y + size * 0.14, rx, ry - 0.57 * raft, size * 0.049, false);
  ship(c, art, x, y, size, yaw, time, 0.06);
  light(c, rx, ry - raft * 0.15, raft * 0.8, raft * 0.47, '#ffaf69', 0.28);
  lifeboat(c, art, rx, ry, raft, time, 0.031 * Math.cos(time * 2.3), 0, 0);
  spray(c, rx - raft * 0.4, ry, raft * 0.22, raft * 0.14, time, 28, -1);
  spray(c, rx + raft * 0.4, ry, raft * 0.2, raft * 0.12, time, 28, 1);
}
