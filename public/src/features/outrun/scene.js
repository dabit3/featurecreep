import { clamp, moons, podLetter, podColors } from './rescue.js';
import { flightLayers, renderFlight } from './flight.js';
import { dust, ease, sprite, cover, shade, glow, flash, circle, label, streaks } from './optics.js';

function title(ctx, art, w, h, time, portrait, pan) {
  const sky = portrait ? .67 * h : h;
  cover(ctx, art.light, w, sky, portrait ? .95 : .68);
  const span = portrait ? Math.min(w * .73, h * .364) : Math.min(w * .38, h * .55);
  const x = (portrait ? .52 : .725) * w + Math.sin(time * .34) * span * .016 + pan.x * 7;
  const y = (portrait ? .308 : .486) * h + Math.cos(time * .48) * span * .021 + pan.y * 7;
  const sway = Math.sin(time * .31) * .04;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(span, span);
  ctx.rotate(-.12 + sway);
  ctx.beginPath();
  ctx.moveTo(-.061, -.26);
  ctx.bezierCurveTo(-.24, -.15, -.49, -.04 + sway, -.68, .48);
  ctx.bezierCurveTo(-.87, 1, -1.13, .8 + sway, -1.6, .95);
  ctx.lineWidth = .009;
  ctx.strokeStyle = '#140d0c';
  ctx.stroke();
  ctx.translate(0, -.002);
  ctx.lineWidth = .005;
  ctx.strokeStyle = '#c95427';
  ctx.stroke();
  sprite(ctx, art.drifter, 0, 0, 1);
  glow(ctx, .26, -.458, .115, '#ffb065', .42);
  ctx.restore();
  const scraps = [[-.75, -.48, .066], [.61, .13, .076], [.78, -.3, .165],
    [-.65, .27, .07], [.32, .47, .042], [.65, .61, .26]];
  scraps.forEach(([dx, dy, size], i) => {
    sprite(ctx, art.wreckage, x + (dx + .014 * Math.cos(time * .4 + i)) * span + pan.x * i * 2,
      y + (dy + .035 * Math.sin(time * .29 + i)) * span, span * size, time * .06 + i * 2, i);
  });
  if (portrait) {
    shade(ctx, w, h, [[0, '#030912ac'], [.17, '#02081000'], [.36, '#02081000'], [.65, '#040913'], [1, '#040913']]);
  } else {
    shade(ctx, w, h, [[0, '#03081273'], [.16, '#04091500'], [.69, '#01071000'], [1, '#020610ef']]);
    shade(ctx, w, h, [[0, '#050a11a8'], [.43, '#03091642'], [.64, '#00000000']], true);
  }
}

function wreck(ctx, art, cx, cy, size, time) {
  const fragments = [
    [-.23, -.07, .37, 0], [.29, -.27, .27, 1], [.02, .15, .32, 2],
    [.45, .22, .12, 3], [.15, -.1, .23, 4], [-.36, .34, .16, 5],
  ];
  for (let i = 0; i < 38; i++) {
    const { depth, angle, size: scale } = dust[i];
    const theta = angle + time * .009;
    const r = size * (.11 + depth * .8);
    sprite(ctx, art.wreckage, cx + Math.cos(theta) * r, cy + Math.sin(theta) * r * .6,
      size * (.006 + scale ** 3 * .066), angle + time * .12, i % 6);
  }
  fragments.forEach(([x, y, width, piece], i) => {
    sprite(ctx, art.wreckage, cx + size * (x + .015 * Math.cos(time * .36 + i)),
      cy + size * (y + .02 * Math.sin(time * .25 + i)), width * size, time * .044 * (i % 2 ? 1 : -1) - i, piece);
  });
  flash(ctx, cx + size * .125, cy + size * .064, size * .36, '#ff5517', .7 + .27 * Math.sin(time * 5));
  for (const p of dust) {
    const d = (p.depth + time * .11) % 1;
    const x = cx + Math.sin(p.angle) * size * d * .54;
    const y = cy + Math.cos(p.angle) * size * d * .34;
    ctx.fillStyle = 'rgba(255,171,82,' + (1 - d) + ')';
    ctx.fillRect(x, y, p.size * 2.5, p.size * 2.5);
  }
}

function trail(ctx, startX, startY, x, y, arc, color) {
  ctx.save();
  const tail = ctx.createLinearGradient(startX, startY, x, y);
  tail.addColorStop(0, color + '24');
  tail.addColorStop(1, color);
  ctx.strokeStyle = tail;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(startX + (x - startX) * .36, (startY + y) / 2 + arc, x, y);
  ctx.stroke();
  ctx.globalAlpha = .22;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.restore();
}

