import { LIMIT, BAR, clamp, lerp } from './match.js';

export function layout(w, h) {
  const compact = h <= 535;
  const portrait = w / h < 1.08;
  const top = compact ? Math.max(w < 480 ? 125 : 76, h * .227)
    : w <= 720 ? Math.max(159, h * .277) : Math.max(116, h * .226);
  const spot = Math.max(top + 64, Math.min(h * (portrait ? .652 : compact ? .676 : .714), h - (compact ? 113 : 203)));
  const span = Math.min(w * (portrait ? .86 : .81), h * (compact ? .92 : .99), (spot - top) * 2.03);
  const goalHeight = span / 3 * (portrait ? 1.09 : 1);
  const base = top + goalHeight;
  const radius = clamp(goalHeight * .085, 16, 27);
  const handle = { y: base - goalHeight * .52, radius, halfWidth: radius * 1.35, halfHeight: radius * .85 };
  const board = base - goalHeight * .245;
  const unit = span / (LIMIT * 2);
  const ball = Math.min(w * .078, h * .051);
  const person = Math.min(h * .405, w * .52, (spot - top) * 1.05);
  return {
    w, h, compact, portrait, span, unit, top, base, board, spot, ball, person,
    goalHeight, handle,
    x: m => w / 2 + m * unit, y: m => base - m * goalHeight / BAR,
  };
}

