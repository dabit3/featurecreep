import { clamp, target } from './recital.js';

const tau = 2 * Math.PI;
const brass = ['#512909', '#ffe6a1', '#c9863e', '#613111', '#efb954'];
const feet = [[528, 597], [644, 707], [1235, 599]];

export async function loadArt() {
  const names = ['luna', 'wheel', 'grand', 'soloist', 'leap', 'bench',
    'squirrel', 'squirrel-tail', 'squirrel-happy', 'squirrel-tense'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function linear(c, y, height, colors) {
  const g = c.createLinearGradient(0, y, 0, y + height);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function glow(c, x, y, r, color, flat = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function shine(c, x, y, r, color) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + .73 * r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - .73 * r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = color;
  c.fill();
}

function rope(c, x, y, u, v, width, phase) {
  const length = Math.hypot(u - x, v - y);
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(v - y, u - x));
  c.scale(width, width);
  c.fillStyle = '#150e0b';
  c.fillRect(-.04, -.61, length / width + .08, 1.23);
  c.fillStyle = linear(c, -.5, 1, ['#773c16', '#ffe5a1', '#e2ac61', '#86512a', '#40200e']);
  c.fillRect(0, -.5, length / width, 1);
  const fibers = new Path2D();
  for (let i = phase % .76; i < length / width; i += .76) {
    fibers.moveTo(i, -.5);
    fibers.lineTo(i + .55, .5);
  }
  c.strokeStyle = '#4e2a11c9';
  c.lineWidth = .17;
  c.stroke(fibers);
  c.translate(.14, 0);
  c.strokeStyle = '#fff0bfaa';
  c.lineWidth = .09;
  c.stroke(fibers);
  c.restore();
}

function eyelet(c, x, y, size) {
  disk(c, x, y + size * .2, size * 1.16, '#190f07');
  disk(c, x, y, size, linear(c, y - size, size * 2, brass));
  disk(c, x, y, size * .63, '#341904');
  disk(c, x, y, size * .43, linear(c, y - size * .48, size * .96, brass));
}

function pulley(c, wheel, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  const rod = r * .105;
  c.fillStyle = '#372011';
  c.fillRect(-rod, -y, 2 * rod, y);
  c.fillStyle = '#d09048';
  c.fillRect(-rod, -y, .48 * rod, y);
  c.fillStyle = linear(c, -r * 1.52, .3 * r, brass);
  c.fillRect(-rod * 2.3, -1.52 * r, rod * 4.6, .3 * r);
  c.save();
  c.rotate(angle);
  c.drawImage(wheel, -r, -r, r * 2, r * 2);
  c.restore();
  disk(c, 0, 0, .1 * r, linear(c, -.11 * r, r * .22, brass));
  c.restore();
}

function rig(c, art, layout, game, phase, control, still) {
  const { winch, line, hub, moonX, scale, guide } = layout;
  const r = hub * .6;
  const turn = still ? 0 : game.turn;
  const end = moonX - r;
  const sag = (control < 0 ? .34 : .07) * hub * (1 - Math.min(1, game.strain));
  let x = winch, y = line;
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    const u = winch + t * (end - winch);
    const v = line + (guide - line) * t + sag * 4 * t * (1 - t);
    rope(c, x, y, u, v, scale, -turn * 3 - (x - winch) / scale);
    x = u;
    y = v;
  }
  pulley(c, art.wheel, end, guide + r, r, -turn * hub / r);
  pulley(c, art.wheel, winch, line + hub, hub, -turn);

  const factor = hub / 128;
  c.save();
  c.translate(winch - 403 * factor, line - 275 * factor);
  c.scale(factor, factor);
  c.fillStyle = '#251713';
  c.fillRect(90, 420, 220, 28);
  c.fillStyle = linear(c, 420, 28, brass);
  c.fillRect(88, 421, 224, 24);
  disk(c, 280, 433, 8, '#47250f');
  disk(c, 120, 433, 8, '#47250f');
  const working = control && !game.result;
  const bob = still ? 0 : Math.sin(phase * (working ? 14 : 3));
  c.translate(250, 423);
  c.rotate(bob * (working ? .04 : .011) - control * .032);
  c.translate(-250, -423);
  c.save();
  c.translate(132, 342);
  c.rotate(still ? 0 : Math.sin(phase * 3.8) * .13 + bob * .064);
  c.drawImage(art['squirrel-tail'], -132, -342);
  c.restore();
  const pose = game.result === 'win' ? 'squirrel-happy' :
    working || game.strain > .6 ? 'squirrel-tense' : 'squirrel';
  c.drawImage(art[pose], 0, 0);
  c.restore();
}

function light(c, layout, x, y, radius, win, phase) {
  const { w, h, tall } = layout;
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, x, y, radius * 2.1, '#7ac6ff68');
  glow(c, x, y, radius * 1.36, '#a1ddff80');
  const length = h * .97 - y;
  c.globalAlpha = .27 + win * .73;
  for (let i = 0; i < 5; i++) {
    const start = x + (i - 2) * radius * .41;
    const end = start - w * (tall ? .21 : .14) + (i - 2) * .059 * w;
    const g = c.createLinearGradient(x, y, x, y + length);
    g.addColorStop(0, '#bfdfff23');
    g.addColorStop(.55, '#a7d4ff36');
    g.addColorStop(1, '#8ec7ff00');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(start, y);
    c.lineTo(start + .38 * radius, y);
    c.lineTo(end + .04 * w, y + length);
    c.lineTo(end - .019 * w, y + length);
    c.fill();
  }
  glow(c, x - w * .08, h * .90, w * .27, '#8fcbffa0', .13);
  if (win) {
    c.globalAlpha = win;
    glow(c, x - w * .04, h * .87, radius * 1.65, '#dcecff90', .37);
    for (let i = 0; i < 22; i++) {
      const offset = i * .618 % 1;
      glow(c, x - w * offset * .12 + Math.cos(i * 53) * radius * .72,
        h * (.802 + offset * .18), radius * (.2 + i % 4 * .14), '#ccebff55', .058);
    }
  }
  const candles = tall ? [[.155, .673], [.108, .72], [.497, .749]] :
    [[.137, .572], [.059, .868], [.544, .793], [.867, .787]];
  c.globalAlpha = .5 + .07 * Math.sin(phase * 9) + .04 * Math.cos(phase * 13);
  for (const [u, v] of candles) glow(c, u * w, v * h, radius * 1.5, '#ffa6417a');
  c.restore();
}

