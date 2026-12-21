import { seal } from './game.js';

const clamp = x => Math.min(1, Math.max(0, x));
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const { PI, sin, cos } = Math;
const stills = ['clock', 'chase', 'whisper', 'storm', 'stare', 'blast'];
const props = ['hall', 'gallery', 'row0', 'row1', 'tiers0', 'tiers1', 'title',
  'sealed', 'open', 'reach', 'chip', 'patron', 'glare', 'shush'];

export async function artwork() {
  const images = {};
  await Promise.all([...props, ...stills].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    images[name] = image;
    if (['patron', 'glare', 'shush'].includes(name)) {
      const shoulder = document.createElement('canvas');
      shoulder.width = image.width;
      shoulder.height = image.height;
      const c = shoulder.getContext('2d');
      c.drawImage(image, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      const edge = c.createLinearGradient(0, image.height * 0.76, 0, image.height);
      edge.addColorStop(0, '#000');
      edge.addColorStop(1, 'transparent');
      c.fillStyle = edge;
      c.fillRect(0, 0, image.width, image.height);
      images[name + 'Tall'] = shoulder;
    }
  }));
  return images;
}

function glow(c, x, y, radius, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  c.fillStyle = light;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function fade(c, x, y, w, h, from, to) {
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  c.fillStyle = gradient;
  c.fillRect(x, y, w, h);
}

function geometry(w, h) {
  const portrait = w / h <= 0.95;
  const top = portrait ? Math.max(120, h * 0.205) : Math.max(48, h * 0.115);
  const sw = Math.round(portrait ? w * 0.914 : Math.min(w * 0.64, h * 0.987));
  const sh = Math.round(portrait ? Math.min(h * 0.308, Math.max(sw / 1.96, h * 0.215))
    : Math.min(h * 0.42, sw / 2.07));
  const x = Math.round((w - sw) / 2);
  const y = Math.round(top);
  const bottom = y + sh;
  const unit = Math.min(w, h);
  return { x, y, sw, sh, bottom, w, h, portrait, unit };
}

// Stretch the proscenium, not the projected image, to fit the device.
function auditorium(c, art, layout) {
  const { w, h, x, y, sw, bottom, portrait } = layout;
  const image = portrait ? art.gallery : art.hall;
  const sx = portrait ? [0, 0.208, 0.793, 1] : [0, 0.25, 0.754, 1];
  const sy = portrait ? [0, 0.38, 0.567, 1] : [0, 0.198, 0.614, 1];
  const dx = [0, x, x + sw, w];
  const dy = [0, y, bottom, h];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      c.drawImage(image, sx[i] * image.width, sy[j] * image.height,
        (sx[i + 1] - sx[i]) * image.width, (sy[j + 1] - sy[j]) * image.height,
        dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]);
    }
  }
  c.drawImage(image, 0, sy[2] * image.height, image.width, (1 - sy[2]) * image.height,
    0, bottom, w, h - bottom);
  fade(c, 0, 0, w, y * 1.65, '#020410e3', 'transparent');
  fade(c, 0, bottom, w, (h - bottom) * 0.68, '#05091505', '#03041254');
  fade(c, 0, h * 0.84, w, h * 0.16, 'transparent', '#040610dd');
}

function neighbours(c, art, layout, turn) {
  if (!turn) return;
  const { w, bottom, h, portrait } = layout;
  const height = h - bottom;
  for (let side = 0; side < 2; side++) {
    const strength = ease((turn - side * 0.32) * 1.65);
    if (strength === 0) continue;
    const width = w * (portrait ? 0.329 : 0.27);
    const left = side ? w - width : 0;
    c.save();
    c.globalAlpha = strength;
    c.translate(left + width / 2, bottom + height * (portrait ? 0.065 : -0.045));
    c.scale(0.83 + strength * 0.17, 1);
    c.drawImage(art[(portrait ? 'tiers' : 'row') + side], -width / 2, 0, width,
      height * (portrait ? 0.59 : 0.94));
    c.restore();
  }
}

