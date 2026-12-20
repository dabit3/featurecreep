import {
  arcY, clamp, dockTime, ease, gap, heightPerUnit, liftTime, mix, runLength, shore, surface,
} from './tide.js';
import { cover, lifeboat, light, reflection, ship, spray, winch } from './art.js';
import { deepShade, landscape, ocean, panorama, pump, Swell } from './sea.js';

const mint = '#78ffe1';
const peach = '#ffb681';
const ivory = '#fffbee';

export function camera(game, w, h, still) {
  const short = h <= 500;
  const narrow = w <= 610 && !short;
  const top = short ? 46 : w <= 700 ? 60 : 0.028 * h + 54;
  const transfer = game.phase === 'pump' ? 0 : game.phase === 'lift' ?
    ease((game.age / liftTime - 0.42) / 0.58) : 1;
  const base = h - (short ? 116 : narrow ? mix(226, 177, transfer) : 174);
  const span = Math.max(100, base - top);
  // Pull back before the release window opens. The entire predicted arc
  // and the destination fit between the mast and the dive control.
  const distance = game.edge - game.x;
  const approach = ease((94 - distance) / 50);
  const departure = game.jump ? ease((distance - runLength + 46) / 46) : 0;
  const pullback = still ? 1 : Math.max(approach, departure);
  const sx = mix(0.014 * w, w / mix(w < h ? 98 : 115, 141, pullback), transfer);
  const ceiling = Math.max(mix(44, 67, pullback), game.y + 9);
  const sy = span / mix(37, ceiling, transfer);
  const settle = game.phase === 'dock' ? ease(game.age / dockTime) : Number(game.phase === 'won');
  const anchor = mix(0.253, mix(0.229, 0.49, settle), transfer);
  const offset = w * anchor - game.x * sx;
  return {
    w, h, sx, sy, base, top, offset, transfer, still,
    time: still ? 0 : game.time,
    X: x => offset + x * sx,
    Y: y => base - y * sy,
    size: mix(Math.min(w * 0.235, sy * 17), Math.min(w * 0.17, span * 0.282), transfer),
    label: clamp(w * 0.011, short ? 12 : 13, 17),
  };
}

function tag(c, text, x, y, font, color = ivory) {
  c.save();
  c.font = font + 'px "Fragment Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const half = c.measureText(text).width * 0.5 + font * 0.85;
  c.fillStyle = '#031321dd';
  c.beginPath();
  c.roundRect(x - half, y - font, 2 * half, 2 * font, font);
  c.fill();
  c.fillStyle = color;
  c.fillText(text, x, y + 0.7);
  c.restore();
}

function rescue(c, art, v, game) {
  const { X, Y, time, size, sx, sy, label, transfer } = v;
  const x = X(0);
  const y = Y(game.raftY);
  const raft = Math.min(v.w * 0.184, sy * 9.7);
  const target = Y(game.site.lift * heightPerUnit);
  const locked = game.needed <= 0 || game.phase === 'lift';
  const lift = game.liftProgress;
  const shipY = Y(game.y) + 0.11 * sy * Math.sin(time * 2);
  const winchY = shipY + 0.144 * size;
  const hook = clamp(size * 0.085, 10, 23);
  const stop = Math.max(winchY, Math.min(y, target) - raft * 0.46 - hook * 0.48);
  const floor = mix(stop, winchY, lift);
  if (game.phase === 'pump') {
    const color = locked ? mint : peach;
    const edge = X(11);
    c.beginPath();
    c.lineWidth = 1.5;
    c.strokeStyle = color;
    c.setLineDash([6, 5]);
    c.moveTo(X(-15), target);
    c.lineTo(edge, target);
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.moveTo(edge, target);
    c.lineTo(edge, y);
    c.lineTo(edge - sx, y);
    c.stroke();
    const distance = (Math.ceil(game.needed * 10) / 10).toFixed(1);
    const below = z => Math.min(v.base + label, z + label * 2.4);
    tag(c, locked ? 'IN REACH' : '+' + distance + ' m', x, below(Math.max(y, target)), label, color);
    const tide = -game.water.tide * heightPerUnit;
    const level = Y(game.water.run * heightPerUnit);
    const current = (tide >= 0 ? '+' : '−') + Math.abs(tide).toFixed(1) + ' m';
    tag(c, game.weak ? 'LOW RUN' : 'TIDE ' + current, v.w * 0.786, below(level), label, game.weak ? peach : mint);
  }
  if (x >= -raft) {
    lifeboat(c, art, x, y, raft, time, Math.sin(time * 2.6) * 0.042, lift, y - winchY - raft * 0.46);
    if (lift > 0 && lift < 0.65 && !v.still) {
      spray(c, x, y, raft * 0.74, raft * 0.16, time, 35, -1);
      spray(c, x, y, raft * 0.74, raft * 0.16, time, 35, 1);
    }
  }
  if (lift < 1) winch(c, X(game.x) + size * 0.02, winchY, x, floor, hook, locked);
  ship(c, art, X(game.x), shipY, size, -0.12 * Math.sin(transfer * Math.PI * 2), time, 0.55 * transfer);
}