export function shadow(ctx, x, y, rx, ry, intensity = .8, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(rx, ry);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(0, 9, 13, ' + intensity + ')');
  shade.addColorStop(1, 'rgba(0, 9, 13, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function line(ctx, x, y, x2, y2, color, thickness = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function chalk(ctx, x, y, x2, y2, thickness) {
  line(ctx, x, y, x2, y2, '#f0f7e4b0', thickness);
  const length = Math.hypot(x2 - x, y2 - y);
  for (let i = 0; i < length; i++) {
    const t = i / length;
    ctx.fillStyle = i % 5 ? '#fdffeca1' : '#34532c66';
    ctx.fillRect(lerp(x, x2, t), lerp(y, y2, t) + Math.sin(i * i) * thickness * .6, 1, thickness * .45);
  }
}

function hoarding(ctx, v, home, badge) {
  const { w, board, goalHeight } = v;
  const size = Math.max(12, goalHeight * .116);
  const y = board - size;
  const color = home ? '#e0ff5a' : '#ff643f';
  ctx.fillStyle = '#091528';
  ctx.fillRect(0, y, w, size + 1);
  for (let i = 0; i < w; i += 3) {
    line(ctx, i, y, i, board, '#abc4ff1a');
  }
  ctx.font = 'italic 800 ' + size * .64 + 'px Kanit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const spacing = size * 9;
  for (let x = (w % spacing) * .5 - spacing / 2; x < w + spacing; x += spacing) {
    ctx.fillText('FEATURECREEP', x, y + size * .54);
    ctx.drawImage(badge, x + spacing / 2 - size * .36, y + size * .1, size * .72, size * .8);
  }
  line(ctx, 0, y, w, y, '#c5e9ff7a');
  line(ctx, 0, board, w, board, '#081822a8', 2);
}

export function stadium(ctx, v, art, home) {
  const { w, h, base, board, spot, unit, span, ball } = v;
  const sw = Math.max(w, board * 1.96);
  const sx = (w - sw) / 2;
  ctx.drawImage(art.grandstand, sx, 0, sw, board);
  if (home) ctx.drawImage(art.north, sx, board * .468, sw, board * .532);
  ctx.fillStyle = '#03132f59';
  ctx.fillRect(0, 0, w, board);
  const pw = Math.max(w, (h - board) * 1.5);
  ctx.drawImage(art.pitch, (w - pw) / 2, board, pw, h - board);
  hoarding(ctx, v, home, art.shield);

  const goalArea = lerp(base, spot, .374);
  const corner = unit * 9.16;
  chalk(ctx, 0, base, w, base, Math.max(2, unit * .039));
  chalk(ctx, w / 2 - corner, base, w / 2 - corner * 1.35, goalArea, unit * .092);
  chalk(ctx, w / 2 + corner, base, w / 2 + corner * 1.35, goalArea, unit * .092);
  chalk(ctx, Math.max(0, w / 2 - corner * 1.35), goalArea,
    Math.min(w, w / 2 + corner * 1.35), goalArea, Math.max(3, unit * .066));
  ctx.fillStyle = '#eff4dfce';
  ctx.beginPath();
  ctx.ellipse(w / 2, spot, ball * .85, ball * .19, 0, 0, Math.PI * 2);
  ctx.fill();

  const rail = span * .52;
  const railY = base + unit * .016;
  shadow(ctx, w / 2, railY + 4, rail * 1.14, unit * .14);
  for (const [offset, color] of [[.045, '#101d24'], [.016, '#7d98a2'], [-.006, '#effbff'], [-.025, '#17272f']]) {
    line(ctx, w / 2 - rail, railY + offset * unit, w / 2 + rail, railY + offset * unit, color, Math.max(1, unit * .026));
  }
  for (let i = -18; i <= 18; i++) {
    const x = w / 2 + i * unit * .2;
    line(ctx, x, railY + unit * .033, x, railY + unit * (i % 5 ? .061 : .09), '#d9e5d7', 1.2);
  }
  const vignette = ctx.createRadialGradient(w / 2, base, span * .24, w / 2, base, Math.max(w, h) * .63);
  vignette.addColorStop(0, 'rgba(0,12,32,0)');
  vignette.addColorStop(1, 'rgba(0,9,25,.68)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

export function flashes(ctx, v, time) {
  for (let i = 0; i < 8; i++) {
    const t = time * .64 + i * .26;
    const phase = t % 1;
    if (phase > .17) continue;
    const seed = Math.floor(t) + i * 71;
    const x = v.w * (.5 + .49 * Math.sin(seed * 7.43));
    const y = v.board * (.68 + .15 * Math.cos(seed * 4.11));
    ctx.globalAlpha = Math.sin(phase / .17 * Math.PI) * .8;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
    g.addColorStop(0, 'white');
    g.addColorStop(.18, '#bde5ffb0');
    g.addColorStop(1, '#9ccfff00');
    ctx.fillStyle = g;
    ctx.fillRect(x - 12, y - 12, 24, 24);
  }
  ctx.globalAlpha = 1;
}

function metal(ctx, x, y, dx, dy) {
  const paint = ctx.createLinearGradient(x, y, x + dx, y + dy);
  for (const [at, color] of [[0, '#668298'], [.17, '#c4d8e3'], [.32, '#fff'],
    [.48, '#f7feff'], [.7, '#c4d5e2'], [.93, '#7a94aa'], [1, '#d9e5ee']]) {
    paint.addColorStop(at, color);
  }
  return paint;
}

function pleats(ctx, x0, x1, y, size) {
  const step = (x1 - x0) / 14;
  ctx.fillStyle = '#200e16';
  ctx.fillRect(x0, y - size / 2, x1 - x0, size);
  for (let i = 0; i < 14; i++) {
    const x = x0 + i * step;
    ctx.fillStyle = '#992d1a';
    ctx.fillRect(x, y - size * .54, step * .55, size * 1.08);
    ctx.fillStyle = '#f07b34';
    ctx.fillRect(x, y - size * .55, step * .27, size);
    ctx.fillStyle = '#ffdb87';
    ctx.fillRect(x, y - size * .56, step * .18, size * .32);
  }
  for (const x of [x0, x1]) {
    ctx.fillStyle = metal(ctx, x, y - size * .7, 0, size * 1.4);
    ctx.fillRect(x - size * .25, y - size * .7, size * .5, size * 1.4);
  }
}

// Project a loose back sheet and taut side panels. A moving rail launches a
// transverse wave; a ball pushes the mesh back, then springs out of the pocket.
function mesh(ctx, left, right, top, base, wave, hit) {
  const h = base - top;
  const width = right - left;
  const inset = Math.min(width * .14, h * .115);
  const back = base - h * .142;
  const roof = top + h * .05;
  const nx = Math.max(10, Math.round(width / h * 16));
  const ny = 14;
  ctx.fillStyle = '#05193248';
  ctx.fillRect(left, top, width, h);
  ctx.beginPath();
  const rows = [];
  for (let j = 0; j <= ny; j++) {
    const row = [];
    const v = j / ny;
    const start = left + inset;
    const end = right - inset;
    const sy = lerp(roof, back, v);
    ctx.moveTo(left, top + h * v);
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const tension = Math.sin(Math.PI * u);
      const node = tension * Math.sin(Math.PI * v);
      const x = lerp(start, end, u);
      let pull = 0;
      if (hit) {
        const dist = Math.hypot(x - hit.x, sy - hit.y) / h;
        const t = hit.time - dist * .24;
        if (t > 0) pull = Math.sin(t * 17) * Math.exp(-t * 5.8 - dist * 4) * .52;
      }
      const ripple = wave * Math.sin(10 * u + 3 * v) * node;
      const px = x + h * (ripple * .045 - (u - .5) * pull * node);
      const py = sy + h * (.017 * tension + ripple * .026 - pull * node);
      ctx.lineTo(px, py);
      row.push([px, py]);
    }
    ctx.lineTo(right, top + h * v);
    rows.push(row);
  }
  for (let i = 0; i <= nx; i++) {
    ctx.moveTo(lerp(left, right, i / nx), top);
    for (const row of rows) ctx.lineTo(row[i][0], row[i][1]);
    ctx.lineTo(lerp(left, right, i / nx), base);
  }
  for (let i = 1; i <= 3; i++) {
    const f = i / 4;
    ctx.moveTo(left + inset * f, lerp(base, back, f));
    ctx.lineTo(left + inset * f, lerp(top, roof, f));
    ctx.lineTo(right - inset * f, lerp(top, roof, f));
    ctx.lineTo(right - inset * f, lerp(base, back, f));
  }
  ctx.lineWidth = clamp(h * .0045, .64, 2);
  ctx.strokeStyle = '#eaf9ff92';
  ctx.stroke();
  line(ctx, left + inset, back, right - inset, back, '#e8f3f8a0', h * .012);
}

export function frame(ctx, v, goal, wave = 0, hit = null) {
  const { top, base, goalHeight: h } = v;
  const left = v.x(goal.left);
  const right = v.x(goal.right);
  const post = Math.max(3, h * .046);
  shadow(ctx, (left + right) / 2, base - h * .065, (right - left) * .68, h * .16, .52);
  mesh(ctx, left, right, top, base, wave, hit);
  for (const side of [-1, 1]) {
    const x = side < 0 ? left : right;
    shadow(ctx, x + side * h * .1, base + h * .05, h * .29, h * .036, .75, side * .45);
    line(ctx, x, top, x, base, '#283943', post + 1.5);
    ctx.fillStyle = metal(ctx, x - post * .5, 0, post, 0);
    ctx.fillRect(x - post / 2, top, post, h);
    ctx.fillStyle = '#182c38';
    ctx.fillRect(x - post * 1.25, base - post * .98, 2.5 * post, 1.25 * post);
    ctx.fillStyle = '#ffbd51';
    ctx.fillRect(x - post * 1.13, base - post * .84, 2.26 * post, .36 * post);
    for (const f of [-.83, .83]) {
      ctx.fillStyle = '#8b9eaa';
      ctx.fillRect(x + post * f - post * .13, base - post * .29, post * .26, post * .3);
    }
  }
  ctx.fillStyle = metal(ctx, 0, top - post / 2, 0, post);
  ctx.fillRect(left - post / 2, top - post / 2, right - left + post, post);
  const fold = (right - left) * .24;
  pleats(ctx, left + post * 1.05, left + post * 1.05 + fold, top, post * 1.16);
  pleats(ctx, right - post * 1.05 - fold, right - post * 1.05, top, post * 1.16);
}

export function postGrip(v, goal, x, y) {
  const handle = v.handle;
  const margin = Math.abs(y - handle.y) <= handle.halfHeight ? Math.max(26, handle.halfWidth) : 26;
  if (y < v.top - 17 || y > v.base + 29 || Math.abs(x - v.w / 2) > v.span / 2 + margin) return;
  const side = x < v.x(goal.center) ? 'left' : 'right';
  const offset = x - v.x(goal[side]);
  return { side, offset: Math.abs(offset) <= margin ? offset : 0 };
}

export function handles(ctx, v, goal, active) {
  const { y, radius, halfWidth, halfHeight } = v.handle;
  for (const which of ['left', 'right']) {
    const x = v.x(goal[which]);
    ctx.fillStyle = active === which ? 'white' : '#ddff34';
    ctx.beginPath();
    ctx.roundRect(x - halfWidth, y - halfHeight, halfWidth * 2, halfHeight * 2, 5);
    ctx.fill();
    for (const dir of [-1, 1]) {
      for (const vertical of [-1, 1]) {
        line(ctx, x + radius * dir * .44, y + vertical * radius * .34,
          x + radius * dir * .83, y, '#071325', 2.6);
      }
      line(ctx, x + dir * 1.7, y - radius * .37, x + dir * 1.7, y + radius * .37, '#071325', 1.6);
    }
  }
}
