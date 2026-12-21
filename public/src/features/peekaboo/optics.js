import { clamp, height, project, smooth } from './flight.js';

const tau = Math.PI * 2;
const mono = '"Martian Mono", monospace';

export async function loadArt() {
  const names = ['sky', 'planet', 'wing', 'lander', 'terrain', 'pad', 'nadir', 'survey'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fill();
}

function light(c, x, y, r, color, strength = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(.24, color + '65');
  g.addColorStop(1, color + '00');
  c.save();
  c.globalAlpha *= strength;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

function spark(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * .08, -r * .09, r, 0);
  c.quadraticCurveTo(r * .08, r * .09, 0, r);
  c.quadraticCurveTo(-r * .08, r * .09, -r, 0);
  c.quadraticCurveTo(-r * .08, -r * .09, 0, -r);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function ring(c, x, y, rx, ry, color, width, start = 0, end = tau) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, start, end);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function center(c, image, x, y, width, h = width * image.height / image.width) {
  c.drawImage(image, x - width / 2, y - h / 2, width, h);
}

function plume(c, x, y, width, length, t) {
  c.save();
  c.translate(x, y);
  c.scale(width, length * (.95 + .05 * Math.sin(t * 43)));
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(0, 0, 0, 1);
  g.addColorStop(0, '#fffad3');
  g.addColorStop(.21, '#ff9f56');
  g.addColorStop(.65, '#ff55197e');
  g.addColorStop(1, '#ff391000');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-.31, 0);
  c.quadraticCurveTo(-.58, .23, 0, 1);
  c.quadraticCurveTo(.58, .23, .31, 0);
  c.fill();
  light(c, 0, .18, .85, '#ff6323', .63);
  light(c, 0, .06, .4, '#ffffd6');
  for (let j = 0; j < 7; j++) {
    const u = (t * 2.1 + j * .197) % 1;
    ellipse(c, Math.sin(j * 97) * (.18 + .31 * u), u, .011, .046, '#ffe7aab0');
  }
  c.restore();
}

function ship(c, art, x, feet, width, bank, fire, time) {
  const h = width * art.lander.height / art.lander.width;
  c.save();
  c.translate(x, feet - h / 2);
  c.rotate(bank);
  if (fire) plume(c, 0, .355 * h, width * .28, width * fire, time);
  center(c, art.lander, 0, 0, width);
  if (fire) light(c, 0, .36 * h, width * .16, '#ffac5b', .58);
  c.restore();
}

function platform(c, image, x, y, width, time, overhead = false) {
  const ry = overhead ? .48 : .19;
  ellipse(c, x + width * .047, y + width * .095, width * .5, width * ry, '#260e1799');
  center(c, image, x, y, width);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const angle = time * 1.4 + i * Math.PI / 2;
    const px = x + width * .405 * Math.cos(angle);
    const py = y + width * (ry * .8 * Math.sin(angle) - (overhead ? 0 : .035));
    light(c, px, py, width * .09, '#4bffdc', .56);
    ellipse(c, px, py, Math.max(1.2, width * .009), Math.max(1, width * .007), '#dbfff7');
  }
  c.restore();
}

function atmosphere(c, art, x, y, r, rotation, time) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  const glow = c.createRadialGradient(0, 0, r * .88, 0, 0, r * 1.2);
  glow.addColorStop(0, '#7ae4ff99');
  glow.addColorStop(.35, '#5ccaff33');
  glow.addColorStop(1, '#3a87be00');
  c.fillStyle = glow;
  c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
  center(c, art.planet, 0, 0, r * 2.23);
  c.translate(-r * .707, -r * .707);
  c.rotate(-rotation);
  c.globalCompositeOperation = 'lighter';
  light(c, 0, 0, r * .61, '#ff9844', .67);
  light(c, 0, 0, r * .18, '#fff1a6', .78);
  c.scale(1, .026);
  light(c, 0, 0, r * (.78 + Math.sin(time) * .04), '#ffd6a0', .8);
  c.restore();
}

function orbit(c, x, y, r, time, front) {
  c.save();
  c.translate(x, y);
  c.rotate(-.36);
  c.scale(r / 200, r / 200);
  const start = front ? 0 : Math.PI;
  for (let i = 0; i < 3; i++) {
    ring(c, 0, 0, 296 + i * 7, 80 + i * 3, ['#ffd39487', '#ffe7b738', '#fff2c694'][i],
      i === 1 ? 2 : .7, start, start + Math.PI);
  }
  for (let i = 0; i < 240; i++) {
    const a = (i * 2.41 + time * .043) % tau;
    if ((a < Math.PI) !== front) continue;
    const d = 1 + .049 * Math.sin(i * 83);
    const px = 300 * Math.cos(a) * d;
    const py = 82 * Math.sin(a) * d;
    if (i % 39 === 0) {
      light(c, px, py, 12, '#ff9140', .54);
      spark(c, px, py, 6, '#fff6c1');
    } else {
      ellipse(c, px, py, .45 + (i % 4) * .23, .65, '#ffe6accc');
    }
  }
  c.restore();
}

