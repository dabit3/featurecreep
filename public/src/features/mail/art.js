export const colors = ['#ffc12d', '#ff3346', '#ab68ff', '#16d9ce', '#ff7919',
  '#ff67c3', '#3797ff', '#92e638', '#ffd468'];

// The wax and the inlaid brass plaques share the same silhouettes.
const seals = [
  'M12 0 15.5 7.7 24 9 17.8 15 19.4 23.6 12 19.4 4.6 23.6 6.2 15 0 9 8.5 7.7Z',
  'M12 22C-11 8 5-5 12 6C19-5 35 8 12 22Z',
  'M22 17A11 11 0 1 1 9 1A11 11 0 0 0 22 17Z',
  'M6 10Q15-1 24 12Q15 25 6 14L0 20 1 12 0 4Z M19 10a1.8 1.8 0 1 0 0 .1Z',
  'M10 0H21L14 9H22L6 24 10 14H2Z',
  'M9 6C7-2 17-2 15 6C22-1 27 9 19 11C28 11 24 22 17 17C22 25 10 27 12 19C9 27-1 21 6 16C-2 19-3 7 5 10C-2 4 6-1 9 6Z M12 8.5a3 3 0 1 0 .01 0Z',
  'M10.5 8a4 4 0 1 1 3 0V10H18V13H13.5V19Q18 18 19 16L17 15 23 13 22 19 21 18Q18 22 12 24Q6 22 3 18L2 19 1 13 7 15 5 16Q6 18 10.5 19V13H6V10H10.5Z M12 3a1.5 1.5 0 1 0 .01 0Z',
  'M7 21C-4 14 0 5 4 7L9 17C1 1 8 1 9 4L11.5 16C7-3 17-3 12.5 16L15 4C16 1 23 1 15 17L20 7C24 5 28 14 17 21L18 23H6Z',
  'M1 22 17 6 6 14Q8 1 24 0Q24 7 19 12L15 12 18 14Q16 18 8 18L3 24Z',
];

