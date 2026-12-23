const turn = 2 * Math.PI;
const wave = Math.sin;
const loop = n => n - Math.floor(n);

export async function loadArt() {
  const sprites = ['blossom', 'crane', 'maple', 'wisteria', 'hand'];
  const art = await Promise.all(sprites.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return image;
  }));
  const hand = art.pop();
  return { hand, shades: art.map(image => ({ image, lit: illuminate(image) })) };
}

// Bake transmitted light into the paper once, preserving the pleats, pigment and metal caps.
function illuminate(image) {
  const sheet = document.createElement('canvas');
  const w = sheet.width = image.width;
  const h = sheet.height = image.height;
  const ctx = sheet.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, w, h);
  const pixels = frame.data;
  for (let y = 34; y < h - 34; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
      const light = 1 - Math.min(1, ((x / w - .5) ** 2 + (y / h - .52) ** 2) * 3.8);
      const transmittance = (.44 * red + .4 * green + .16 * blue) / 255;
      const energy = (.46 + .82 * light) * (.23 + transmittance);
      pixels[i] = red * .64 + 239 * energy;
      pixels[i + 1] = green * .32 + (67 + 112 * light) * energy;
      pixels[i + 2] = blue * .32 + 64 * light * energy;
    }
  }
  ctx.putImageData(frame, 0, 0);
  return sheet;
}

// Reuse soft light stamps rather than shading every pixel in each halo on every frame.
const stamps = new Map();
function glow(ctx, x, y, radius, center, edge) {
  const key = center + edge;
  if (!stamps.has(key)) {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 256;
    const brush = stamp.getContext('2d');
    const light = brush.createRadialGradient(128, 128, 0, 128, 128, 128);
    light.addColorStop(0, center);
    light.addColorStop(.47, edge);
    light.addColorStop(1, 'rgba(255, 130, 35, 0)');
    brush.fillStyle = light;
    brush.fillRect(0, 0, 256, 256);
    stamps.set(key, stamp);
  }
  ctx.drawImage(stamps.get(key), x - radius, y - radius, radius * 2, radius * 2);
}

function dot(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, turn);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, color, thickness) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  if (points.length === 4) ctx.lineTo(points[2], points[3]);
  else ctx.bezierCurveTo(...points.slice(2));
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function ring(ctx, x, y, radius, part, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + turn * part);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function air(ctx, match, drift, t) {
  const { width, height, size } = match.field;
  const force = match.force;
  ctx.save();
  for (let i = 0; i < 34; i++) {
    const x = loop(i * .38197 + drift * .045) * width;
    const y = (.33 + .43 * loop(i * .694) + .025 * wave(i + t)) * height;
    ctx.globalAlpha = .51 + .42 * wave(i * 123 + t * 2);
    const r = (i % 3 + 1) * .65;
    glow(ctx, x, y, r * 7, '#ffef6cbd', '#ffb02e4a');
    dot(ctx, x, y, r, '#fff9cb');
  }
  for (let i = 0; i < 27; i++) {
    const x = loop(i * .623 + drift * (.13 + i % 4 * .034)) * width;
    const y = (.1 + loop(i * .1367 + t * (.043 + .008 * (i % 4))) * .82 + .03 * wave(t * 2 + i)) * height;
    const s = (1.9 + i % 5) * Math.min(1.1, size / 140);
    ctx.globalAlpha = .52 + .09 * (i % 5);
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * (.23 + .35 * Math.abs(wave(i + t * 2))), i + t * 1.7, 0, turn);
    ctx.fillStyle = i % 2 ? '#ffe4de' : '#ffabd1';
    ctx.fill();
  }
  ctx.restore();
  // The tapered end trails the gust; its head always points in the current direction.
  ctx.save();
  ctx.scale(match.direction, 1);
  if (match.direction < 0) ctx.translate(-width, 0);
  for (let i = 0; i < 4 + match.count; i++) {
    const length = width * (.13 + .105 * force);
    const x = loop((i * .293 + .19 + drift * match.direction * .56)) * (width + length) - length;
    const y = (.326 + .086 * (i % 5) + wave(t * 1.7 + i * 44) * .038) * height;
    const amp = height * (.02 + .024 * force) * (i % 2 ? -1 : 1);
    const stroke = ctx.createLinearGradient(x, y, x + length, y);
    stroke.addColorStop(0, '#a1dfff00');
    stroke.addColorStop(.73, '#e9fbffce');
    stroke.addColorStop(1, '#e9fbff00');
    ctx.globalAlpha = .55 + .28 * force;
    for (let j = 0; j < 2; j++) {
      const dy = j * (size * .032 + 1);
      line(ctx, [x, y, x + length * .38, y - amp, x + length * .64, y + amp + dy,
        x + length, y + dy], stroke, j ? .8 : 1.35 + force);
    }
  }
  ctx.restore();
}

