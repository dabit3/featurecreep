import { clamp, smooth, liftHeight, dwellTime, entryTime, neighbors } from './lift.js';
import { depth, gradient, staircase } from './stairs.js';

const tau = 2 * Math.PI;

export async function loadArt() {
  const names = ['gallery', 'roof', 'landing', 'doors', 'giant', 'wobble', 'plop', 'free',
    ...neighbors.map(n => n.art)];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function oval(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function medallion(c, x, y, size, door, done, progress = 0) {
  oval(c, x, y + 3, size + 3, size + 3, '#43220e');
  oval(c, x, y, size + 2, size + 2, '#ffe4a8');
  oval(c, x, y, size - 1, size - 1, done ? '#185e4c' : door.color);
  if (progress) {
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, y, size + 6, -Math.PI / 2, tau * progress - Math.PI / 2);
    c.stroke();
  }
  c.fillStyle = '#fffbe5';
  if (done) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.lineWidth = .22;
    c.strokeStyle = c.fillStyle;
    c.beginPath();
    c.moveTo(-.51, 0);
    c.lineTo(-.17, .35);
    c.lineTo(.51, -.39);
    c.stroke();
    c.restore();
  } else {
    c.textAlign = 'center';
    c.font = '700 ' + size * 1.43 + 'px SpiralSign, sans-serif';
    c.fillText(door.index + 1, x, y + size * .48);
  }
}

function landing(c, art, door, state, radius, width, time, reduced) {
  const { side, index, altitude, color } = door;
  const entering = state.phase === 'entry' && index === state.home - 1;
  const active = door === state.next && state.phase === 'turn';
  const done = index < state.home;
  const walk = entering ? state.elapsed / entryTime : 0;
  const open = smooth(walk * 4) * smooth((1 - walk) * 4);
  const stride = smooth((walk - .15) / .58);
  const height = 266;
  const start = radius + 8;
  c.save();
  c.translate(side * start, -altitude);
  c.scale(side, 1);

  c.drawImage(art.landing, 0, -height, width, height);
  const w = width * .262;
  const leaf = art.doors.width / neighbors.length;
  c.drawImage(art.doors, index * leaf, 0, leaf, art.doors.height,
    width * .369 + open * w * .85, -height * .795, w * (1 - open * .85), height * .785);

  // Cut edge of the wall, gold molding, shaded stone corbel and painted sill.
  c.fillStyle = gradient(c, -9, 0, 19, 0, '#422416', '#b7793d', '#f6d293', '#a86b35', '#53331c');
  c.fillRect(-9, -height, 19, height);
  c.fillStyle = '#43200955';
  c.fillRect(10, -height, 6, height);
  c.fillStyle = gradient(c, 0, 0, 0, 33, '#eeb97c', '#603311', '#b88349', '#3b1c11', '#251711');
  c.fillRect(-15, 0, width + 24, 32);
  c.fillStyle = '#f8dc9d';
  c.fillRect(-15, 0, width + 24, 3);
  c.fillStyle = '#2c231b';
  c.beginPath();
  c.moveTo(9, 31);
  c.quadraticCurveTo(96, 40, 97, 131);
  c.lineTo(115, 131);
  c.lineTo(115, 31);
  c.fill();
  c.fillStyle = '#a77844';
  c.fillRect(12, 32, 102, 4);
  c.fillStyle = '#3c2019';
  c.fillRect(-19, -4, width * .65, 21);
  c.fillStyle = color;
  c.fillRect(-19, -4, width * .65, 16);
  c.fillStyle = '#ffe7b6';
  c.fillRect(-19, -4, width * .65, 2);
  if (active && state.aligned || entering) {
    c.fillStyle = gradient(c, 0, 0, 0, -165, '#fff3a9b3', '#ffe68400');
    c.fillRect(-18, -165, width * .68, 165);
  }
  if (!done || entering) {
    const who = art[door.art];
    const x = width * (.183 + stride * .31);
    const foot = reduced ? 0 : entering ? Math.abs(Math.sin(stride * 4 * Math.PI)) * 9 : 0;
    const h = (index === 1 ? 158 : 141) * (1 - stride * .19);
    const personWidth = h * who.width / who.height;
    c.save();
    c.globalAlpha = smooth((.83 - walk) * 6);
    oval(c, x, -3, personWidth * .55, 6, '#32160988');
    c.translate(x, -3 - foot);
    c.rotate(entering ? .07 * Math.sin(stride * 5 * Math.PI) : .027 * Math.sin(3 * time + index));
    c.drawImage(who, -personWidth / 2, -h, personWidth, h);
    c.restore();
  }
  if (!done && !active) {
    c.fillStyle = '#3520164d';
    c.fillRect(-8, -height, width + 8, height + 22);
  }
  c.restore();
  medallion(c, side * (start + width * .5), 8 - altitude, 24, door, done, active ? state.dwell / dwellTime : 0);
}