export function disc(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function gradient(g, stops) {
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

export function tile(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  paint(canvas.getContext('2d'), canvas.width, canvas.height);
  return canvas;
}

export function sprite(ctx, img, x, y, w, h = w * img.height / img.width) {
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
}

export function text(ctx, label, x, y, size, color = '#fff9da', edge = '#072b44') {
  ctx.font = '700 ' + size + 'px MailRound, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = size * 0.21;
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

function imprint(ctx, n, x, y, d) {
  ctx.save();
  ctx.translate(x - d / 2, y - d / 2);
  ctx.scale(d / 24, d / 24);
  const path = new Path2D(seals[n]);
  ctx.strokeStyle = '#321525b3';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.fillStyle = '#fffde5';
  ctx.fill(path, 'evenodd');
  ctx.restore();
}

// Re-glaze only the blue enamel. Retain the metal, barnacles, enamel
// scratches, shadow and white reflections of the original casting.
function enamel(ctx, w, h, source, i) {
  ctx.drawImage(source, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  const rgb = colors[i].slice(1).match(/../g).map(v => parseInt(v, 16) / 255);
  const p = pixels.data;
  for (let n = 0; n < p.length; n += 4) {
    const blue = p[n + 2] - p[n];
    if (blue <= 0) continue;
    const shade = p[n];
    for (let k = 0; k < 3; k++) p[n + k] = shade + rgb[k] * blue * 1.19;
  }
  ctx.putImageData(pixels, 0, 0);
  imprint(ctx, i, 0.5 * w, 0.651 * h, w * 0.344);
}

function envelope(ctx, w, h, source, i) {
  ctx.drawImage(source, 0, 0, w, h);
  const r = w * 0.226;
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = colors[i];
  ctx.beginPath();
  for (let j = 0; j <= 100; j++) {
    const t = j * Math.PI / 50;
    const d = r * (1 + 0.045 * Math.sin(t * 7) + 0.025 * Math.cos(t * 11));
    ctx.lineTo(Math.cos(t) * d, Math.sin(t) * d);
  }
  ctx.shadowColor = '#501b06';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 7;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, -r, 0, r), [
    [0, '#ffffffad'], [0.24, '#ffffff02'], [0.78, '#47040d45'], [1, '#1d061492'],
  ]);
  ctx.fill();
  disc(ctx, 0, 0, r * 0.91, '#2600155c');
  disc(ctx, 0, 2, r * 0.85, colors[i]);
  disc(ctx, 0, 2, r * 0.85, '#26040838');
  imprint(ctx, i, 0, 3, r * 1.43);
}

function glass(ctx, w) {
  const r = w * 0.47;
  ctx.translate(w / 2, w / 2);
  disc(ctx, 0, 0, r, gradient(ctx.createRadialGradient(0, 0, 0, 0, 0, r), [
    [0, '#0068a6a0'], [0.54, '#76e6ff40'], [0.82, '#acefff2c'],
    [0.90, '#75fbd849'], [0.95, '#fad1ff67'], [0.99, '#f5fdfff2'], [1, '#97fffe2d'],
  ]));
  for (const [a, b, s, c, offset] of [
    [-2.95, -1.59, .073, '#fffdd6bc', .91], [-2.39, -1.82, .062, '#ffffff', .84],
    [-1.44, -0.13, .053, '#95faffae', .925], [-1.37, -0.79, .025, '#fcabf6', .87],
    [.11, 1.14, .072, '#ffa5ef83', .897], [.62, 1.53, .04, '#ffead8f2', .953],
    [1.6, 2.76, .043, '#8affebdb', .935], [2.12, 2.84, .017, '#fcf995e6', .874],
  ]) {
    ctx.lineWidth = r * s;
    ctx.strokeStyle = c;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * offset, a, b);
    ctx.stroke();
  }
  disc(ctx, -r * .69, -r * .37, r * .085, '#ffffffed');
  disc(ctx, r * .55, r * .58, r * .05, '#ffffffd4');
}

function sucker(ctx) {
  disc(ctx, 32, 35, 29, '#8f2315');
  disc(ctx, 32, 31, 29, gradient(ctx.createLinearGradient(0, 2, 0, 62), [
    [0, '#fff6cf'], [.29, '#ffb58b'], [.67, '#ff8962'], [1, '#d54428'],
  ]));
  disc(ctx, 33, 31, 16, gradient(ctx.createLinearGradient(0, 10, 0, 48), [
    [0, '#690b08'], [.6, '#be4028'], [1, '#ffb687'],
  ]));
  disc(ctx, 21, 11, 4, '#fff8dbb8');
}

// Overlapping rounded strips keep the wet skin continuous through a bend,
// without clipping hundreds of textured draws to a new path every frame.
function strip(ctx, w, h, source, i) {
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, [w * .37, w * .49, w * .49, w * .37]);
  ctx.clip();
  ctx.drawImage(source, i * 60, 0, 90, source.height, 0, 0, w, h);
}

export async function loadArt() {
  const art = {};
  const images = ['head', 'worry', 'wink', 'bag', 'skin', 'boat', 'sky', 'letter', 'light',
    'mailbox', 'pier', 'deep', 'harbor', 'quill'];
  await Promise.all(images.map(async key => {
    const img = new Image();
    img.src = new URL('./art/' + key + '.webp', import.meta.url).href;
    await img.decode();
    art[key] = img;
  }));
  art.boxes = colors.map((_, i) => tile(288, 298, (c, w, h) => enamel(c, w, h, art.mailbox, i)));
  art.mail = colors.map((_, i) => tile(320, 193, (c, w, h) => envelope(c, w, h, art.letter, i)));
  art.bubble = tile(270, 270, glass);
  art.cup = tile(64, 64, sucker);
  art.strips = Array.from({ length: 16 }, (_, i) => tile(80, 158, (c, w, h) => strip(c, w, h, art.skin, i)));
  return art;
}