function light(c, layout, time, intensity, home) {
  const { w, h, y, sw, bottom } = layout;
  const pulse = 0.94 + 0.035 * sin(time * 29) + 0.025 * sin(time * 51);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = pulse * (0.42 + intensity * 0.58);
  for (let i = 0; i < 4; i++) {
    const from = w * 0.5 + sw * (i - 1.5) * 0.025;
    const to = w * 0.5 + sw * ((i - 1.8) * 0.188 + sin(time * 0.44 + i) * 0.023);
    c.fillStyle = home ? '#ffedb609' : '#8ad0ff0b';
    c.beginPath();
    c.moveTo(from - sw * 0.016, 0);
    c.lineTo(from + sw * 0.012, 0);
    c.lineTo(to + sw * 0.25, y);
    c.lineTo(to, y);
    c.fill();
  }
  glow(c, w / 2, y, sw * 0.53, home ? '#ffd49c24' : '#7dbaeb30');
  c.fillStyle = '#ffeccf85';
  for (let i = 0; i < 80; i++) {
    const v = ((i * 0.618 + time * (i % 7 + 1) * 0.005) % 1);
    const x = w / 2 + (sin(i * 413.7) * (0.15 + v * 0.45) + sin(time * 0.33 + i) * 0.044) * sw;
    const r = (i % 3 + 1) * Math.min(w, h) * 0.00068;
    c.fillRect(x, v * bottom, r, r);
  }
  c.restore();
}