function rider(c, art, s, time, reduced) {
  const falling = s.phase === 'fall';
  const seated = falling && s.elapsed >= .49;
  const free = s.phase === 'pop' || s.phase === 'won';
  const landing = seated ? s.elapsed - .49 : 0;
  const shock = reduced ? 0 : Math.sin(landing * 24) * Math.exp(-landing * 7);
  const braking = !free && (s.braking || s.jolt > .38 || falling);
  const pose = free ? 'free' : seated ? 'plop' : braking ? 'wobble' : 'giant';
  const img = art[pose];
  const launch = s.phase === 'won' ? 1 : free ? smooth(s.elapsed * 2) : 0;
  const bounce = reduced ? 0 : Math.sin(launch * Math.PI) * 70;
  const boot = depth - liftHeight(s.position);
  c.save();
  c.translate(0, boot);
  oval(c, 0, 3, 155, 23, '#27181090');
  const ring = gradient(c, -154, 0, 308, 0, '#46230b', '#b87528', '#ffdf8b', '#b77a38', '#743b11', '#db953b', '#40250f');
  oval(c, 0, 0, 154, 22, ring);
  oval(c, 0, -4, 154, 22, '#522b0f');
  oval(c, 0, -8, 154, 22, ring);
  oval(c, 0, -9, 150, 20, gradient(c, 0, -26, 0, 36, '#2b130b', '#603015', '#9e602b'));
  for (let i = -4; i <= 4; i++) {
    oval(c, i * 33, 15 - i * i * .6, 2, 2, '#ffe597');
  }
  oval(c, 0, -12, 124, 11, '#291607b5');
  const lean = reduced ? 0 : clamp(s.strain * .12) * Math.sin(time * 5) + (braking ? .07 : 0);
  const h = img.height * .45;
  const w = h * img.width / img.height;
  c.save();
  c.translate(0, -5 - launch * 30 - bounce);
  c.rotate(seated ? shock * .16 : lean * .56);
  const breath = .009 * Math.sin(time * 3);
  c.scale(1 - breath + shock * .12, 1 + breath - shock * .24);
  c.drawImage(img, -w / 2, -h, w, h);
  c.restore();

  // Two curved brass grips leave his boots and the front tread exposed.
  if (!free && !seated) {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(133, 3);
      c.bezierCurveTo(184, -36, 139, -82, 161, -102);
      c.lineTo(128, -118);
      for (const [stroke, size] of [['#25160d', 15], ['#a16229', 10], ['#ffe78e', 3]]) {
        c.lineWidth = size;
        c.strokeStyle = stroke;
        c.stroke();
      }
      oval(c, 161, -102, 12, 12, '#6a3416');
      oval(c, 160, -104, 10, 9, '#ce873a');
      oval(c, 158, -107, 6, 4, '#ffeaba');
      c.restore();
    }
  }
  if (seated && !reduced) {
    c.globalAlpha = .82 * (1 - smooth(landing / .85));
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (58 + i * 5 + landing * 205);
      const y = Math.sin(i * 7) * 14 - landing * (i % 6 + 2) * 33;
      oval(c, x, y, 12 + landing * 53, 10 + landing * 42, '#ffe9c599');
    }
  }
  c.restore();
}

function celebration(c, w, h, time) {
  for (let i = 0; i < 70; i++) {
    const t = time * (1 + (i % 11) * .045);
    const x = Math.sin(73 * i) * w * (.12 + t * .32);
    const y = h * (.62 - t * (.9 + i % 7 * .064) + t * t * .49);
    c.fillStyle = neighbors[i % 6].color;
    c.fillRect(x, y, 9 * Math.cos(t * 12 + i), 14);
  }
}

