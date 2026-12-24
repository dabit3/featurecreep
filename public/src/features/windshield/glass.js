import { dock, washDuration } from './crossing.js';

const { PI, cos, sin, min, max, hypot } = Math;
const mix = (a, b, u) => a + (b - a) * u;
const clamp = n => min(1, max(0, n));
const random = i => (sin(i * 83.71) * 2184.67 % 1 + 1) % 1;

export async function loadGlass() {
  const names = ['rubber', 'mirror', 'ladybug', 'exit', 'beads', 'drizzle', 'downpour', 'monsoon'];
  const art = {};
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    art[name] = img;
  }));
  return art;
}

function cover(c, img, w, h) {
  const k = max(w / img.width, h / img.height);
  c.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
}

function gradient(c, height, colors) {
  const g = c.createLinearGradient(0, 0, 0, height);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function dot(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * PI);
  c.fill();
}

function road(c, art, scene, w, h, title, tall, top) {
  cover(c, art[scene], w, h);
  const small = w <= 585 && h >= 341 && h < 540;
  const width = min(w * (tall || small ? .23 : .15), h * .31);
  const left = title ? (tall ? w * .07 : w * .535) : w * .055;
  const y = title ? (tall ? h * .435 : max(52, h * .15)) : top + 10;
  c.save();
  c.translate(left, y);
  c.rotate(-.036);
  c.scale(width / art.exit.width, width / art.exit.width);
  c.fillStyle = '#08131eda';
  for (const x of [105, 343]) c.fillRect(x, -900, 16, 1000);
  c.drawImage(art.exit, 0, 0);
  c.restore();
  c.save();
  c.globalAlpha = .65;
  cover(c, art.beads, w, h);
  c.restore();
  // The A-pillar and the top roll of the dash frame the pane.
  c.save();
  c.beginPath();
  c.moveTo(w * .966, 0);
  c.quadraticCurveTo(w * .995, h * .72, w * .925, h * .91);
  c.quadraticCurveTo(w * .49, h * .842, 0, h * .937);
  c.lineTo(0, h);
  c.lineTo(w, h);
  c.lineTo(w, 0);
  c.closePath();
  c.lineWidth = 6;
  c.strokeStyle = '#9fb4c854';
  c.stroke();
  c.lineWidth = 3;
  c.strokeStyle = '#060910cc';
  c.stroke();
  c.fillStyle = '#030911ed';
  c.fill();
  c.restore();
}

// The same arm geometry drives the rubber, the wiped trail and all five riders.
function layout(w, h, title) {
  const tall = w <= h * 1.1 && h >= 540;
  const small = w <= 585 && h >= 341 && h < 540;
  const top = w <= 740 && (h >= 540 || small) ? (small ? 104 : 122) : h <= 615 ? 51 : 89;
  const bottom = h - (h < 540 ? (small ? 132 : 86) : w <= 740 ? 165 : max(138, .16 * h));
  const field = max(55, bottom - top);
  const mirror = title ? min(w * (tall ? .36 : small ? .31 : .215), h * .5)
    : min(max(w * .25, min(210, w * .37)), field * .96);
  const pier = w - mirror * .925;
  const shelf = title ? h * (tall ? .491 : small ? .367 : .44) : top + .515 * field;
  if (title) {
    const x = w * (tall ? .006 : small ? .475 : .438), y = h * (tall ? .69 : small ? .516 : .872);
    const dx = w * .935 - x, dy = shelf + h * (tall ? .05 : small ? .07 : .105) - y;
    const length = hypot(dx, dy);
    return { x, y, length, angle: Math.atan2(dy, dx), mirror, pier, shelf, tall, top };
  }
  const start = w * (small ? .51 : .46);
  const length = min(hypot(start - w * .04, field * .53), hypot(pier - w * .055, field * .423));
  const a = Math.acos(min(1, (start - w * .04) / length));
  const b = max(Math.acos(min(1, (pier - w * .055) / length)), Math.asin(min(.5, field * .225 / length)));
  function pose(position) {
    const u = min(1, position / dock);
    const angle = -mix(a, b, u);
    const x = mix(start, pier + length * .012, u) - length * cos(angle);
    const y = mix(top + field * .374, shelf, u) - sin(PI * u) * field * .14 - length * sin(angle);
    return { x, y, angle };
  }
  return { length, mirror, pier, shelf, tall, top, field, pose };
}

