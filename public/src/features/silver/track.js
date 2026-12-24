import { limits } from './rules.js';

export const kits = ['#ff699c', '#4ed0ff', '#ffe232', '#ff8b3c'];
const ink = '#081d3a';
const gold = kits[2];
const bound = (n, min, max) => Math.max(min, Math.min(max, n));

async function load(name) {
  const img = new Image();
  img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  await img.decode();
  return img;
}

function line(c, x, y, u, v, color, weight = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = weight;
  c.strokeStyle = color;
  c.stroke();
}

function oval(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function text(c, str, x, y, size, color, weight = 800) {
  c.fillStyle = color;
  c.font = weight + ' ' + size + 'px Medal, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
}

function shade(c, x, y, w, h, colors) {
  const fill = c.createLinearGradient(x, y, x, y + h);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}

function surface(c, view, track, sand) {
  const { w, top, depth, px, x, small } = view;
  const lane = top + depth * .1;
  const front = top + depth * .82;
  const pit = x(70);
  const width = x(990) - pit;
  const white = '#fff8e7e6';
  const thin = Math.max(1, depth / 82);
  // One painted sideline and timing fascia, baked once per resize.
  const rail = Math.max(8, Math.min(top * .06, w / 52));
  const fence = Math.round(top * .85);
  for (let n = 0; n < 6; n++) {
    const left = n * w / 6;
    c.fillStyle = [ink, '#cbd9ec', '#16489b'][n % 3];
    c.fillRect(left, fence, w / 6 + 1, rail);
    text(c, ['SILVERWORKS', 'FC   ///   SPORT', 'LONG JUMP'][n % 3],
      left + w / 12, fence + rail * .53, rail * .64, n % 3 === 1 ? ink : '#ffffffed', 900);
  }
  shade(c, 0, fence + rail, w, rail * .25, ['#06224666', '#0d172500']);
  c.fillStyle = c.createPattern(track, 'repeat');
  c.fillRect(0, top, w, depth + 1);
  shade(c, 0, top, w, depth, ['#92371c92','#ffd87630','#ff995309','#59180355','#42100690']);
  for (const y of [top + 2, lane, front]) line(c, 0, y, w, y, white, thin * 1.8);
  for (let m = -13; m <= 0; m++) {
    const a = x(m * 100);
    line(c, a, lane, a, lane + 5 * thin, white, thin);
    line(c, a, front, a, front - 4 * thin, white, thin);
    if (m % (small ? 4 : 2) === 0 && m) {
      text(c, -m + 'm', a, lane + Math.max(10, depth * .12), bound(depth * .09, 9, 19), '#fff3daac');
    }
    if (!small) {
      for (let i = 1; i < 10; i++) line(c, a + i * px * 10, lane, a + i * px * 10,
        lane + (i === 5 ? 3 : 1.5) * thin, '#ffe4d0bd', 1);
    }
  }
  // The painted board ends at zero. The red strip is plasticine, not a safe pad.
  const board = Math.max(10, px * 29);
  const edge = x(0);
  const bh = front - lane;
  c.fillStyle = '#4a1c16';
  c.fillRect(edge - board - 1, lane - 2, board + 5, bh + 5);
  shade(c, edge - board, lane, board, bh, ['#e7dcca','#fffdf0','#fff','#ddd8d0']);
  c.fillStyle = '#ff3323';
  c.fillRect(edge, lane, Math.max(4, board * .37), bh);
  const block = Math.max(8, thin * 4);
  for (const y of [lane - block, front]) {
    c.fillStyle = '#fff';
    c.fillRect(edge - board - 2, y, board * 1.5, block);
    c.fillStyle = '#071529';
    c.fillRect(edge - board + 2, y, board * .65, block);
  }
  text(c, small ? '0' : 'TAKEOFF', edge - board * .4, top + .935 * depth,
    bound(depth * .075, 9, 16), '#fff2df');
  const pad = Math.max(3, depth * .04);
  const pitTop = top + pad;
  const pitH = front - pitTop;
  c.fillStyle = '#563322';
  c.fillRect(pit - pad - 2, top, width + 2 * pad + 4, depth);
  shade(c, pit - pad, top, width + pad * 2, depth, ['#eae4d4','#c5ae8d','#ffecbc','#62503d']);
  c.fillStyle = c.createPattern(sand, 'repeat');
  c.fillRect(pit, pitTop, width, pitH);
  shade(c, pit, pitTop, width, pitH, ['#46240a5c','#f7b45806','#fffbc333','#e7a24830']);
  line(c, pit, pitTop, pit + width, pitTop, '#553612a6', 3);
  line(c, pit + 1, pitTop, pit + 1, front, '#61381477', pad / 2);
  const tape = depth * .175;
  c.fillStyle = ink;
  c.fillRect(pit, front, width, tape);
  c.fillStyle = '#ffda26';
  c.fillRect(pit, front, width, Math.max(2, tape * .14));
  for (let i = 8; i <= 98; i++) {
    const whole = i % 10 === 0;
    if (i % 2 && small) continue;
    line(c, x(i * 10), front, x(i * 10), front + tape * (whole ? .85 : i % 5 ? .24 : .44),
      whole ? gold : '#fff', whole ? 2 : 1);
    if (whole) text(c, i / 10, x(i * 10) + bound(tape * .34, 5, 13), front + tape * .6,
      bound(tape * .63, 9, px * 52), 'white');
  }
}

function shoe(c, x, y, size, color, left) {
  c.save();
  c.translate(x, y);
  c.scale(size / 35, (left ? 1 : -1) * size / 35);
  c.rotate(-.1);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-19, -6);
  c.bezierCurveTo(-8, -12, 1, -6, 0, 1);
  c.bezierCurveTo(-2, 8, -12, 9, -19, 5);
  c.closePath();
  c.fill();
  oval(c, -28, -2, 6.6, 5.7, color);
  for (const dx of [-14, -7]) for (const dy of [-3, 3]) oval(c, dx, dy, 1.4, 1.25, '#25190c91');
  c.restore();
}