function reticle(c, x, y, r, color, time) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = '#09242d80';
  c.lineWidth = 2.8;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.stroke();
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    ring(c, 0, 0, r, r, color, 1.6, .1, Math.PI / 2 - .1);
    c.fillStyle = color;
    c.fillRect(r - 5, -.8, 11, 1.6);
  }
  c.rotate(time * .18);
  c.setLineDash([2, 9]);
  ring(c, 0, 0, r * 1.22, r * 1.22, color, .85);
  c.restore();
}

function scatter(c, x, y, r, age, materialize) {
  if (age > 1 || age < 0) return;
  c.save();
  c.globalAlpha *= Math.sin(age * Math.PI) ** .6;
  c.globalCompositeOperation = 'lighter';
  const distance = materialize ? 1 - age : age;
  for (let j = 0; j < 112; j++) {
    const a = j * 9.712 + distance * .23;
    const d = r * (.36 + .64 * Math.abs(Math.cos(j * 47))) * (.96 + .38 * distance);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d - distance * r * .23;
    spark(c, px, py, 1 + (j % 11) * .46, j % 3 ? '#9ff8f8' : '#ffd392');
    if (!(j % 8)) light(c, px, py, 16, '#56ebe9', .33);
  }
  c.restore();
}

function dust(c, x, y, width, t, power) {
  if (power <= 0) return;
  c.save();
  for (let i = 0; i < 30; i++) {
    const age = (t * .73 + i * .381) % 1;
    const dx = (age * .88 + .14) * width * (i % 2 ? -1 : 1);
    const dy = -age * age * (.22 + .19 * Math.sin(i * 34)) * width;
    c.globalAlpha = (1 - age) * .42 * power;
    light(c, x + dx, y + dy, width * (.08 + .25 * age), '#ffca93');
  }
  c.restore();
}

function cover(c, art, w, h, t, mx, my) {
  const tall = w / h < .86;
  const r = tall ? Math.min(.31 * w, .128 * h) : Math.min(w * .191, h * .283);
  const x = (tall ? .464 : .261) * w + mx * r * .045;
  const y = (tall ? .482 : .398) * h + my * r * .035 + Math.sin(t * .53) * r * .009;
  orbit(c, x, y, r, t, false);
  atmosphere(c, art, x, y, r, Math.sin(t * .12) * .045, t);
  orbit(c, x, y, r, t, true);
  const shipSize = r * .55;
  const shipX = x + r * ((tall ? 1.04 : .83) + .03 * Math.sin(t * .7));
  const shipY = y + r * ((tall ? .57 : .81) + .043 * Math.cos(t * 1.36));
  ship(c, art, shipX, shipY, shipSize, .23 + .045 * Math.sin(t * .9), .55, t);
}

function sight(c, flight, w, h, t) {
  const x = w * flight.eye.x;
  const y = h * flight.eye.y;
  const size = Math.min(w, h);
  const r = Math.max(15, size * .035);
  const color = flight.hidden ? '#ffb785' : '#fff8d9';
  const lens = c.createLinearGradient(x, y, w / 2, h * .84);
  lens.addColorStop(0, color + '30');
  lens.addColorStop(.85, color + '00');
  c.fillStyle = lens;
  c.beginPath();
  c.moveTo(x - r, y);
  c.lineTo(x + r, y);
  c.lineTo(w / 2, h * .84);
  c.fill();
  reticle(c, x, y, r, color, t);
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(-.57 * r, 0);
  c.quadraticCurveTo(0, -.7 * r, .57 * r, 0);
  c.quadraticCurveTo(0, .7 * r, -.57 * r, 0);
  c.fillStyle = '#041b2baf';
  c.fill();
  c.lineWidth = 1.8;
  c.strokeStyle = color;
  c.stroke();
  ellipse(c, 0, 0, r * .155, r * .155, color);
  c.restore();
}