function arm(c, w, h, x, y, scale) {
  const dx = w * .54 - x, dy = h * 1.09 - y;
  const length = hypot(dx, dy);
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(dy, dx));
  c.translate(0, -scale / 2);
  c.fillStyle = gradient(c, scale, ['#92bde4', '#273648', '#14171d', '#07070a', '#1c2127', '#05060b']);
  c.fillRect(-2, 0, length, scale);
  c.fillStyle = '#030409';
  c.fillRect(length * .51, -1, length * .5, scale + 3);
  c.fillStyle = '#515761';
  c.fillRect(length * .51, -1, length * .5, 2);
  c.restore();
}

function rain(c, drops, w, h, t, wind, density) {
  c.save();
  c.lineWidth = .9;
  c.strokeStyle = '#d4f2ff52';
  c.beginPath();
  const slope = .18 + wind * .88;
  for (let i = 0; i < density; i++) {
    const d = drops[i];
    const y = (d.y * h + t * d.speed) % (h + 60);
    const x = ((w + 60) * (d.x + 2) + (h / 2 - y) * slope) % (w + 60) - 30;
    c.moveTo(x, y);
    c.lineTo(x + slope * d.length, y - d.length);
  }
  c.stroke();
  for (let i = 0; i < 25; i++) {
    const d = drops[i];
    const x = w * d.x + 2 * sin(t * 2 + i);
    const y = (d.y * h + t * d.length * 2.2 + 8 * sin(i + t * 3)) % (h + 50);
    const r = d.length * .1;
    c.fillStyle = '#00153055';
    c.beginPath();
    c.ellipse(x, y, r, r * 1.65, 0, 0, PI * 2);
    c.fill();
    dot(c, x - .2 * r, y + r, r * .54, '#ceecffb0');
    dot(c, x + .2 * r, y - r, r * .34, '#fff9ebc9');
  }
  c.restore();
}

// Match the bowed top edge of the rubber, including the raised end caps.
const spine = p => 1.62 * (p - .47) ** 2;

function pool(c, length, thick, depth, t, warning) {
  if (depth < 1) return;
  c.save();
  const surface = new Path2D();
  surface.moveTo(0, spine(0) * thick);
  for (let i = 1; i < 72; i++) {
    const u = i / 72;
    const ripple = .04 * sin(i * .47 + t * 5.5) + .029 * sin(i * .81 - t * 4);
    const y = depth * (1.18 - .46 * u + ripple) * min(1, 6 * Math.sqrt(u * (1 - u)));
    surface.lineTo(length * u, spine(u) * thick - y);
  }
  surface.lineTo(length, spine(1) * thick);
  const water = new Path2D(surface);
  water.quadraticCurveTo(length * .5, -thick * .32, 0, spine(0) * thick);
  c.fillStyle = gradient(c, -depth, ['#083f71ea', '#208fc19c', '#8adbf760', '#b6efffa6']);
  c.fill(water);
  c.strokeStyle = warning ? '#fff0bb' : '#c7f5ff';
  c.lineWidth = max(1.5, length * .004);
  c.stroke(surface);
  c.clip(water);
  c.translate(0, 3.5);
  c.strokeStyle = '#257799d6';
  c.lineWidth = 2;
  c.stroke(surface);
  for (let i = 1; i <= 64; i++) {
    const k = (random(i + 27) + t * (.21 + .08 * sin(i))) % 1;
    const r = 1 + random(i) * length / 210;
    const x = random(i + 63) * length + r * sin(k * PI * 3);
    const y = spine(x / length) * thick - k * depth * 1.28;
    dot(c, x, y, r, '#cffbff59');
    dot(c, x - r * .3, y - r * .3, r * .47, '#effdffbb');
  }
  c.restore();
}

function star(c, x, y, r) {
  c.beginPath();
  for (let j = 0; j < 8; j++) {
    const d = j % 2 ? r * .24 : r;
    c.lineTo(x + cos(j * PI / 4) * d, y + sin(j * PI / 4) * d);
  }
  c.closePath();
  c.fillStyle = '#fff3ab';
  c.fill();
}