function tassel(ctx, x, y, s, wind, t) {
  const flutter = wave(t * 6 + x);
  const dx = (wind * .24 + flutter * .019) * s;
  const length = s * (.25 - Math.abs(wind) * .13);
  const mid = y + length * .28;
  const thread = [x, y, x, mid, x + dx * .15, mid, x + dx * .25, mid + s * .024];
  line(ctx, thread, '#5b151d', s * .018);
  line(ctx, thread, '#ffd394', s * .006);
  dot(ctx, x + dx * .25, mid + s * .024, s * .028, '#b42d21');
  dot(ctx, x + dx * .25, mid + s * .018, s * .017, '#ffcf60');
  for (let j = -3; j < 4; j++) {
    const tip = y + length + .018 * s * wave(t * 5 + j);
    line(ctx, [x + dx * .25, mid + s * .045, x + dx * .67 + j * s * .009, mid + length * .4,
      x + dx * .68 + j * s * .007, tip + s * .027 * flutter, x + dx + j * s * .01, tip],
    ['#731933', '#e0472a', '#f98a46', '#ffcd79', '#da3520', '#a52e20', '#7c1a21'][j + 3], s * .012);
  }
}

function hang(ctx, match, i, shade, t, hint, age) {
  const { size: s, height, anchors } = match.field;
  const { x, y } = match.wick(i);
  const anchor = anchors[i];
  const lit = match.lit[i];
  const bloom = lit ? (match.reduced ? 1 : Math.min(1, (match.time - lit + age) * 3.5)) : 0;
  const wind = match.direction * (.3 + .7 * match.force);
  ctx.save();
  ctx.translate(x, y);
  const eave = match.field.portrait ? .144 : .07;
  ctx.rotate(Math.atan2(anchor.x - x, y - height * eave));
  const top = -s * 1.115;
  const knot = top - s * .045;
  const length = Math.hypot(anchor.x - x, y - height * eave);
  const cord = [0, -length, 0, top + 1];
  line(ctx, cord, '#230e23', Math.max(2.6, .024 * s));
  line(ctx, cord, '#ac4524', Math.max(1.6, .014 * s));
  line(ctx, [-.004 * s, -length, -.004 * s, top], '#f4bc7f', Math.max(.6, .005 * s));
  for (let n = 0; n < 3; n++) {
    dot(ctx, 0, knot - n * .038 * s, (n === 1 ? .029 : .018) * s, n === 1 ? '#9b1a2a' : '#ffcb7c');
  }
  if (lit) {
    ctx.globalAlpha = bloom;
    glow(ctx, 0, -s * .62, s * 1.39, '#ffca28cb', '#ff7c1d4f');
    ctx.globalAlpha = 1;
  }
  tassel(ctx, s * .118, -s * .135, s, wind, t + i);
  const wick = [0, -.14 * s, 0, 0];
  line(ctx, wick, '#2a1222', s * .036);
  line(ctx, wick, '#f6c385', s * .018);
  const bounds = [-.44 * s, top, .88 * s, s];
  if (bloom < 1) ctx.drawImage(shade.image, ...bounds);
  if (lit) {
    ctx.globalAlpha = bloom;
    ctx.drawImage(shade.lit, ...bounds);
    ctx.globalAlpha = 1;
    if (bloom < 1) glow(ctx, 0, -.62 * s, s, '#ffeda9ca', '#ffcd5777');
    glow(ctx, 0, 0, .19 * s, '#fffca4', '#ff821b70');
    dot(ctx, 0, 0, Math.max(2.5, .023 * s), '#fffaac');
  } else {
    const r = Math.max(5.5, s * .046);
    glow(ctx, 0, 0, r * 3.4, '#340e1d', '#140d24a7');
    dot(ctx, 0, 0, r, '#311628');
    ring(ctx, 0, 0, r, 1, '#ffe3a5', 1.5);
    dot(ctx, 0, 0, r * .38, '#fff1ca');
    if (hint || match.target?.lamp === i) {
      const a = r * (2 + wave(t * 4) * .19);
      ring(ctx, 0, 0, a, 1, '#ffdb8a', 2);
      line(ctx, [-r, a + r, 0, a + r * .33], '#fff2c0', 2.5);
      line(ctx, [r, a + r, 0, a + r * .33], '#fff2c0', 2.5);
    }
  }
  ctx.restore();
}