function observation(ctx, art, w, h, field, rescue, time, elapsed, portrait) {
  const { signal, view } = rescue;
  const { x, y, w: fw, h: fh } = field;
  const cx = x + fw * .5;
  const cy = y + fh * .48;
  const scale = Math.min(fw, fh * 1.32);
  const planet = Math.max(fw * 1.4, fh * 1.53);
  sprite(ctx, art.giant, cx + fw * .44, cy - fh * .45, planet);
  flash(ctx, cx - scale * .37, cy - scale * .185, scale * .65, '#ffb671', .68);
  if (view === 'station' || view === 'launch') {
    const width = scale * (.93 - .17 * ease(elapsed / 2));
    const sy = cy - fh * .104 + Math.sin(time * .45) * scale * .009;
    const spin = -.12 + Math.cos(time * .23) * .03;
    sprite(ctx, art.station, cx, sy, width, spin);
    const portX = cx - width * .052;
    const portY = sy + width * .023;
    if (view === 'launch') {
      for (let i = 0; i < signal.pods; i++) {
        const progress = ease((elapsed - .24 - .16 * i) / 1.72);
        const dx = signal.pods === 1 ? -.286 : -.34 + .68 * i / (signal.pods - 1);
        const px = portX + (fw * dx + cx - portX) * progress;
        const py = portY + (cy + fh * .315 - portY) * progress;
        const width = scale * (.034 + .102 * progress);
        const color = podColors[i];
        trail(ctx, portX, portY, px, py, progress * scale * .097, color);
        flash(ctx, px, py, width * 1.5, color, .65);
        sprite(ctx, art.pod, px, py, width, dx * -1.15);
        if (progress > .5) label(ctx, 'POD ' + podLetter(i), px, py + width * .47 + 13,
          color, fw < 470 ? 11 : 13);
      }
      flash(ctx, portX, portY, width * .5, '#ff7923', 1 - ease(elapsed / 1.25));
    }
  } else {
    wreck(ctx, art, cx, cy, scale * .8, time);
    if (view === 'transit') {
      for (let i = 0; i < signal.pods; i++) {
        const px = cx + (i - (signal.pods - 1) / 2) * fw * .29;
        const py = cy + fh * (.245 + .026 * Math.sin(time + i));
        glow(ctx, px, py, scale * .18, podColors[i], .7);
        sprite(ctx, art.pod, px, py, scale * .125, -.22);
        label(ctx, podLetter(i), px, py + scale * .09 + 8, podColors[i]);
      }
    }
  }
  shade(ctx, w, h, [[0, '#020817ae'], [.13, '#02081700'], [.61, '#02081700'], [1, '#02070efc']]);
  if (portrait) {
    const top = (y + fh) / h;
    shade(ctx, w, h, [[top - .063, '#030a1100'], [top + .055, '#030a11f2'], [1, '#030a11']]);
  } else {
    shade(ctx, w, h, [[0, '#030812f5'], [.29, '#030812d9'], [.54, '#03081200']], true);
  }
}

export function orbitMap(field, count) {
  const { x, y, w, h } = field;
  const columns = count === 4 && w < h * 1.28 ? 2 : count;
  const rows = count / columns;
  const cell = Math.min(w * .96 / columns, h / rows * 1.09, 396);
  const diameter = Math.min(cell * .8, h / rows - 54);
  return Array.from({ length: count }, (_, i) => ({
    x: x + w / 2 + (i % columns - (columns - 1) / 2) * cell,
    y: y + h / 2 + (Math.floor(i / columns) - (rows - 1) / 2) * h / rows,
    diameter: Math.max(36, diameter),
  }));
}