function windowView(c, art, flight, view, display) {
  const { w, h, t, solid, pad, reduced, sinceEnd } = display;
  const { globeX, globeY, radius, ground, padX, padY, padWidth, x } = view;
  const size = Math.min(w, h);
  if (solid > 0) {
    c.save();
    if (ground < 1) {
      c.globalAlpha = solid;
      atmosphere(c, art, globeX, globeY, radius, flight.bank * -.3 + flight.elapsed * .014, t);
    }
    if (ground > 0) {
      c.globalAlpha = solid * ground;
      const width = Math.max(w * 1.29, h * 2.45) * (.92 + .26 * view.approach);
      const terrainHeight = width * art.terrain.height / art.terrain.width;
      c.save();
      c.translate(x, padY);
      c.rotate(-flight.bank * .27);
      // Near ridges slide faster than the stars as the lander banks.
      c.drawImage(art.terrain, -width * .52 - width * flight.x * .003,
        -terrainHeight * .579, width, terrainHeight);
      c.restore();
      if (ground < 1) {
        const haze = Math.sin(ground * Math.PI);
        c.globalAlpha = solid * haze;
        const air = c.createLinearGradient(0, 0, 0, h);
        air.addColorStop(0, '#12668490');
        air.addColorStop(.47, '#ffdfb8cf');
        air.addColorStop(1, '#ff987945');
        c.fillStyle = air;
        c.fillRect(0, 0, w, h);
      }
      if (!reduced && flight.burning) {
        const power = smooth(19, 1, flight.altitude);
        light(c, x, padY + size * .14, size * .38, '#ff7f28', .42 * power);
        dust(c, x, padY + padWidth * .19, padWidth, t, power);
      }
    }
    c.restore();
  }
  if (pad > 0) {
    c.save();
    c.globalAlpha = pad;
    platform(c, art.pad, padX, padY, padWidth, t);
    const beacon = (1 - ground) * .86;
    if (beacon > 0) {
      const g = c.createLinearGradient(0, padY - size * .12, 0, padY);
      g.addColorStop(0, '#62fddf00');
      g.addColorStop(1, '#87fff3cb');
      c.globalAlpha *= beacon;
      c.fillStyle = g;
      c.fillRect(padX - 1.6, padY - size * .12, 3.2, size * .12);
      light(c, padX, padY, size * .08, '#00ffd9', .6);
      spark(c, padX, padY - padWidth * .08, size * .023, '#edfffa');
    }
    c.restore();
  }
  if (!reduced) {
    const blink = display.blink;
    const small = blink.what === 'pad';
    scatter(c, small ? padX : globeX, small ? padY : globeY,
      small ? padWidth * .57 : Math.min(radius, size * .39), blink.age, blink.returning);
    if (flight.phase === 'landed') scatter(c, padX, padY, size * .24, sinceEnd * .68, false);
  }
  if (flight.active && !flight.eye.mirror) sight(c, flight, w, h, t);
}

// The left mirror sees a low, outboard view. The right uses a folded pair
// of mirrors looking down; two reflections preserve the steering direction.
function profile(c, art, flight, display) {
  const { t, pad, solid, sinceEnd } = display;
  const demo = !flight;
  const near = demo ? .15 : 1 - flight.altitude / height;
  const s = demo ? 235 : 123 + 92 * near;
  const off = demo ? -2 : flight.offset;
  const px = clamp(off * 12, -260, 260);
  const berth = demo ? 154 : 157;
  const groundY = berth + s * .04;
  const d = demo ? 165 + 19 * Math.sin(t * 1.5) : (1 - near) * 246;
  const drop = flight?.phase === 'vanished' ? Math.min(400, sinceEnd ** 2 * 480) : 0;
  const feet = groundY - d + drop;
  c.save();
  c.scale(-1, 1);
  center(c, art.sky, -40 + t % 50, 0, 1600);
  c.restore();
  if (solid > 0) {
    c.save();
    c.globalAlpha *= solid;
    const wide = 1240 + near * 210;
    c.drawImage(art.terrain, -wide * .49 - px * .27, berth - wide * .32, wide, wide * .55);
    c.restore();
  }
  if (pad > 0) {
    c.save();
    c.globalAlpha *= pad;
    platform(c, art.pad, -px * .39, berth, s * 1.53, t);
    c.restore();
  }
  const sx = px * .61;
  if (solid > 0) {
    ellipse(c, sx + d * .35, groundY, s * .43, s * .08, 'rgba(23,12,25,' + (near * .75 * solid) + ')');
  }
  const fire = demo ? .7 : flight.burning ? .97 : flight.phase === 'orbit' ? .42 : 0;
  if (fire && solid > 0 && !display.reduced) {
    dust(c, sx, berth + 12, s * 1.2, t, smooth(.68, 1, near) * solid);
  }
  let bank = flight?.bank ?? -.09;
  if (flight?.phase === 'crashed') bank += Math.min(1, sinceEnd * 3) * .69;
  if (flight?.phase === 'landed') bank *= Math.max(0, 1 - sinceEnd * 3);
  ship(c, art, sx, feet, s, bank, Math.min(fire, d / s + .22), t);
}