function pool(ctx, match, i, age) {
  const { size, height } = match.field;
  const wick = match.wick(i);
  ctx.save();
  ctx.globalAlpha = match.reduced ? 1 : Math.min(1, (match.time - match.lit[i] + age) * 2);
  glow(ctx, wick.x, wick.y - .5 * size, size * 2.3, '#ffb05255', '#ff72242c');
  ctx.translate(wick.x, height * .876);
  ctx.scale(1, .28);
  glow(ctx, 0, 0, size * 1.22, '#ff9e4a8c', '#ff6a2438');
  ctx.restore();
}

function flame(ctx, match, s, t) {
  const hot = match.phase === 'playing';
  const gust = match.cupped ? .015 : match.force * (match.sheltered ? .25 : 1);
  const flicker = wave(19 * t) + .47 * wave(37 * t + .2);
  const risk = hot ? match.risk : 0;
  const size = s * (hot ? 1 : .82) * (1 + flicker * .05 - risk * (.51 + .19 * wave(47 * t)));
  const lean = match.direction * (gust * .75 + risk * .8);
  ctx.save();
  ctx.scale(size, size);
  ctx.translate(0, .055);
  glow(ctx, 0, -.45, 2.52, '#fff091df', '#ff761e48');
  glow(ctx, 0, -.31, 1.3, '#fff567ff', '#ff5a1588');
  ctx.rotate(lean * .66);
  ctx.translate(0, .08);
  const tongue = ctx.createLinearGradient(0, 0, 0, -1);
  tongue.addColorStop(0, '#8cd6ff');
  tongue.addColorStop(.15, '#fff8b5');
  tongue.addColorStop(.52, '#ffd03d');
  tongue.addColorStop(.87, '#ff7110');
  tongue.addColorStop(1, '#ff4400a6');
  for (const layer of [tongue, '#fffcdd']) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-.43, -.07, -.11, -.57, lean * .26 + flicker * .1, -1.14);
    ctx.bezierCurveTo(lean * .29 - .08, -.79, .57, -.17, 0, 0);
    ctx.fillStyle = layer;
    ctx.fill();
    ctx.scale(.54, .7);
  }
  ctx.restore();
  if (match.reduced) return;
  for (let i = 0; i < 8; i++) {
    const p = loop(t * (1.35 + .13 * i) + .7 * i);
    const x = s * p * (lean * 1.5 + wave(3 * p + i) * .5);
    dot(ctx, x, -s * (.28 + p * 1.9), (1 - p) * s * .054, '#ffe683');
  }
}

function smoke(ctx, size, direction, t) {
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const p = loop(t * .87 + .2 * i);
    const x = size * (wave(i + p * 4) * .08 + p * direction * .41);
    const y = size * (-.18 - p * .7);
    ctx.globalAlpha = .24 * (1 - p);
    line(ctx, [x, y, x + size * .17, y - size * .1, x - size * .1, y - size * .16,
      x + direction * size * .11, y - size * .23], '#d7dcef', size * (.009 + p * .035));
  }
  ctx.restore();
}