function footprints(c, view, you, knox, count, extra) {
  const { x, ground, depth, px, small } = view;
  const size = bound(px * 53, 13, 40);
  const over = knox.toe > 0;
  const color = over ? '#ec2c21' : kits[3];
  const last = you.steps.length - 1;
  const level = i => ground + (i % 2 ? -.058 : .058) * depth;
  for (let i = 1; i <= last; i++) {
    const xpos = x(you.steps[i]);
    const y = level(i);
    c.globalAlpha = i <= count ? 1 : .52;
    shoe(c, xpos + 1, y + 1, size + 3, '#391410bd', i % 2);
    shoe(c, xpos, y, size, i <= count ? '#ffe780' : '#fff', i % 2);
  }
  c.globalAlpha = 1;
  const a = x(you.toe);
  const b = x(knox.toe);
  const y = level(last + 1);
  const sign = small ? 10 : 14;
  c.setLineDash([4, 3]);
  line(c, a, level(last), b - size * .65, y, '#391308bc', 2);
  c.setLineDash([]);
  shoe(c, b, y, size + 4, '#fff', true);
  shoe(c, b, y, size, color, true);
  const radius = extra ? sign * 1.25 : sign;
  const cx = b - size / 2;
  const cy = y - radius - size * .36;
  oval(c, cx, cy, radius + 1.6, radius + 1.6, '#fff');
  oval(c, cx, cy, radius, radius, over ? '#b8141c' : '#c34d0e');
  text(c, '+1', cx, cy, radius * 1.13, '#fff');
}

function arc(c, view, jump, color, dashed) {
  if (jump.mark === null) return;
  const { x, ground, arcHeight, px } = view;
  const from = x(jump.toe), to = x(jump.mark);
  const y = ground + (dashed ? 5 : -4);
  c.beginPath();
  c.moveTo(from, y);
  c.quadraticCurveTo((from + to) / 2, y - arcHeight * 2, to, y);
  c.setLineDash(dashed ? [6, 5] : [2, 6]);
  c.lineCap = 'round';
  c.strokeStyle = '#412915a8';
  c.lineWidth = dashed ? 4 : 5;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth -= 2;
  c.stroke();
  c.lineCap = 'butt';
  c.setLineDash([]);
  const r = bound(px * 28, 8, 24);
  for (const [k, fill] of [[1,ink],[.87,color],[.55,ink],[.24,color]]) oval(c, to, y, r * k, r * .52 * k, fill);
}