function shorelines(c, art, v, game, ready) {
  const { X, Y, sx, sy, time, label } = v;
  for (let i = 0; i < game.site.jumps; i++) {
    const edge = shore(i);
    const x = X(edge);
    const last = i === game.site.jumps - 1;
    if (x < -sx * 75 || x > v.w + 12 * sx) continue;
    const y = Y(game.site.cliff);
    if (game.jump === i && game.phase === 'run') {
      c.save();
      c.translate(x, Y(game.seaY));
      c.scale(sx, sy);
      c.lineWidth = 1.2 / sx;
      c.strokeStyle = ready ? mint : '#e2fbff';
      c.setLineDash([0.5, 1.1]);
      c.lineDashOffset = time * 2;
      for (let j = 0; j < 5; j++) {
        c.globalAlpha = 0.12 + 0.34 * (1 - j / 5);
        c.beginPath();
        c.ellipse(0, 0, 18 + j * 5, 11 + j * 4, 0, Math.PI, 1.52 * Math.PI);
        c.stroke();
      }
      c.restore();
    }
    const rock = Math.min(23 * sx, 24 * sy);
    c.drawImage(art.reef, x - rock * 0.454, y + sy, rock, sy * (game.site.cliff + 9));
    light(c, x, y + sy, rock * 0.49, sy * 1.7, '#ff9f49', 0.56);
    c.fillStyle = '#07192b';
    c.fillRect(x - 1.7, y - sy * 0.7, 3.4, sy * 2.8);
    c.fillStyle = peach;
    c.fillRect(x - 2.5, y - sy * 0.9, 5, 5);
    if (x > 30 && x < v.w - 30) tag(c, 'ICE', x, y - sy * 1.55 - label, label, peach);
    const endX = X(edge + gap);
    const endY = Y(last ? game.site.goal : game.site.cliff + 1);
    if (!last) {
      c.drawImage(art.reef, endX - rock * 0.454, endY + sy, rock, sy * (game.site.cliff + 9));
    } else {
      const pier = Math.min(sx * 37, sy * 32);
      c.drawImage(art.harbor, endX, endY - pier * 0.23, pier, pier * 445 / 744);
      light(c, endX + pier * 0.35, endY + pier * 0.027, pier * 0.31, 5, '#69ffd1', 0.85);
      const center = endX + Math.max(3.1 * label, pier * 0.39);
      if (center < v.w - 2.3 * label && endX > 0 && game.phase !== 'dock') {
        tag(c, 'HOME', center, endY - Math.max(label * 1.85, pier * 0.158), label, mint);
      }
    }
  }
}

function forecast(c, v, game, arc) {
  const { X, Y, sx, label, size } = v;
  const end = Math.min(game.edge + gap, game.x + (v.w - X(game.x)) / sx);
  const viable = arc.margin >= 0;
  c.save();
  c.fillStyle = viable ? mint : ivory;
  c.strokeStyle = '#001927ab';
  c.lineWidth = 1.5;
  const radius = label * (viable ? 0.32 : 0.24);
  const spacing = clamp(v.w / 84, radius * 2.55, 21) / sx;
  c.beginPath();
  for (let x = game.x + size * 0.5 / sx; x <= end; x += spacing) {
    const y = arcY(arc, x);
    if (Y(y) < v.top || y < surface(x, game.time, game.water.run, game.edge)) break;
    c.moveTo(X(x) + radius, Y(y));
    c.arc(X(x), Y(y), radius, 0, Math.PI * 2);
    if (x >= game.edge && y < game.site.cliff) break;
  }
  c.stroke();
  c.fill();
  c.restore();
}