function rider(c, img, size, frame, x, y, tilt = 0) {
  const cell = img.height;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.fillStyle = '#09071194';
  c.beginPath();
  c.ellipse(0, 0, size * .36, size * .06, 0, 0, PI * 2);
  c.fill();
  c.drawImage(img, cell * frame, 0, cell, cell, -size * .49, -size * .77, size, size);
  c.restore();
}

function flood(c, l, u) {
  const span = sin(PI * u);
  c.save();
  c.translate(0, -l * .09 * (1 - u));
  c.globalAlpha = clamp((1 - u) * 2.3);
  c.fillStyle = gradient(c, l * .23, ['#bbf7ffb0', '#2992d6aa', '#85dbff30']);
  c.strokeStyle = '#c7edffcb';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, -5);
  for (let i = 1; i <= 70; i++) {
    const depth = l * (.18 * span + .12 * u) * (.35 + .65 * random(i)) + 8;
    c.quadraticCurveTo(l * (i - .65) / 70, depth, l * i / 70, depth * .76);
  }
  c.lineTo(l, 0);
  c.fill();
  c.stroke();
  c.restore();
}

function splash(c, l, u, intensity) {
  c.save();
  c.globalAlpha = 1 - u;
  for (let i = 1; i < 95 * intensity; i++) {
    const x = (random(i * 2) - u * .11) * l, r = 1 + random(i * 3) * l * .007;
    const y = l * (.32 * u * u - u * .59 * random(i) - .025);
    dot(c, x, y, r, '#74c6e8ba');
    dot(c, x - r * .15, y + r * .24, r * .53, '#e9ffffcb');
  }
  c.restore();
}

function landing(c, art, shape, bug, i, elapsed, size, reduced) {
  const { pier, shelf, mirror } = shape;
  const age = elapsed - bug.landedAt;
  const u = reduced ? 1 : clamp(age / .48);
  const x = pier + mirror * (.698 - i * .14) * (1 - (1 - u) ** 2);
  const y = shelf - sin(u * PI) * size * 1.23;
  const landedSize = mix(size, min(size, mirror * .16), u);
  const frame = u < .25 || (!reduced && age > .42 && age < .62) ? 4 : u < 1 ? 5 : 0;
  rider(c, art.ladybug, landedSize, frame, x, y);
  if (!reduced && age < .98) {
    const pop = clamp((age - .3) / .68);
    for (let j = 0; j < 6; j++) {
      const a = (j - .5) * PI / 4;
      const r = landedSize * (pop + .28);
      star(c, x - cos(a) * r, y - landedSize * .4 - sin(a) * r, 9 * sin(pop * PI));
    }
  }
}