function periscope(c, art, flight, display) {
  const { solid, pad, t } = display;
  const descent = flight ? 1 - flight.altitude / height : .5;
  const scale = flight ? 12 + descent * 6 : 22;
  const x = flight ? -flight.offset * scale : 12 * Math.sin(t);
  const y = flight ? 0 : 17 * Math.cos(t * .6);
  const inRange = flight?.aligned && flight.steady && !flight.hidden;
  center(c, art.sky, 0, 0, 940);
  if (solid > 0) {
    c.save();
    c.globalAlpha *= solid;
    center(c, art.survey, flight ? -flight.x * scale : x, y, 1600 * scale / 11);
    c.restore();
  }
  if (pad > 0) {
    c.save();
    c.globalAlpha *= pad;
    platform(c, art.nadir, x, y, 11 * scale, t, true);
    c.restore();
  }
  const r = flight ? scale * 3.5 : 68;
  const color = inRange ? '#8dffde' : '#ffffdf';
  c.save();
  c.shadowColor = '#081727';
  c.shadowBlur = 3;
  c.fillStyle = color;
  c.lineWidth = 3;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(-460, 0);
  c.lineTo(-r - 9, 0);
  c.moveTo(460, 0);
  c.lineTo(r + 9, 0);
  c.moveTo(0, -260);
  c.lineTo(0, -r - 9);
  c.moveTo(0, 260);
  c.lineTo(0, r + 9);
  c.stroke();
  for (let i = -6; i <= 6; i++) {
    if (i) c.fillRect(i * 58, -8, 1.7, 16);
  }
  ring(c, 0, 0, r, r, color, 5);
  ellipse(c, 0, 0, 7, 7, color);
  c.restore();
  if (inRange) light(c, 0, 0, 140, '#36ffd3', .21);
  if (Math.abs(x) > 350 && pad > 0) {
    c.save();
    c.scale(Math.sign(x), 1);
    c.fillStyle = '#fff5cf';
    c.beginPath();
    c.moveTo(380, 0);
    c.lineTo(326, -30);
    c.lineTo(326, 30);
    c.fill();
    c.restore();
  }
}

export function mirrors(w, h, home) {
  const tall = w / h < .86;
  const width = tall ? Math.min(w * .47, h * (home ? .322 : .37)) :
    home ? Math.min(w * .259, h * .449) : Math.min(w * .303, h * .545);
  const y = h * (tall ? (home ? .682 : .612) : (home ? .735 : .48));
  return [-1, 1].map(side => ({
    x: w * .5 + side * (w * (tall ? .247 : .482) - (tall ? 0 : width * .5)),
    y, width, side, angle: -side * (tall ? .05 : .074),
  }));
}

function arm(c, x, y, side, w, h) {
  c.save();
  c.translate(x, y);
  c.scale(side, 1);
  const g = c.createLinearGradient(0, -h, 0, h);
  ['#322723', '#faf2d3', '#a3713f', '#423225', '#1f1e20', '#bb9660', '#221713']
    .forEach((color, i) => g.addColorStop(i / 6, color));
  c.fillStyle = g;
  c.fillRect(-h, -h, w, h * 2);
  c.restore();
}