export class Stairwell {
  constructor(canvas, art, header, console) {
    this.canvas = canvas;
    this.art = art;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.header = header;
    this.console = console;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, devicePixelRatio, 1680 / Math.max(width, height));
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.w = width;
    this.h = height;
    const top = Math.max(this.header.getBoundingClientRect().bottom,
      this.header.querySelector('#stair-tenants').getBoundingClientRect().bottom);
    const bottom = this.console.getBoundingClientRect().top;
    const portrait = width < height * .9;
    this.radius = portrait ? 214 : 258;
    this.width = portrait ? 288 : 360;
    const clear = Math.max(80, bottom - top);
    this.scale = Math.min(width / (2 * (this.radius + this.width * .67 + 8)), clear / 585);
    this.boot = top + clear * .69;
  }

  paint(s, reduced) {
    const { ctx: c, art, radius, width, w, h, scale, dpr } = this;
    if (!w || !h) return;
    const time = reduced ? 0 : s.time;
    const fall = s.phase === 'fall';
    const camera = fall && !reduced ? s.from - smooth((s.elapsed - .55) / .8) * s.drop : s.position;
    // Let the giant climb in the frame, then pan to the next landing as its
    // predecessor's door closes. Keep the camera still until a fall lands.
    const previous = s.doors[s.home - 1]?.stop ?? 0;
    const lead = s.phase === 'entry' ? smooth((s.elapsed / entryTime - .4) / .6)
      : smooth((s.target - camera) / (s.target - previous));
    const shift = this.boot / scale + liftHeight(camera) - depth + (reduced ? 0 : 84 * lead);
    const half = w / scale * .5;
    const bottom = h / scale - shift;
    const hatch = -liftHeight(s.building.roof);
    const roof = Math.max(-shift - 60, hatch);
    c.setTransform(dpr * scale, 0, 0, dpr * scale, this.canvas.width / 2, shift * scale * dpr);
    c.fillStyle = '#493320';
    c.fillRect(-half - 1, -shift - 1, half * 2 + 2, h / scale + 2);
    const span = Math.max(half * 2 + 2, 1560);
    const tile = span * art.gallery.height / art.gallery.width;
    const origin = -shift * .4;
    for (let i = Math.floor((-shift - origin) / tile); origin + i * tile < bottom; i++) {
      c.drawImage(art.gallery, -span / 2, origin + i * tile, span, tile + 1);
    }
    if (s.level) {
      c.fillStyle = s.level === 1 ? '#812c0f28' : '#3d245533';
      c.fillRect(-half, -shift, half * 2, h / scale);
    }
    if (hatch > -shift) {
      const rw = Math.max(half * 2 + 2, 1250);
      const rh = Math.max(hatch + shift, rw * .48);
      c.drawImage(art.roof, -rw / 2, hatch - rh, rw, rh);
      c.fillStyle = gradient(c, 0, hatch - 6, 0, 24, '#ecc690', '#4b2810', '#ac7341', '#261810', '#25100833');
      c.fillRect(-half - 1, hatch - 6, half * 2 + 2, 24);
    }
    for (const door of s.doors) {
      if (-door.altitude < -shift - 135 || -door.altitude > bottom + 270) continue;
      landing(c, art, door, s, radius, width, time, reduced);
    }
    const match = staircase(c, s, radius, roof, bottom + 5);
    rider(c, art, s, time, reduced);
    if (match && match.glow && s.phase === 'turn' && Math.abs(match.x) > radius * .66) {
      c.save();
      c.globalAlpha = match.glow;
      medallion(c, match.x * .92, match.y, 20, s.next, false);
      c.restore();
    }
    c.translate(0, -shift);
    if (!reduced && s.phase === 'pop') celebration(c, half * 2, h / scale, s.elapsed);
    if (!reduced) {
      for (let i = 0; i < 36; i++) {
        const y = (i * 113 + time * 8) % (h / scale);
        const x = Math.sin(101 * i) * half + Math.cos(time + i) * 9;
        oval(c, x, y, 1.6, 1.6, '#fff9c373');
      }
    }
  }
}