export class Glass {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.road = document.createElement('canvas');
    this.trail = [];
    this.drops = Array.from({ length: 360 }, (_, i) => ({
      x: random(i + 7), y: random(i + 401), speed: 380 + random(i + 250) * 410, length: 6 + random(i) * 24,
    }));
  }

  resize(title, shift) {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    const { w, h } = this;
    const dpr = min(2, devicePixelRatio, Math.sqrt(2600000 / (w * h)));
    this.canvas.width = this.road.width = Math.round(w * dpr);
    this.canvas.height = this.road.height = Math.round(h * dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = this.road.getContext('2d', { alpha: false });
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.shape = layout(w, h, title);
    road(bg, this.art, shift.scene, w, h, title, this.shape.tall, this.shape.top);
    this.trail.length = 0;
    this.spray = null;
  }

  wipe(c, pose, time, length, scene) {
    const { x, y, angle } = pose;
    const tipX = x + cos(angle) * length, tipY = y + sin(angle) * length;
    const previous = this.trail.at(-1);
    if (!previous || hypot(x - previous.x, tipX - previous.tipX) > 1.5) {
      this.trail.push({ x, y, tipX, tipY, time });
    }
    while (this.trail.length && time - this.trail[0].time > 3.1) this.trail.shift();
    if (this.trail.length < 2) return;
    c.save();
    c.beginPath();
    for (const p of this.trail) c.lineTo(p.x, p.y);
    for (let i = this.trail.length - 1; i >= 0; i--) c.lineTo(this.trail[i].tipX, this.trail[i].tipY);
    c.closePath();
    c.clip();
    c.globalAlpha = .84 * clamp(1 - (time - this.trail.at(-1).time) / 3.1);
    cover(c, this.art[scene], this.w, this.h);
    c.restore();
  }

  paint(run, title, elapsed, reduced) {
    const { c, w, h, art, shape } = this;
    const { mirror, shelf, pier, length: l, field } = shape;
    const { x, y, angle } = title ? shape : shape.pose(run.position);
    const t = reduced ? 0 : elapsed;
    const size = l * (title ? .187 : .116);
    const thick = min(l * .103, title ? h * .095 : field * .18);
    const pivotX = x + l * .5 * cos(angle), pivotY = y + l * .5 * sin(angle);
    c.drawImage(this.road, 0, 0, w, h);
    if (!title) this.wipe(c, { x, y, angle }, elapsed, l, run.shift.scene);
    const density = (55 + w * h / 13000) * run.shift.fill * 5.2;
    if (!reduced) rain(c, this.drops, w, h, t, run.wind, min(350, density * (1 + run.wind * 1.5)));
    const mh = mirror * art.mirror.height / art.mirror.width;
    c.drawImage(art.mirror, pier - .032 * mirror, shelf - .923 * mh, mirror, mh);
    if (!title && !run.docked && !run.result) {
      c.save();
      c.translate(pier, shelf);
      const unit = max(6, mirror * .031);
      for (let i = 1; i <= 3; i++) {
        c.globalAlpha = .68 + .29 * sin(t * 5 + i);
        c.translate(-unit * 1.37, 0);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(-unit * .66, -unit * .77);
        c.lineTo(0, 0);
        c.lineTo(-unit * .66, unit * .77);
        c.lineWidth = unit * .77;
        c.strokeStyle = '#132037';
        c.stroke();
        c.lineWidth = unit * .46;
        c.strokeStyle = '#ffdc66';
        c.stroke();
      }
      c.restore();
    }
    arm(c, w, h, pivotX, pivotY + thick * .12, thick * .65);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.translate(0, -thick * .39);
    const u = 1 - run.wash / washDuration;
    const height = title ? l * .054 : min(l * .155, field * .27) * (run.wash ? (1 - u) ** 4 : run.water);
    pool(c, l, thick, height, t, run.warning);
    c.drawImage(art.rubber, 0, 0, l, thick);
    if (run.dry || title) {
      const line = c.createLinearGradient(0, 0, l, 0);
      line.addColorStop(0, '#fffcd11a');
      line.addColorStop(.3, '#ffdc5a');
      line.addColorStop(.7, '#fffbb8');
      line.addColorStop(1, '#ffcd39');
      c.strokeStyle = line;
      c.lineWidth = max(1.3, thick * .045);
      c.beginPath();
      c.moveTo(l * .02, thick * .34);
      c.quadraticCurveTo(l * .5, -thick * .38, l * .988, thick * .43);
      c.stroke();
    }
    if (run.wash) flood(c, l, reduced ? .55 : u);
    if (!reduced && this.spray && elapsed - this.spray.time < .65) {
      splash(c, l, (elapsed - this.spray.time) / .65, this.spray.strength);
    }
    run.bugs.forEach((bug, i) => {
      if (bug.landedAt !== null) return;
      const p = title ? .861 - i * .177 + sin(t * 1.28 + i) * .009 : .04 + .933 * bug.progress;
      const frame = !reduced && (run.dry || title) ? Math.floor((title ? 4 : 14) * t + i) % 4 : 0;
      const offset = run.wash && !reduced ? sin(u * PI) * size * (1 + i * .13) : 0;
      const tilt = run.wash && !reduced ? sin(u * PI) * -.58 : 3.24 * (p - .47) * thick / l;
      const feet = thick * (.026 + spine(p));
      rider(c, art.ladybug, size, frame, p * l, feet + offset, tilt);
    });
    c.restore();
    run.bugs.forEach((bug, i) => {
      if (bug.landedAt !== null) landing(c, art, shape, bug, i, elapsed, size, reduced);
    });
  }
}