function moon(c, art, layout, game, win, phase) {
  const { moonX: x, guide, hub, scale, radius, goal, travel } = layout;
  const y = goal + (target - game.height) * travel * (1 - win);
  const r = radius * (1 + win * .19);
  const ring = radius + game.piece.tolerance * travel;
  light(c, layout, x, y, r, win, phase);

  // The gap from the disc to the brass rim is the actual scoring tolerance.
  const color = game.aligned ? '#b7ffed' : '#ffdd8b';
  c.save();
  c.translate(x, goal);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.25, scale * .29);
  c.beginPath();
  c.arc(0, 0, ring, 0, tau);
  c.stroke();
  c.lineWidth *= .65;
  c.setLineDash([2, 4]);
  c.beginPath();
  c.arc(0, 0, ring + scale * .8, 0, tau);
  c.stroke();
  c.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8);
    shine(c, ring, 0, (i % 2 ? 1.8 : .93) * scale, color);
  }
  c.restore();

  const origin = guide + hub * .6;
  const top = Math.max(y - r - win * radius, origin);
  c.save();
  c.globalAlpha = 1 - win ** 2;
  rope(c, x, origin, x, top, scale, -game.turn * 3);
  eyelet(c, x, top - scale, scale * 1.28);
  c.fillStyle = linear(c, top - scale * .53, scale * 1.25, brass);
  c.fillRect(x - 1.32 * scale, top - .53 * scale, scale * 2.64, scale * 1.25);
  c.restore();
  if (win) glow(c, x, y, r * 2.94, 'rgba(194,226,255,' + win * .44 + ')');
  c.drawImage(art.luna, x - r, y - r, r * 2, r * 2);
  if (win) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = win;
    for (let i = 0; i < 45; i++) {
      const a = i * 17.4 + phase * .12;
      const d = r * (1 + (i % 11) * .16 * win);
      shine(c, x + Math.sin(a) * d, y + Math.cos(a) * d,
        scale * (1 + .56 * Math.sin(i + phase * 3.4)), '#ffedb9');
    }
    c.restore();
  }
}

function player(c, art, game, attack, still, keyboard, ceiling) {
  c.drawImage(art.bench, 200, 480, 180, 222);
  if (game.jump) {
    const t = game.jump / .67;
    const up = still ? .65 : Math.sin(t * Math.PI);
    c.save();
    const y = keyboard - 78 * up;
    const height = Math.min(460, y - ceiling);
    c.translate(456 + 36 * up, y);
    if (!still) c.rotate(.13 * Math.sin(t * tau));
    c.drawImage(art.leap, -height * .33, -height, height * .535, height);
    c.restore();
    return;
  }
  c.save();
  c.translate(316, 456);
  if (!still) c.rotate(.014 * Math.sin(game.time * 3) + attack * .038);
  c.translate(-316, -456);
  c.drawImage(art.soloist, 0, 0, 585, 454, 200, 110, 390, 303);
  c.restore();
  c.drawImage(art.soloist, 0, 440, 585, 469, 200, 403, 390, 313);
}