function landing(c, view, mark, bib, other) {
  const { x, ground, depth, px, small } = view;
  const side = bib % 2 ? -1 : 1;
  const cx = x(mark);
  const cy = ground + side * .105 * depth;
  const r = bound(px * 33, 7, 24);
  oval(c, cx + r, cy + 2, r, r * .48, '#ffedb988');
  oval(c, cx + r, cy, r, r * .48, '#63371066');
  for (let i = 0; i < 19; i++) {
    const a = i * 34;
    oval(c, cx + r * (1 + Math.cos(a) * .96), cy + r * .46 * Math.sin(a), 1.7, 1.1,
      i % 2 === 0 ? '#6a431581' : '#fff2b1b0');
  }
  const s = bound(depth * .078, 8, small ? 10 : 17);
  const flagY = ground + side * .238 * depth;
  // Opposite pennants keep photo finishes readable, including an exact tie.
  const before = other != null && (mark < other || (mark === other && bib < 3));
  const left = before || cx + s * 2.1 >= view.w ? -1 : 1;
  line(c, cx, cy, cx, flagY, ink, 2);
  c.save();
  c.translate(cx, flagY);
  c.beginPath();
  c.moveTo(0, -s);
  c.lineTo(left * s * 2.1, -s);
  c.lineTo(left * s * 1.7, s);
  c.lineTo(0, s);
  c.closePath();
  c.fillStyle = kits[bib - 1];
  c.fill();
  c.lineWidth = 1.6;
  c.strokeStyle = ink;
  c.stroke();
  text(c, bib, left * s * .92, 0, s * 1.4, ink, 900);
  c.restore();
}

function spray(c, view, mark, slide) {
  const { x, ground, unit } = view;
  c.globalAlpha = 1 - slide ** 3;
  for (let i = 1; i <= 54; i++) {
    const p = i * 2.2;
    const dx = unit * (.13 + slide * (.52 + Math.cos(p) * .71));
    const dy = unit * (Math.sin(p) * .08 - slide * (i % 7 * .19 + .61 - slide * 1.5));
    const r = unit * (.007 + i % 4 * .004);
    oval(c, x(mark) + dx, ground + dy, r, r, ['#f9e4aa','#ba803e','#ffcf78'][i % 3]);
  }
  c.globalAlpha = 1;
}

function athlete(c, view, atlas, bib, p) {
  const { x, ground, unit, arcHeight } = view;
  const { frame, air } = p;
  const scale = unit / 248;
  const cell = (bib - 1) * 30 + frame;
  const cx = x(p.x);
  const cy = ground - air * arcHeight;
  const shadow = unit * (.4 - air * .16);
  oval(c, cx + unit * .2, ground + 3, shadow * 1.26, unit * .04, '#40160d38');
  oval(c, cx + unit * .11, ground + 2, shadow, unit * .025, '#3918083d');
  // The atlas is rigged at the hip, but the officials measure toes and heels.
  const left = cx - (152 + (p.offset ?? 0)) * scale;
  const pivot = p.hip === undefined ? 312 : 184 + p.hip;
  c.drawImage(atlas, cell % 10 * 320, Math.floor(cell / 10) * 336, 320, 336,
    left, cy - pivot * scale, 320 * scale, 336 * scale);
}