function matchstick(ctx, match, hand, t, age) {
  const { width, height, size, portrait } = match.field;
  const { x, y } = match.tip;
  const ready = match.phase === 'ready';
  const dropped = match.phase === 'burned';
  const out = match.phase === 'blown';
  const won = match.phase === 'won';
  if ((dropped || won) && (age > .86 || match.reduced)) return;
  const s = Math.min(.156 * height, (portrait ? .19 : .108) * width);
  const scale = Math.max(s * 2.46 / hand.width, .81 * height / (hand.height - 69));
  const left = s * match.remaining / match.court.duration;
  const burnt = (s - left) * .64;
  const wood = Math.max(3, s * .057);
  const drop = match.reduced ? 0 : dropped ? age * age * height * 2 : won ? age * age * height : 0;
  ctx.save();
  ctx.translate(x, y + drop);
  if (dropped) ctx.rotate(age * 6);
  ctx.save();
  ctx.rotate(-.44);
  const grain = ctx.createLinearGradient(-wood * .5, 0, wood * .5, 0);
  grain.addColorStop(0, '#a24b1b');
  grain.addColorStop(.42, '#ffce76');
  grain.addColorStop(.67, '#ffedb3');
  grain.addColorStop(1, '#c57733');
  line(ctx, [0, -burnt, 0, left + scale * 8], '#1b0d15', wood * 1.32);
  line(ctx, [0, 0, 0, left + scale * 8], grain, wood);
  if (burnt > 0) {
    line(ctx, [0, -burnt, 0, 0], '#402329', wood);
    line(ctx, [-wood * .15, -burnt, 0, 0], '#895646', wood * .25);
    for (let j = 1; j * .067 * s < burnt; j++) {
      line(ctx, [-wood * .41, -j * .067 * s, wood * .4, -j * .067 * s + 1], '#130e18', 1);
    }
  }
  dot(ctx, 0, -burnt, wood * .86, ready ? '#dd3b19' : '#37212a');
  if (!out) {
    line(ctx, [0, -Math.min(burnt, wood), 0, wood * .69], '#ff6316', wood);
    dot(ctx, 0, 0, wood * .48, '#fff9ae');
  }
  ctx.restore();
  if (!dropped) {
    const handX = Math.sin(.44) * left;
    const handY = Math.cos(.44) * left;
    ctx.drawImage(hand, handX - 34 * scale, handY - 69 * scale,
      hand.width * scale, hand.height * scale);
    if (!out) glow(ctx, handX, handY, s * .71, '#ff9b4559', '#ff601a1e');
  }
  if (!ready && !match.reduced) smoke(ctx, s, match.direction, t);
  if (!out && !dropped) flame(ctx, match, Math.max(21, s * .4), t);
  const r = Math.max(18, size * .165);
  if (match.phase === 'playing' && match.cupped) {
    ring(ctx, 0, -r * .4, r * 1.58, 1, '#baf7ff', 2.4);
    glow(ctx, 0, -r * .4, r * 1.68, '#c1fff900', '#a5ebff32');
  }
  if (match.phase === 'playing' && match.risk > .08) {
    ring(ctx, 0, 0, r * 1.14, 1, '#460316a6', 5);
    ring(ctx, 0, 0, r * 1.14, match.risk, '#ff643f', 4);
  }
  ctx.restore();
}

export function garden(canvas, art) {
  const ctx = canvas.getContext('2d');
  let elapsed = 0;
  let drift = 0;
  let age = 0;

  return function paint(match, delta, hint) {
    const { width, height, size } = match.field;
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(2200000 / (width * height)));
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    if (!match.reduced) {
      elapsed += delta;
      drift += delta * match.direction * (.26 + .89 * match.force);
    }
    age = ['playing', 'ready'].includes(match.phase) ? 0 : age + delta;
    const t = match.reduced ? 0 : elapsed;
    air(ctx, match, drift, t);
    for (let i = 0; i < 4; i++) if (match.lit[i]) pool(ctx, match, i, age);
    const guide = hint ? match.hint() : -1;
    art.shades.forEach((shade, i) => hang(ctx, match, i, shade, t, guide === i, age));
    matchstick(ctx, match, art.hand, t, age);
    if (match.holding >= 0 && match.phase === 'playing') {
      const { x, y } = match.wick(match.holding);
      const r = Math.max(15, size * .124);
      ring(ctx, x, y, r, 1, '#30182ccc', 5.5);
      ring(ctx, x, y, r, match.ignition, '#fff3ae', 3.5);
    }
  };
}