function picture(c, art, g, layout, time, reduced) {
  const { x, y, sw, sh } = layout;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, sw, sh);
  c.clip();
  if (!g) {
    c.drawImage(art.title, 0, 0, sw, sh);
  } else {
    const img = art[g.shot];
    const t = reduced ? 0 : g.shotTime;
    const u = t / g.duration;
    const moving = g.shot === 'chase' || g.shot === 'storm';
    const zoom = 1 + (moving ? 0.12 - 0.07 * u : 0.09 * u);
    const scale = Math.max(sw / img.width, sh / img.height) * zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const left = (sw - dw) * (moving ? 0.19 + u * 0.63 : 0.5);
    const top = (sh - dh) / 2 + (moving ? sin(t * 39) * sh * 0.004 : 0);
    c.drawImage(img, left, top, dw, dh);
    if (g.shot === 'clock') {
      c.save();
      c.translate(left + dw * 0.65, top + dh * 0.537);
      c.rotate((Math.floor(t * 2) * 0.052 + 2.9));
      c.fillStyle = '#7c2b14';
      c.fillRect(0, -dh * 0.26, 1.5, dh * 0.31);
      c.restore();
    }
    if (moving && !reduced) {
      c.beginPath();
      for (let i = 1; i <= 95; i++) {
        const xx = sw * ((i * 0.618 + t * 0.23) % 1);
        const yy = sh * ((sin(i * 34) * 0.5 + 0.5 + t * (2 + i % 4)) % 1);
        c.moveTo(xx, yy);
        c.lineTo(xx - sw * 0.012, yy + sh * 0.06);
      }
      c.strokeStyle = '#d5faff59';
      c.stroke();
    }
    if (g.shot === 'blast') {
      c.globalCompositeOperation = 'lighter';
      glow(c, sw * 0.36, sh * 0.45, sw * (0.26 + u * 0.35), '#ff6a0030');
      c.fillStyle = '#ff9620';
      for (let i = 0; i < 80; i++) {
        const life = (t + i * 0.68) % 1;
        c.fillRect(sw * (0.35 + cos(i * 8) * life * 0.55),
          sh * (0.45 + sin(i) * life + life ** 2 * 0.62), sw * 0.006, 1.4);
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (!reduced && (g.shot === 'storm' || g.shot === 'blast')) {
      const flash = Math.exp(-t * 7) + (g.shot === 'storm' ? Math.exp(-Math.abs(t - 1.4) * 9) : 0);
      c.fillStyle = 'rgba(241,249,255,' + flash * 0.44 + ')';
      c.fillRect(0, 0, sw, sh);
    }
    c.fillStyle = '#dbeafa10';
    c.fillRect(0, 0, sw, sh);
  }
  const shade = c.createRadialGradient(sw / 2, sh * 0.45, sh * 0.32, sw / 2, sh / 2, sw * 0.59);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(1, '#331c252e');
  c.fillStyle = shade;
  c.fillRect(0, 0, sw, sh);
  if (!reduced) {
    c.fillStyle = 'rgba(14,19,35,' + (0.035 + 0.014 * sin(time * 46)) + ')';
    c.fillRect(0, 0, sw, sh);
    if (sin(time * 5.8) > 0.91) {
      c.fillStyle = '#fff4bc45';
      c.fillRect(sw * (0.2 + 0.6 * Math.abs(sin(time * 0.32))), 0, 1, sh);
    }
  }
  if (g && !g.done && g.phase !== 'open') meter(c, g, sw, sh);
  c.restore();
}

function meter(c, g, w, h) {
  const size = Math.max(13, Math.min(h * 0.09, w * 0.042, 33));
  const y = h - size;
  const color = g.covered ? '#80edff' : g.safe ? '#9afdd6' : '#ffdb95';
  fade(c, 0, h - size * 3.4, w, size * 3.4, 'transparent', '#060c1bf5');
  c.font = size + 'px Staatliches, sans-serif';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff3d8';
  c.fillText(g.covered ? 'Shush cover' : g.scene.name, size * 0.8, y);
  c.fillStyle = color;
  c.textAlign = 'right';
  c.fillText((g.covered ? g.hiss : g.remaining).toFixed(1) + ' s', w - size * 0.8, y);
  const x = size * 6.3;
  const span = w - x - size * 3.55;
  const steps = Math.floor(span / Math.max(5, size * 0.36));
  const amplitude = g.covered ? g.hiss / g.coverLength : g.movie;
  for (let i = 0; i < steps; i++) {
    const tick = size * (0.26 + Math.abs(sin(i * 12.7 + g.time * 5)) * 0.49);
    c.fillStyle = i / steps < amplitude ? color : '#fffbdd50';
    c.fillRect(x + i * span / steps, y - tick / 2, span / steps * 0.62, tick);
  }
  if (!g.covered) {
    c.fillStyle = g.working && !g.safe ? '#ff5332' : '#fffaf2';
    c.fillRect(x + span * g.noise - 1, y - size * 0.61, 2, size * 1.22);
  }
}

function patron(c, art, g, layout, time, turn) {
  const { w, h, portrait, unit } = layout;
  const hissing = g?.hiss > 0 || g?.phase === 'out';
  const lean = !g ? 0.55 : g.done ? 0.91 : hissing ? 1 : 0.05 + turn * 0.66;
  const face = hissing ? 'shush' : g && (turn > 0.52 || g.shushes) ? 'glare' : 'patron';
  const side = portrait ? Math.min(h * 0.38, w * (0.46 + lean * 0.14)) : Math.min(w * 0.36, h * (0.46 + lean * 0.13));
  const dx = w - side * (0.48 + (portrait ? 0.36 : 0.45) * lean);
  const base = portrait ? Math.max(layout.bottom + h * (g ? 0.11 : 0.205), h * 0.765 - side * 0.76)
    : h - side * 0.91;
  const dy = base - side * sin(time * 1.35) * 0.012;
  c.save();
  c.globalAlpha = 0.63 + lean * 0.37;
  c.drawImage(art[portrait ? face + 'Tall' : face], dx, dy, side, side);
  c.restore();
  if (!hissing) return;
  const ox = dx + side * 0.422;
  const oy = dy + side * 0.726;
  const blue = g.shushes === 2;
  c.save();
  c.translate(ox, oy);
  c.strokeStyle = blue ? '#7de6ff' : '#ffcb75';
  for (let i = 0; i < 5; i++) {
    const t = (time * 0.8 + i / 5) % 1;
    c.globalAlpha = (1 - t) * 0.9;
    c.lineWidth = Math.max(1, unit * 0.01 * (1 - t));
    c.beginPath();
    c.arc(0, 0, t * w * 0.68, PI * 0.88, PI * 1.16);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.translate(-side * 0.11, -side * 0.065);
  c.rotate(-0.14);
  c.font = (unit * (portrait ? 0.095 : 0.074)) + 'px Ranchers, sans-serif';
  c.textAlign = 'right';
  c.lineJoin = 'round';
  c.lineWidth = unit * 0.012;
  c.strokeStyle = '#150f20';
  c.fillStyle = blue ? '#9aefff' : '#ffe7b0';
  const text = blue ? 'SHHHHH!' : 'SHHH!';
  c.strokeText(text, 0, 0);
  c.fillText(text, 0, 0);
  c.restore();
}

function bag(c, art, g, t) {
  const pull = g?.tension || 0;
  const progress = g?.progress || 0;
  if (progress >= 1) {
    const amount = progress === 2 ? 0 : ease((progress - 1) * 3.3);
    c.drawImage(art.open, 0, 0, 980, 547);
    if (amount) {
      c.globalAlpha = amount;
      c.drawImage(art.reach, 0, 0, 980, 547);
      c.globalAlpha = 1;
    }
    return;
  }
  const pressure = pull + progress * 0.5;
  // The two pinched corners stretch; the slack below the tear stays put.
  const rows = pressure > 0.01 ? 22 : 1;
  const jitter = sin(t * 77) * 2.6;
  for (let i = 0; i < rows; i++) {
    const pos = i / rows;
    const dx = pressure * (16 + jitter) * (1 - ease(pos * 1.55));
    c.drawImage(art.sealed, 0, pos * art.sealed.height, art.sealed.width, art.sealed.height / rows,
      -dx, pos * 547, 980 + dx * 2, 547 / rows + 0.8);
  }
  if (progress > 0 && progress <= seal) {
    const length = progress / seal * 156;
    c.beginPath();
    c.moveTo(490 - length, 100);
    for (let i = -length; i <= length; i += 3) c.lineTo(490 + i, 100 + sin(i * 7) * 2);
    c.lineTo(490 + length, 100);
    c.quadraticCurveTo(490, 100 + progress * 18, 490 - length, 100);
    c.fillStyle = '#170e1c';
    c.fill();
    c.strokeStyle = '#e3f5ff';
    c.lineWidth = 1.7;
    c.stroke();
  }
  if (progress > seal) {
    c.save();
    const tear = ease((progress - seal) / (1 - seal));
    c.translate(490, 86);
    c.scale(0.7 + tear * 0.3, 0.028 + tear * 0.972);
    c.translate(-490, -86);
    c.beginPath();
    c.moveTo(309, 88);
    c.lineTo(448, 26);
    c.lineTo(554, 30);
    c.lineTo(675, 87);
    c.lineTo(716, 214);
    c.lineTo(690, 276);
    c.lineTo(525, 355);
    c.lineTo(505, 403);
    c.lineTo(478, 352);
    c.lineTo(280, 275);
    c.lineTo(272, 172);
    c.closePath();
    c.clip();
    c.drawImage(art.open, 0, 0, 980, 547);
    c.restore();
  }
  if (pull > 0.02) {
    const x = 320 + ((t * 0.77) % 1) * 350;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = pull * 0.62;
    glow(c, x, 94, 50, '#b4e8fe99');
    c.restore();
  }
}

function snack(c, art, g, layout, time, reduced) {
  const { w, h, bottom, portrait } = layout;
  const pull = g?.tension || 0;
  const lift = g?.phase === 'lift' ? ease(g.phaseTime / 0.56) : Number(g?.progress >= 1.4);
  const jar = reduced ? 0 : g?.phase === 'open' ? Math.exp(-g.phaseTime * 7) : 0;
  const top = bottom + (portrait ? h * (g ? 0.162 : 0.217) : h * (g ? 0.15 : 0.183));
  const width = Math.min((h - top) * 2.45, w * (portrait ? 1.37 : 0.95));
  const scale = width / 980;
  const bob = reduced ? 0 : sin(time * 1.73) * 4 - Math.sin(time * 54) * pull * 3;
  const cy = h - width * 0.45 + (bob - pull * 18 + jar * 55) * scale;
  if (lift < 1 || g?.phase === 'won') {
    c.save();
    c.translate(w / 2, cy + (g?.phase === 'won' ? 0.07 : lift * 0.51) * h);
    c.scale(scale, scale);
    c.rotate(0.018 * sin(time * 1.1) - (g ? 0.014 : 0.06));
    c.translate(-490, 0);
    bag(c, art, g, time);
    c.restore();
  }
  if (lift > 0 && g?.phase !== 'won') {
    c.save();
    const chew = clamp((g.progress - 1.4) / 0.6);
    const lower = ease((chew - 0.72) / 0.28);
    c.translate(w * 0.5, h * (0.83 + lower * 0.48 + (1 - lift) * 0.21));
    const size = scale * (0.66 + lift * 0.4 + chew * 0.26);
    c.scale(size, size);
    c.rotate(-0.21 + 0.18 * lift + bob * 0.004);
    c.translate(-468, -227);
    if (chew >= 0.15) {
      c.beginPath();
      c.rect(0, 0, 980, 547);
      const bite = chew < 0.48 ? 438 : chew < 0.76 ? 499 : 544;
      c.moveTo(200, 96);
      for (let k = 0; k <= 32; k++) {
        c.lineTo(bite - (k - 16) ** 2 * 0.54 + sin(k * 2.5) * 6, 96 + k * 9.25);
      }
      c.lineTo(200, 392);
      c.closePath();
      c.clip('evenodd');
    }
    c.globalAlpha = lift;
    c.drawImage(art.chip, 0, 0, 980, 547);
    c.restore();
  }
  if (reduced || !g) return;
  for (const mark of [1, 1.49, 1.69, 1.86]) {
    const age = mark === 1 ? (g.phase === 'open' ? g.phaseTime : -1) : (g.progress - mark) / 0.26;
    if (age < 0 || age > 0.56) continue;
    c.save();
    c.globalAlpha = 1 - age / 0.56;
    for (let i = 0; i < 34; i++) {
      c.fillStyle = ['#ffc853', '#fff3bb', '#c47c22'][i % 3];
      const x = w / 2 + cos(i * 19) * width * age * 0.65;
      const y = cy + width * (0.12 - age * (0.25 + (i % 8) / 10) + 1.9 * age ** 2);
      c.fillRect(x, y, scale * (i % 8 + 1), scale * (i % 4 + 2));
    }
    c.restore();
  }
}

export class Projection {
  constructor(root, art) {
    this.art = art;
    this.root = root;
    this.house = root.querySelector('#hush-hall');
    this.canvas = root.querySelector('#hush-stage');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.turn = 0;
    this.resize();
  }

  resize() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2200000 / (w * h)));
    for (const canvas of [this.house, this.canvas]) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      canvas.getContext('2d').scale(canvas.width / w, canvas.height / h);
    }
    this.layout = geometry(w, h);
    this.root.style.setProperty('--screen-end', this.layout.bottom + 'px');
    this.root.style.setProperty('--head', this.layout.y + 'px');
    auditorium(this.house.getContext('2d'), this.art, this.layout);
  }

  draw(game, elapsed, dt, ending = 0) {
    const layout = this.layout;
    const { w, h, x, y, sw, sh, bottom } = layout;
    const c = this.canvas.getContext('2d');
    const reduced = this.reduced.matches;
    const t = reduced ? 0 : elapsed;
    const level = game?.movie ?? 0.72;
    const turn = game ? (game.hiss || game.done ? 1 : game.anger) : 0;
    this.turn += (turn - this.turn) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
    c.clearRect(0, 0, w, h);
    neighbours(c, this.art, layout, this.turn);
    light(c, layout, t, level, !game);
    picture(c, this.art, game, layout, t, reduced);
    fade(c, 0, bottom, w, h * 0.15, '#040610cf', '#04061006');
    if (layout.portrait) patron(c, this.art, game, layout, t, this.turn);
    snack(c, this.art, game, layout, t, reduced);
    if (!layout.portrait) patron(c, this.art, game, layout, t, this.turn);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = level * 0.55;
    const warm = !game || game.shot === 'blast' || game.shot === 'clock';
    glow(c, w / 2, bottom, w * 0.39, warm ? '#ff93452e' : '#52aefd33');
    if (game?.covered) glow(c, w * 0.61, h * 0.76, h * 0.4, '#74efff73');
    c.restore();
    if (game?.phase === 'open') {
      c.save();
      c.fillStyle = '#fff1cc';
      c.fillRect(x, y, sw, sh);
      c.textAlign = 'center';
      c.fillStyle = '#12213a';
      c.font = sh * 0.14 + 'px Staatliches, sans-serif';
      c.fillText('★   LEVEL  TWO   ★', w / 2, y + sh * 0.37);
      c.font = sh * 0.34 + 'px Ranchers, sans-serif';
      c.fillStyle = '#d73621';
      c.fillText('EAT ONE', w / 2, y + sh * 0.78);
      c.restore();
    }
    if (game?.phase === 'out' && ending > 0.35) {
      const sweep = reduced ? 1 : ease((ending - 0.35) / 0.45);
      c.save();
      c.globalAlpha = Math.min(1, (ending - 0.35) * 4);
      const tx = (1.2 - sweep * 0.7) * w;
      const ty = h * (0.45 + sweep * 0.29);
      const beam = c.createRadialGradient(tx, ty, h * 0.1, tx, ty, h * 0.4);
      beam.addColorStop(0, '#fffdd7b0');
      beam.addColorStop(0.39, '#fff9c669');
      beam.addColorStop(0.46, '#fff7d012');
      beam.addColorStop(1, '#05051295');
      c.fillStyle = beam;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
    fade(c, 0, h * 0.86, w, h * 0.14, 'transparent', '#030512d4');
  }
}