function flight(c, art, v, game) {
  const { w, X, Y, sx, sy, label, time, size } = v;
  const x = X(game.x);
  const sea = Y(game.seaY);
  const y = Math.min(Y(game.y), sea - size * 0.15);
  const running = game.phase === 'run' || game.phase === 'ready';
  const diving = game.skimming;
  const sling = game.phase === 'sling';
  const right = game.edge - game.x;
  const arc = diving ? game.predict() : game.shot;
  const ready = diving && arc.margin >= 0;
  const rise = clamp(game.vy * sy / (game.vx * sx), -0.75, 1.25);
  const tilt = game.airborne && !diving ? -Math.atan(rise) : 0.017 * Math.cos(time * 3.5);
  shorelines(c, art, v, game, ready);
  deepShade(c, v);
  if (running || sling) {
    const speed = Math.round(Math.hypot(game.vx, game.vy));
    const gravity = (game.force.down / 9.81).toFixed(2);
    const info = speed + ' m/s · ' + gravity + ' g';
    tag(c, info, w * 0.25, v.base - label * 0.74, label);
    const distance = Math.max(0, Math.round(sling ? right + gap : right));
    const detail = sling ? (game.last ? 'HOME ' : 'PASS ') : 'ICE ';
    tag(c, detail + distance + ' m', w * 0.75, v.base - label * 0.74, label, ready || sling ? mint : peach);
    if (diving || sling) forecast(c, v, game, arc);
    if (diving) {
      light(c, x - size * 0.3, sea, size * 1.4, sy * 3.6, '#20adff', 0.45);
      if (!v.still) {
        spray(c, x + size * 0.09, sea, size * 1.45, size * 0.42, time, 74, -1);
        spray(c, x - size * 0.22, sea, size, size * 0.22, time, 52, -1);
      }
    }
    if (!sling) reflection(c, art.skimmer, x, sea, size, time, clamp(0.42 - (sea - y) / size * 0.44, 0, 0.35));
  }
  ship(c, art, x, y + (running && !game.held ? 0.22 * sy * Math.sin(time * 2) : 0),
    size, tilt, time, sling ? 1 : diving ? 0.62 : 0.14);
  if (ready) tag(c, 'RELEASE', x, y - size * 0.3 - label * 1.55, label + 2, mint);
}

function returnScene(c, art, w, h, time, game) {
  const portrait = w <= h && h > 500;
  const sky = art[game.site.sky];
  const scale = Math.max(h / sky.height, w / sky.width);
  c.drawImage(sky, (w - sky.width * scale) * 0.62, (h - sky.height * scale) * 0.3,
    sky.width * scale, sky.height * scale);
  const size = portrait ? Math.min(w * 0.92, h * 0.52) : Math.min(w * 0.58, h * 1.11);
  const x = portrait ? 0.47 * w : w * 0.728;
  const y = h * (portrait ? 0.397 : 0.57);
  c.drawImage(art.harbor, x - 0.48 * size, y - 0.22 * size, size, size * 445 / 744);
  c.fillStyle = '#01172b99';
  c.beginPath();
  c.ellipse(x - size * 0.15, y + size * 0.043, size * 0.24, size * 0.017, 0, 0, Math.PI * 2);
  c.fill();
  ship(c, art, x - size * 0.18, y - size * 0.024, size * 0.36, 0, time, 0);
  const robot = size * 0.27;
  c.drawImage(art.pip, x - robot * 0.52, y - robot * 0.796, robot * 896 / 900, robot);
  light(c, x + robot * 0.234, y - robot * 0.766, robot * 0.17, robot * 0.16, '#ff7b18', 0.69);
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.swell = new Swell(art.swell);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.resize();
  }

  resize() {
    const { canvas } = this;
    this.w = canvas.clientWidth;
    this.h = canvas.clientHeight;
    this.site = null;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(1650000 / (this.w * this.h)));
    canvas.width = Math.round(this.w * dpr);
    canvas.height = Math.round(this.h * dpr);
    this.c.setTransform(canvas.width / this.w, 0, 0, canvas.height / this.h, 0, 0);
  }

  render(game, time, direction) {
    const { c, art, w, h } = this;
    const still = this.reduced.matches;
    if (!game) return cover(c, art, w, h, still ? 0 : time);
    if (game.phase === 'won') return returnScene(c, art, w, h, still ? 0 : time, game);
    const view = camera(game, w, h, still);
    if (this.site !== game.site) {
      this.site = game.site;
      this.sky = panorama(art, this.site, w, h, this.canvas.width / w);
    }
    landscape(c, art, view, game, this.sky);
    ocean(c, this.swell, view, game);
    pump(c, art, view, game, direction);
    if (game.phase === 'pump' || game.phase === 'lift') {
      deepShade(c, view);
      rescue(c, art, view, game);
    } else {
      flight(c, art, view, game);
    }
  }
}
