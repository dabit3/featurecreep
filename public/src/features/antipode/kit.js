const brass = ['#fff4bd', '#ffdd66', '#efa221', '#bb5612', '#501e15'];
const pine = ['#fff0c5', '#e9ae6f', '#b47241', '#87401d', '#351b19'];
const iron = ['#aab1b4', '#63676d', '#3c4150', '#242031', '#110f1b'];

// Composite ghost pieces once, so overlapping hardware stays translucent.
let ghost;
export function drawPiece(ctx, piece) {
  if (ctx.globalAlpha === 0) return;
  if (ctx.globalAlpha === 1 || typeof OffscreenCanvas === 'undefined') return paint(ctx, piece);
  const { x, y, endX, endY, unit } = piece;
  const m = ctx.getTransform(), s = Math.max(1, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
  const left = x - .25 * unit, top = Math.min(y, endY) - .65 * unit;
  const w = Math.ceil((endX - x + .5 * unit) * s), h = Math.ceil((Math.abs(y - endY) + 1.2 * unit) * s);
  ghost ??= new OffscreenCanvas(w, h);
  if (w > ghost.width) ghost.width = w;
  if (h > ghost.height) ghost.height = h;
  const g = ghost.getContext('2d');
  g.resetTransform();
  g.clearRect(0, 0, ghost.width, ghost.height);
  g.setTransform(s, 0, 0, s, -left * s, -top * s);
  paint(g, piece);
  ctx.drawImage(ghost, 0, 0, w, h, left, top, w / s, h / s);
}

// All dimensions below are in hundredths of one rise.
function paint(ctx, { kind, x, y, endX, endY, far, unit }) {
  const w = (endX - x) * 100 / unit, h = (endY - y) * 100 / unit, mid = w / 2;
  const steel = far ? ['#eafaff', '#a2cde9', '#657eaa', '#30375d', '#99bafb']
    : ['#fff8e2', '#d6d8cf', '#828585', '#434855', '#1e1824'];
  const shadow = far ? '#0b0b22' : '#26191c';
  ctx.save();
  ctx.transform(unit / 100, 0, 0, unit / 100, x, y);
  let seed = 7919;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  function rect(a, b, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(a, b, width, height);
  }

  function disc(a, b, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(a, b, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function tint(g, colors, stops = [0, .17, .52, .86, 1]) {
    stops.forEach((t, i) => g.addColorStop(t, colors[i]));
    return g;
  }
  const finish = (a, b, colors, stops) => tint(ctx.createLinearGradient(0, a, 0, b), colors, stops);

  function beam(a, b, c, d, depth, mat = steel) {
    const length = Math.hypot(c - a, d - b);
    ctx.save();
    ctx.translate(a, b);
    ctx.rotate(Math.atan2(d - b, c - a));
    const z = depth / 2, key = d - b > Math.abs(c - a) ? z : -z;
    rect(0, -z - .8, length, depth + 2.6, shadow);
    rect(0, -z, length, depth, finish(key, -key, mat, [0, .2, .23, .82, .89]));
    if (depth >= 6) {
      // Batch weathering by value; a local seed keeps ghost and built pieces alike.
      for (const tone of ['#1c112640', '#fffad13b']) {
        ctx.fillStyle = tone;
        ctx.beginPath();
        for (let i = 0; i < length * depth / 22; i++) {
          const size = Math.min(length / 3, 1 + rand() * (mat === pine ? 13 : 2.5));
          ctx.rect(rand() * (length - size), rand() * (depth - 1) - z, size, .3 + rand());
        }
        ctx.fill();
      }
      rect(0, -z, length, depth, tint(ctx.createLinearGradient(0, 0, length, 0),
        ['#22122066', '#10081800', '#0e0e2300', '#291c3238', '#150f24a6'], [0, Math.min(.4, 7 / length), .58, .91, 1]));
    }
    ctx.restore();
  }

  function bolt(a, b, r = 2.7) {
    disc(a + .5, b + 1, r + 1, shadow);
    disc(a, b, r, finish(b - r, b + r, steel));
    disc(a - .5, b - .6, r * .38, '#fffbde');
  }

  function lamp(a, b) {
    beam(a - 8, b, a + 8, b, 10, iron);
    disc(a, b, 31, tint(ctx.createRadialGradient(a, b, 0, a, b, 31),
      ['#fff096', '#ff9d18dc', '#ff641039', '#ff641000'], [0, .18, .48, 1]));
    rect(a - 10, b - .65, 20, 1.3, '#ffb93fa6');
    rect(a - 5.5, b - 2.7, 11, 5.4, '#ffffda');
  }

  function deck(a, c, b) {
    const n = Math.ceil((c - a) / 21);
    beam(a, b + 11, c, b + 11, 10, iron);
    beam(a, b + 5, c, b + 5, 10, pine);
    rect(a, b - 1.4, c - a, 3, '#ffe0a1');
    for (let i = 0; i < n; i++) {
      const u = a + (c - a) * i / n;
      if (i % 3 === 1) rect(u, b + 1, (c - a) / n, 8, '#4818294f');
      rect(u, b - 1.4, 1.8, 11, '#281723bd');
      rect(u + 2, b, 1, 8, '#fff4c570');
      if (i % 2 === 0) rect(u + 3, b + 3, 2, 2, shadow);
    }
    for (const u of [a + 7, c - 7]) {
      beam(u, b - 1, u, b + 17, 12, brass);
      bolt(u, b + 9);
    }
  }

  function rail(a, c, b) {
    beam(a, b - 20, c, b - 20, 11, iron);
    beam(a, b - 25, c, b - 25, 3);
    rect(a, b - 17, c - a, 1.8, '#92aaf5');
    const n = Math.max(1, Math.floor((c - a) / 51));
    for (let i = 0; i <= n; i++) {
      const u = a + 8 + (c - a - 16) * i / n;
      beam(u, b - 27, u, b - 4, 12, i === 0 || i === n ? brass : steel);
      bolt(u, b - 19);
    }
    beam(a, b - 3, c, b - 3, 6);
  }

  function reel(a, b) {
    disc(a + 1, b + 2, 17, shadow);
    disc(a, b, 16, finish(b + 16, b - 16, steel));
    disc(a, b, 15, finish(b - 15, b + 15, brass));
    disc(a, b, 11, finish(b + 11, b - 11, iron));
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      disc(a + 8 * Math.cos(angle), b + 8 * Math.sin(angle), 1.6, '#b8b5c7');
    }
    bolt(a, b, 5);
  }

  if (kind === 'stairs' && !far) {
    const n = Math.round(3 + w / 66), dx = w / n, dy = h / (n - 1);
    beam(1, 7 - dy, w - 3, h + 7, 12, iron);
    for (let i = n - 1; i >= 0; i--) {
      const u = i * dx, v = i * dy;
      beam(u + 4, v, u + 4, v - dy + 5, 9, pine);
      beam(u - 2, v + 5, u + dx, v + 5, 10, pine);
      rect(u - 2, v - 1, dx + 2, 2.5, '#ffe3a5');
      rect(u - 2, v, 7, 9, finish(v, v + 9, brass));
      rect(u + dx - 5, v + 4, 2.5, 2.5, shadow);
    }
    beam(1, 11 - dy, w - 2, h + 11, 7);
    for (let i = 0; i < n; i++) bolt((i + .5) * dx, 11 - dy + (i + .5) * dy);
  } else if (kind === 'stairs') {
    const n = Math.round(Math.hypot(w, h) / 25);
    beam(0, -31, w, h - 31, 7);
    for (let i = 0; i < n; i++) {
      const u = w * (i + .5) / n, v = h * (i + .5) / n;
      beam(u + 6, v - 31 + 6 * h / w, u - 6, v - 4 - 6 * h / w, 8, i % 3 ? pine : brass);
    }
    beam(0, -4, w, h - 4, 8);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n - 6 / w;
      bolt(w * t, h * t - 4);
    }
    lamp(w * .78, h * .78 - 30);
  } else if (kind === 'bridge' && !far) {
    const n = 2 * Math.max(2, Math.round(w / 85)), dx = w / n;
    beam(dx, 37, w - dx, 37, 6, iron);
    for (let i = 0; i < n; i++) beam(i * dx + 4, i % 2 ? 37 : 10, (i + 1) * dx - 4, i % 2 ? 10 : 37, 7);
    deck(0, w, 0);
    for (let i = 1; i < n; i++) {
      const b = i % 2 ? 37 : 13;
      beam(i * dx - 7, b, i * dx + 7, b, 10, brass);
      bolt(i * dx, b);
    }
  } else if (kind === 'bridge') {
    rail(0, w, 0);
    lamp(mid, -20);
  } else if (kind === 'ramp' && !far) {
    ctx.transform(1, h / w, 0, 1, 0, 0);
    beam(0, 18, w, 18, 5);
    deck(0, w, 0);
    const n = Math.round(w / 34);
    for (let i = 1; i < n; i++) {
      const u = w * i / n;
      beam(u + 2, -3, u - 4, 17, 7, brass);
      bolt(u - 2, 10, 2);
    }
  } else if (kind === 'ramp') {
    const slope = h / w;
    beam(0, -4, w, h - 4, 9);
    beam(0, -5, w, h - 5, 3, ['#e1ffff', '#aaf9ff', '#79d5fc', '#60b5df', '#448bcb']);
    for (let u = 32; u < w - 42; u += 7) beam(u - 1, u * slope - 4, u + 1, u * slope - 1, 1);
    beam(0, -6, 30, 30 * slope - 6, 11, brass);
    beam(7, 7 * slope - 14, 7, 7 * slope, 10, iron);
    bolt(7, 7 * slope - 6);
    beam(23, 23 * slope - 12, 23, 23 * slope, 4);
    beam(w - 40, h - 40 * slope - 6, w, h - 6, 9, iron);
    beam(w - 36, h - 36 * slope - 6, w - 26, h - 26 * slope - 6, 12, brass);
    reel(w - 14, h - 5);
    lamp(w - 29, h - 27 * slope - 5);
  } else if (kind === 'wall' && !far) {
    rect(mid - 22, h, 44, -h + 14, shadow);
    for (let b = h + 11; b < 0; b += 20) beam(mid - 21, b, mid + 21, b, 18, pine);
    for (const u of [mid - 16, mid + 16]) {
      beam(u, h, u, 14, 8);
      for (let i = 0; i < 5; i++) bolt(u, h + i * 40 + 11);
    }
    for (const b of [h + 26, -12]) {
      beam(mid - 23, b, mid + 23, b, 10, brass);
      for (let i = -1; i <= 1; i++) beam(mid + 10 * i, b + 5, mid + 10 * i + 5, b - 5, 3, iron);
    }
    deck(0, mid + 22, 0);
    deck(mid - 22, w, h);
  } else if (kind === 'wall') {
    rail(0, mid, 0);
    rail(mid, w, h);
    beam(mid + 8, -8, mid + 8, h - 8, 3);
    beam(mid, -8, mid, h - 8, 8, brass);
    for (let i = 8; i < h - 22; i += 8) beam(mid - 4, i + 3, mid + 4, i, 1.6, iron);
    reel(mid, -10);
    reel(mid, h - 12);
    lamp(mid - 15, -21);
  }
  ctx.restore();
}