function draw(c, view, atlas, state) {
  const { top, x, depth, ground, px, small } = view;
  const { plan, jumps, active, posted, mode, tip } = state;
  const [, , you, knox] = jumps;
  const player = active?.bib >= 3 || mode === 'plan' || mode === 'result';
  if (player) {
    const start = x(-plan.start);
    const lineWidth = Math.max(3, px * 7);
    line(c, start, top + depth * .1, start, top + depth * .84, '#431e0c77', lineWidth + 3);
    line(c, start, top + depth * .1, start, top + depth * .84, gold, lineWidth);
    if (tip?.start) {
      c.setLineDash([7,4]);
      line(c, x(-tip.start), top + depth * .12, x(-tip.start), top + depth * .81, '#a3ffe8', 3);
      c.setLineDash([]);
    }
    if (mode === 'plan') {
      if (knox.mark !== null) arc(c, view, knox, kits[3], true);
      arc(c, view, you, gold, false);
    }
    const count = mode === 'plan' ? 0 : active?.bib === 3 ? active.pose.step : you.steps.length - 1;
    footprints(c, view, you, knox, count, active?.bib === 4 && active.pose.step === 7);
  }
  for (let i = 0; i < posted; i++) {
    const other = (i + 2) % 4;
    if (jumps[i].mark !== null) landing(c, view, jumps[i].mark, i + 1, other < posted ? jumps[other].mark : null);
  }
  if (mode === 'plan') athlete(c, view, atlas, 3, { x: -plan.start, frame: 0, air: 0 });
  if (!active) return;
  const { bib, pose: p } = active;
  const jump = jumps[bib - 1];
  athlete(c, view, atlas, bib, p);
  if (p.slide !== undefined && p.slide < 1 && jump.mark !== null) spray(c, view, jump.mark, p.slide);
  if (p.slide !== undefined && jump.mark === null) {
    const f = small ? 11 : 16;
    const cx = x(jump.toe), cy = ground - view.unit * 1.24;
    c.fillStyle = '#be1121';
    c.fillRect(cx - 2.1 * f, cy - f, 4.2 * f, 2 * f);
    text(c, 'FOUL', cx, cy, f * 1.22, 'white', 900);
  }
}

export async function makeTrack(get) {
  const canvas = get('track');
  const c = canvas.getContext('2d');
  const [atlas, track, sand] = await Promise.all(['athletes', 'mondo', 'sand'].map(load));
  const base = document.createElement('canvas');
  base.className = 'slv-surface';
  base.setAttribute('aria-hidden', 'true');
  canvas.before(base);
  const b = base.getContext('2d');
  const handle = get('handle');
  const board = get('board');
  let view, state;

  function render(next) {
    state = next;
    const { w, h, x, depth } = view;
    c.clearRect(0, 0, w, h);
    draw(c, view, atlas, state);
    if (state.mode !== 'plan') return;
    const at = x(-state.plan.start);
    const margin = handle.offsetWidth / 2 + 5;
    const center = Math.max(at, margin);
    handle.style.left = center + 'px';
    handle.style.bottom = Math.max(5, depth * .068) + 'px';
    handle.style.setProperty('--pin', margin + at - center - 5 + 'px');
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const top = get('stands').offsetHeight;
    const depth = h - top;
    const small = w <= 650 || h < 280;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const origin = w < 650 ? 1415 : 1350;
    const px = w / (origin + 1020);
    const ground = top + depth * .445;
    // Leave space above the apex for the athlete's raised arms.
    const clearance = Math.max(66, ground - board.offsetTop - board.offsetHeight - 8);
    const unit = Math.min(h * .314, w * .103 + (small ? 36 : 0), clearance * .68, 220);
    view = { w, h, top, depth, small, px, unit,
      x: cm => (origin + cm) * px, ground,
      arcHeight: Math.min(unit * .94, h * .205, w * .125, clearance - unit * 1.11) };
    base.width = canvas.width = Math.round(w * ratio);
    base.height = canvas.height = Math.round(h * ratio);
    c.scale(ratio, ratio);
    b.scale(ratio, ratio);
    surface(b, view, track, sand);
    if (state) render(state);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(get('stands'));
  observer.observe(board);
  document.fonts.ready.then(resize);
  return {
    render,
    delta: pixels => Math.round(pixels / view.px),
    hit: (x, y) => x <= view.x(-limits.near) + view.unit && y >= view.ground - view.unit,
  };
}