function orbits(ctx, art, w, h, field, rescue, time, elapsed) {
  const { signal, stage, ruledOut } = rescue;
  const past = stage === 'landing';
  const order = past ? signal.past : signal.present;
  const orbit = orbitMap(field, order.length);
  const sourceY = field.y + 2;
  const sourceX = w * .44;
  const scale = orbit[0].diameter;
  sprite(ctx, art.giant, .12 * w, -h * .57, Math.max(w * .7, 2 * h));
  shade(ctx, w, h, [[0, '#01060ced'], [.38, '#03091052'], [.74, '#03091024'], [1, '#02060df5']]);
  for (const [i, id] of order.entries()) {
    const { x, y, diameter } = orbit[i];
    const r = diameter / 2;
    ctx.save();
    ctx.globalAlpha = ruledOut.has(id) && !past ? .27 : 1;
    glow(ctx, x, y, r * 1.36, moons[id].tint, .45);
    sprite(ctx, art.moons, x, y, diameter, 0, id);
    circle(ctx, x, y, r + 6, '#faeacc35');
    ctx.restore();
  }
  if (!past) return;
  for (const [i, id] of signal.tracks.entries()) {
    const { x, y } = orbit[order.indexOf(id)];
    const p = ease((elapsed - i * .14) / 1.6);
    const px = sourceX + p * (x - sourceX - .16 * scale);
    const py = sourceY + p * (y - sourceY - .27 * scale);
    const color = podColors[i];
    trail(ctx, sourceX, sourceY, px, py, -scale * .3, color);
    if (p < 1) sprite(ctx, art.pod, px, py, Math.max(19, scale * .16), -.2);
    flash(ctx, px, py, scale * .55, color);
    if (p > .93) {
      const r = 9 + scale * .035;
      circle(ctx, px, py, r, color, 2);
      circle(ctx, px, py, r * (1.4 + .3 * Math.sin(time * 4)), color + 'b3');
      label(ctx, 'POD ' + podLetter(i), x, y - scale * .5 - 16, color, scale < 140 ? 11 : 14);
    }
  }
}

function warp(ctx, art, w, h, progress, moving) {
  const fade = Math.sin(progress * Math.PI);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#010410';
  ctx.fillRect(0, 0, w, h);
  if (moving) {
    const size = Math.hypot(w, h) * (.21 + 1.98 * progress ** 2);
    sprite(ctx, art.lens, w / 2, h / 2, size, progress * 1.65);
    streaks(ctx, w / 2, h / 2, size, progress, size * .33, '#ffe6c6bc');
    glow(ctx, w / 2, h / 2, size * .5, '#ffc48a', ease((progress - .36) * 4));
  }
  ctx.restore();
}

export class Scene {
  pixels = 2700000;
  flightPixels = 1500000;
  samples = 0;
  duration = 0;

  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.pan = { x: 0, y: 0 };
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (this.w !== width || this.h !== height) this.layers = null;
    this.w = width;
    this.h = height;
    // Bound fill rate on high-density displays; DOM controls stay native resolution.
    const dpr = Math.min(window.devicePixelRatio, 2, Math.sqrt(this.pixels / (width * height)));
    if (this.canvas.width !== Math.round(width * dpr)) this.canvas.width = Math.round(width * dpr);
    if (this.canvas.height !== Math.round(height * dpr)) this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.portrait = window.matchMedia('(max-aspect-ratio: 9/10)').matches;
  }

  // Keep the control loop responsive on high-DPI phones and software renderers.
  pace(dt) {
    const pixels = this.canvas.width * this.canvas.height;
    if (!dt || pixels <= 600000) return;
    this.duration += dt;
    if (++this.samples < 24) return;
    const frameTime = this.duration / this.samples;
    this.samples = this.duration = 0;
    if (frameTime <= .029) return;
    this.flightPixels = Math.max(520000, pixels * .022 / frameTime);
    this.pixels = this.flightPixels;
    this.resize();
  }

  draw(rescue, field, time, elapsed, jump, moving) {
    const flight = rescue?.view === 'flight';
    const pixels = flight ? this.flightPixels : 2700000;
    if (pixels !== this.pixels) {
      this.pixels = pixels;
      this.samples = this.duration = 0;
      if (!flight) this.layers = null;
      this.resize();
    }
    const { ctx, art, w, h, portrait } = this;
    const t = moving ? time : 0;
    const age = moving ? elapsed : 5;
    if (flight) {
      if (this.layers?.target !== rescue.signal.target) {
        this.layers = flightLayers(this.canvas, art, rescue.signal.target);
      }
      renderFlight(ctx, art, this.layers, w, h, field, rescue.flight, moving);
      return;
    }
    ctx.fillStyle = '#03070d';
    ctx.fillRect(0, 0, w, h);
    if (!rescue) {
      title(ctx, art, w, h, t, portrait, this.pan);
      return;
    }
    ctx.globalAlpha = .56;
    cover(ctx, art.stars, w, h);
    ctx.globalAlpha = 1;
    if (['landing', 'chart'].includes(rescue.stage)) orbits(ctx, art, w, h, field, rescue, t, age);
    else observation(ctx, art, w, h, field, rescue, t, age, portrait);
    if (jump) warp(ctx, art, w, h, clamp(jump), moving);
  }
}