function grand(c, art, layout, game, playing, still) {
  const { px, py, sx, sy, winch, line, hub, scale } = layout;
  const offsets = game.clearances.map(height => height * (still ? 46 : 140));
  const tilt = (offsets[0] - offsets[2]) / 707;
  const depth = (offsets[0] - offsets[1] - tilt * 116) / 110;
  const attack = playing ? Math.exp(-7 * (game.time - game.note.at)) : 0;

  c.save();
  c.translate(px, py);
  c.scale(sx, sy);
  glow(c, 693, 621, 674, '#000000ca', .154);
  glow(c, 292, 685, 155, '#070302e6', .24);
  glow(c, 380, 737, 185, '#61132462', .26);
  feet.forEach(([x, y], i) => {
    glow(c, x, y + 2, 97, offsets[i] ? '#0105118c' : '#030406ed', .18);
    if (!offsets[i]) glow(c, x, y + 16, 17, '#eba4558b', 1.72);
    c.save();
    c.translate(x, y + 7);
    c.scale(1, .36);
    const color = offsets[i] ? '#ff885b' : '#9cffdf';
    glow(c, 0, 0, 56, color + 'aa');
    c.strokeStyle = color;
    c.lineWidth = Math.max(4, 2 / sx);
    c.beginPath();
    c.arc(0, 0, 32, 0, tau);
    c.stroke();
    c.restore();
  });
  c.save();
  c.translate(528, 597 - offsets[0]);
  c.transform(1, tilt, -tilt, 1 + depth, 0, 0);
  c.translate(-528, -597);
  c.drawImage(art.grand, 400, 50, 880, 664);
  const key = game.note.pitch - 56;
  for (let i = 0; i < 14; i++) {
    const y = game.jump && !still ? Math.sin(game.time * 37 + i * 5) * 7 : 0;
    if (game.jump || Math.abs(i - 7 - key / 5) < 1.4) {
      c.fillStyle = game.jump ? '#fff3c8' : 'rgba(255,223,143,' + attack + ')';
      c.beginPath();
      c.moveTo(424 + i * 9, 383 + i * 6 + y);
      c.lineTo(439 + i * 9, 381 + i * 6 + y);
      c.lineTo(448 + i * 9, 386 + i * 6 + y);
      c.lineTo(433 + i * 9, 389 + i * 6 + y);
      c.fill();
    }
  }
  c.restore();
  const keyboard = 418 - offsets[0] - tilt * 53 - depth * 179;
  const ceiling = (Math.max(36, layout.h * .092) - py) / sy;
  player(c, art, game, attack, still, keyboard, ceiling);
  c.restore();

  const x = winch - hub;
  const y = Math.max(line + hub * 1.47, py + (126 - offsets[2]) * sy);
  rope(c, x, line + hub, x, y, scale, game.turn * 3);
  for (const [a, b] of [[736, 392], [1175, 367]]) {
    const ax = px + (a - tilt * (b - 597)) * sx;
    const ay = py + (b - offsets[0] + tilt * (a - 528) + depth * (b - 597)) * sy;
    rope(c, x, y, ax, ay, scale * .7, 0);
    eyelet(c, ax, ay, scale * 1.42);
  }
  eyelet(c, x, y, scale * 1.57);
}

export class Stage {
  constructor(canvas, art, label, signal) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.art = art;
    this.label = label;
    this.signal = signal;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const tall = w < h * 1.24;
    this.canvas.parentElement.toggleAttribute('data-tall', tall);
    const ratio = Math.min(devicePixelRatio, 2.5, 2560 / w);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sx = tall ? Math.min(w * .59, h * .72) / 1080 : Math.min(w * .455, h * 1.16) / 1080;
    const sy = Math.min((tall ? .46 : .64) * h / 650, sx * 1.17);
    const hub = tall ? Math.min(w * .082, h * .064) : Math.min(h * .064, w * .036);
    const moonX = (tall ? .725 : .692) * w;
    const goal = h * (tall ? .529 : .356);
    const px = (tall ? .327 : .329) * w - sx * 740;
    const py = h * (tall ? .913 : .922) - sy * 707;
    this.layout = {
      w, h, sx, sy, px, py, tall, hub, moonX, goal,
      winch: (tall ? .395 : .425) * w,
      line: (tall ? .372 : .167) * h,
      guide: (tall ? .317 : .118) * h,
      scale: Math.max(2.2, Math.min(hub * .15, sx * 13)),
      radius: tall ? Math.min(w * .086, h * .084) : Math.min(w * .047, h * .098),
      travel: h * (tall ? .00267 : .00426),
    };
    this.label.style.left = moonX + 'px';
    this.label.style.top = goal + 'px';
    this.signal.style.left = px + 934 * sx + 'px';
    this.signal.style.top = py + 594 * sy + 'px';
  }

  draw(game, playing, control, phase, celebration, still) {
    const { c, layout, art } = this;
    const { w, h } = layout;
    const win = game.result === 'win' ? (still ? 1 : 1 - (1 - clamp(celebration / 1.05, 0, 1)) ** 3) : 0;
    c.clearRect(0, 0, w, h);
    moon(c, art, layout, game, win, phase);
    grand(c, art, layout, game, playing, still);
    rig(c, art, layout, game, phase, control, still);
    if (!still) {
      for (let i = 0; i < 42; i++) {
        const twinkle = .5 + .5 * Math.sin(phase * 1.8 + i * 147);
        const x = (i * .618 % 1) * w + Math.cos(phase * .4 + i) * 9;
        const y = (i * .3817 + .22 - phase * .023 % 1 + 1) % 1 * h;
        disk(c, x, y, .38 + twinkle, 'rgba(255,231,158,' + twinkle * .74 + ')');
      }
    }
  }
}