function wing(c, art, flight, display, box) {
  const { t, w, reduced } = display;
  const { x, y, width, angle, side } = box;
  const active = flight?.active && flight.eye.mirror === side;
  const size = width / 1056;
  c.save();
  c.translate(x, y);
  c.rotate(angle + (reduced ? 0 : (flight?.bank || 0) * .048));
  c.scale(size, size);
  arm(c, side * 595, 407, side, w / size, 59);
  if (active) light(c, 0, 0, 770, '#73f6d1', .35);
  c.save();
  // Paint past the glass edge. The bezel's alpha cuts the exact aperture.
  c.beginPath();
  c.roundRect(-450, -268, 900, 536, 170);
  c.clip();
  c.fillStyle = '#06131d';
  c.fillRect(-450, -270, 900, 540);
  if (side === -1) profile(c, art, flight, display);
  else periscope(c, art, flight, display);
  const glare = c.createLinearGradient(-360, -240, 305, 185);
  const gleam = .16 + .06 * Math.sin(t * .6 + side);
  glare.addColorStop(0, '#efffff6b');
  glare.addColorStop(gleam, '#d0ffff25');
  glare.addColorStop(gleam + .009, '#adfaff03');
  glare.addColorStop(.77, '#003a4705');
  glare.addColorStop(1, '#00bbef33');
  c.fillStyle = glare;
  c.fillRect(-450, -270, 900, 540);
  c.scale(1, .59);
  const glass = c.createRadialGradient(0, 0, 270, 0, 0, 510);
  glass.addColorStop(0, '#00152200');
  glass.addColorStop(.64, '#06233535');
  glass.addColorStop(1, '#020c1bbb');
  c.fillStyle = glass;
  c.fillRect(-480, -480, 960, 960);
  c.restore();
  c.save();
  c.scale(side, 1);
  c.drawImage(art.wing, -592, -383, 1200, 896);
  c.restore();
  c.fillStyle = '#372d22';
  c.font = '650 ' + clamp(10.5 / size, 22, 34) + 'px ' + mono;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(side < 0 ? 'SIDE' : 'DOWN', -143, 303);
  c.fillText('VIEW', 143, 303);
  if (active) {
    light(c, 0, -306, 48, '#6effd9');
    ellipse(c, 0, -306, 10, 10, '#b4ffe2');
  }
  light(c, -298 + 119 * Math.sin(t * .48), -240, 56, '#ffdc8c', .36);
  c.restore();
}

export class Optics {
  constructor(canvas, art, reduced) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.reduced = reduced;
    this.mx = this.my = this.t = 0;
    this.reset();
  }

  reset() {
    this.solid = this.pad = 1;
    this.hidden = '';
    this.blink = { age: 2 };
    this.sinceEnd = 0;
  }

  resize(w, h, home) {
    this.w = w;
    this.h = h;
    this.boxes = mirrors(w, h, home);
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(2900000 / (w * h)));
    const cw = Math.round(w * ratio);
    const ch = Math.round(h * ratio);
    if (cw !== this.canvas.width || ch !== this.canvas.height) {
      this.canvas.width = cw;
      this.canvas.height = ch;
      this.c.setTransform(cw / w, 0, 0, ch / h, 0, 0);
    }
  }

  render(dt, flight) {
    const { c, art, w, h, reduced } = this;
    if (!reduced) this.t += dt;
    const hidden = flight?.hidden || '';
    if (hidden !== this.hidden) {
      this.blink = { age: 0, what: hidden || this.hidden, returning: !hidden };
      this.hidden = hidden;
    }
    this.blink.age += dt * 1.42;
    const fade = reduced ? 1 : dt * 5.6;
    this.solid = clamp(this.solid + (hidden === 'planet' ? -fade : fade), 0, 1);
    this.pad = clamp(this.pad + (hidden ? -fade : fade), 0, 1);
    if (flight && !flight.active) this.sinceEnd += dt;
    const t = this.t;
    const x = reduced ? 0 : flight ? flight.eye.x - .5 : this.mx;
    const y = reduced ? 0 : flight ? flight.eye.y - .5 : this.my;
    const sky = Math.max(w, h * art.sky.width / art.sky.height) * 1.08;
    center(c, art.sky, w / 2 - x * 24 + 5 * Math.sin(t * .17), h / 2 - y * 15, sky);
    if (!reduced) {
      for (let j = 0; j < 32; j++) {
        const px = ((j * 1.7563) % 1) * w - x * 44;
        const py = ((j * 2.2376) % 1) * h - y * 33;
        spark(c, px, py, 2.6 + 2 * Math.sin(t * 1.1 + j), '#fff6dbd1');
      }
    }
    if (flight) windowView(c, art, flight, project(flight, w, h), this);
    else cover(c, art, w, h, t, x, y);

    const shade = c.createLinearGradient(0, h * .67, 0, h);
    shade.addColorStop(0, '#03131b00');
    shade.addColorStop(.74, '#04141ecf');
    shade.addColorStop(1, '#030f18');
    c.fillStyle = shade;
    c.fillRect(0, h * .67, w, h * .33);
    for (const box of this.boxes) wing(c, art, flight, this, box);
    if (!reduced && this.sinceEnd && this.sinceEnd < .45 && flight?.phase === 'crashed') {
      light(c, w / 2, h * .6, w * .66, '#ff7c29', (.45 - this.sinceEnd) * 1.5);
    }
  }
}
