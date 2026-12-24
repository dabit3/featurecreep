const ink = '#040e24', pearl = '#f1ffff', gold = '#ffd481';

// The oars drive first. The rudders tuck in a little later, then open for the glide.
function pose(stroke) {
  const push = Math.sin(Math.PI * stroke ** 1.85) ** 2;
  const tuck = Math.sin(Math.PI * stroke ** 1.23) ** 2;
  function pair(x, y, thigh, a, shin, b, size) {
    const kneeX = x + thigh * Math.cos(a), kneeY = y + thigh * Math.sin(a);
    const footX = kneeX + shin * Math.cos(b), footY = kneeY + shin * Math.sin(b);
    return { x, y, kneeX, kneeY, footX, footY, a, b, thigh, shin, size };
  }
  return [
    pair(4, -8, 15, -.54 + .26 * tuck, 15, -1.36 + .15 * push, .67),
    pair(3.8, -1, 21, -.53 + .77 * push, 22, .1 + .52 * push + .35 * tuck, 1),
    pair(4, 4, 20, .69 + .19 * push, 26, 1.14 + .2 * tuck, .91),
  ];
}

// Front, middle, rear; each pair is left then right in local coordinates.
export function feet(stroke) {
  return pose(stroke).flatMap(({ footX, footY }) => [[-footX, footY], [footX, footY]]);
}

function paint(c, path, fill, edge, width) {
  if (typeof path === 'string') path = new Path2D(path);
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke(path);
  }
}

function oval(c, x, y, rx, ry, color, angle = 0) {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  paint(c, path, color);
}

function wash(gradient, ...colors) {
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

// Cache the enamel and caustics, leaving the joints and feelers free to move.
function plate(w, h, scale, draw) {
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  c.lineJoin = c.lineCap = 'round';
  draw(c);
  return canvas;
}

function glow(c, x, y, radius, ...colors) {
  oval(c, x, y, radius, radius, wash(c.createRadialGradient(x, y, 0, x, y, radius), ...colors));
}

function meniscus(c) {
  c.scale(1, .61);
  glow(c, 0, 0, 9, '#031632', '#071837e8', '#264d99c7', '#45ceff53', '#69cfff00');
  const sky = wash(c.createLinearGradient(-6, -3, 5, 2),
    '#3b79e300', '#bfd6ff', '#a7fcff', '#4670f1', '#3a68d200');
  paint(c, 'M-7 0C-5-7 5-8 7-1Q3-3 1-.9Q-3-3-7 0', sky);
  glow(c, -.8, -3, 4.7, '#f6ffff', '#74d8ffa0', '#539bff00');
  paint(c, 'M-6-2Q-4-5 2-4L.2-3.6Q2-4 4-3Q0-2-1-1.5L0-2Q-4-2.7-6-2', pearl);
  paint(c, 'M-6.6 1Q-2 8 5 3Q-3 10-6.6 1', '#77eeff');
  paint(c, 'M-8 0Q-7-5-2-6M-6 5Q-2 8 3 6M4-5Q7-3 7 0', null, '#adeeff91', .39);
  paint(c, 'M-2 4.4Q3 4 6 1Q1 7-2 4.4', '#c0fff9');
  oval(c, 3.7, 3.3, 1.5, .51, pearl, -.54);
}

function shell(c) {
  const light = (a, b, ...colors) => wash(c.createLinearGradient(a, -4, b, -2), ...colors);
  const blue = light(-6, 6, '#0a254a', '#52efe5', '#3577af', '#091b40', ink, '#389fc9');
  const pearlEdge = light(-5, 6, '#5cefee', pearl, '#25d3e1', '#44589c', '#a0f7ff');
  const amber = light(-5, 5, '#b46b3c', '#fffdc4', gold, '#aa5123', '#ffeead');
  glow(c, 2, 7, 16, '#020920b0', '#0409216c', '#04092100');
  oval(c, 2, 6, 6, 21, '#01092033');
  glow(c, -1, -5, 17, '#35f9ffac', '#20bdff47', '#327bff00');
  // Veined wings folded over the abdomen.
  paint(c, 'M-5 2Q-6 22 0 28Q5 23 5 2Z', blue, ink, 1.4);
  paint(c, 'M-3 21Q0 24 3 21Q0 26-3 21M-2 24Q0 26 2 24Q0 30-2 24', amber);
  paint(c, 'M-5 1C-7 9-4 20 .2 25C4 21 6 10 5 1Z', blue, ink, .98);
  paint(c, 'M-4 2Q2 9 .2 24Q2 13 5 4L0 7Z', '#021737');
  paint(c, 'M-4 4Q-2 8 .2 24Q-5 14-4 4', pearlEdge);
  paint(c, 'M4 4Q6 13 .2 25Q3 19 4 4', pearlEdge);
  paint(c, 'M-5 5Q-3 17 .2 25Q-5 19-5 5', '#8084fa');
  paint(c, 'M-4 6C1 10-1 19 .3 23Q0 11 4 6Q0 12-4 6', amber);
  paint(c, 'M-5 6C-6 12-2 16 .2 23M4 7Q3 13-1 18M-4 11Q-1 15 2 17M-2 19Q2 18 3 14', null, '#affdfa91', .33);
  paint(c, 'M-3 8Q-4 11-2 15Q-3 11-3 8M4 10L3 16L4 13Z', pearl);
  glow(c, -2, 11, 4, '#a3fff3b2', '#36c3f800');
  // Thorax, collar and the crest catching the light.
  const jade = wash(c.createRadialGradient(-2, -4, .4, 0, -1, 8),
    pearl, '#67f7ee', '#119894', '#052343', '#090d25', '#3c71a2');
  paint(c, 'M-4-11C-9-4-7 5 0 8C6 6 9-4 4-11Z', jade, ink, 1.45);
  paint(c, 'M-4-9Q-11 2 0 7Q-7 1-4-9', pearl);
  paint(c, 'M4-9Q10 2 0 7Q8 0 4-9', '#6afff3');
  paint(c, 'M-4-7Q-.3-4 0 5Q2-5 4-7L.1-5Z', '#a6f6edb3');
  paint(c, 'M-5-6Q0-1 5-6Q1-2 0 1Q-1-2-5-6', amber);
  paint(c, 'M-2-6Q-5-3-3 1Q-4-4-2-6M2 0L1 4L3-1Z', pearl);
  paint(c, 'M-5-10Q0-5 5-10Q3-13 0-13Q-4-13-5-10', pearlEdge, ink, .95);
  paint(c, 'M-5-10Q0-6 5-10Q1-3-5-10', amber);
  // Head, amber compound eyes and a pair of pinprick catchlights.
  paint(c, 'M-2-19Q0-20 2-19C7-16 4-11 0-11C-5-11-6-17-2-19Z', pearlEdge, ink, 1.55);
  paint(c, 'M-3-16Q-1-21 2-17Q0-18-3-16M-2-14Q0-12 3-15Q1-10-2-14', blue);
  paint(c, 'M-1-18Q1-17 0-13Q-2-16-1-18', pearl);
  for (const s of [-1, 1]) {
    const x = s * 4.34;
    const eye = wash(c.createRadialGradient(x - .47, -16.4, 0, x, -15, 3),
      '#fffdda', '#fcad43', '#892c24', '#180e2b', '#ed9e4a');
    oval(c, x, -15, 2.67, 3.61, ink, -.35 * s);
    oval(c, x, -15.3, 2, 2.9, eye, -.35 * s);
    oval(c, x - .5, -16.7, .94, .66, pearl, -.48);
    oval(c, x + .6, -16.1, .28, .33, '#fff0a6');
    for (let i = 0; i < 3; i++) oval(c, s * (4.8 - i * .53), .8 + i * 2.6, .42, .82, amber, .42 * s);
  }
  glow(c, -2, -4, 6, '#fffdea', '#c6fff96a', '#13deff00');
  paint(c, 'M-2-7Q-2-4-5-4Q-2-4-2-1Q-2-4 1-4Q-2-4-2-7', pearl, pearl, .33);
  oval(c, -.05, 4.5, .56, .97, '#d9ffff');
}

function femur(c) {
  c.translate(-10, 0);
  const sheen = wash(c.createLinearGradient(0, 0, 20, 0), '#3277a7', '#b7fffd', '#22b8d5', '#feffea', gold);
  paint(c, 'M0-1Q2-2.8 7-2Q15-1.4 20-.8L20 .7Q13 .1 7 .6Q2 2 0 1Z', ink, ink, 1);
  paint(c, 'M0-1Q4-3 8-1.8L20-.8L20 .2Q9-1 5 0L1 1Z', sheen);
  paint(c, 'M1-1Q6-2 17-.9Q6-1.3 1 .5', pearl);
  paint(c, 'M6-2.3L5 .9L5.7 .6Z', '#166884');
  oval(c, 20, 0, 1.8, 1.55, ink);
  oval(c, 19.9, -.37, 1.39, .99, '#dc9153');
  oval(c, 19.6, -.66, 1.13, .72, '#fffbc1');
  oval(c, 19, -.94, .71, .49, pearl);
}

function tibia(c, { shin, size }) {
  c.translate(-18, 0);
  c.save();
  c.translate(shin, 0);
  c.scale(1.1 * size, 1.15 * size);
  meniscus(c);
  c.restore();
  c.scale(shin / 20, 1);
  const sheen = wash(c.createLinearGradient(0, 0, 20, 0), '#6897af', pearl, '#90edff', '#75e7ef', '#3e659f');
  paint(c, 'M0-1Q12-1.4 19-.5L23 .8L17 .38Q10 .08 0 1Z', ink, ink, .63);
  paint(c, 'M0-1Q13-1.65 21 .1Q11-.52 0 .29Z', sheen);
  paint(c, 'M1-1L6-1L2-.5Z', gold);
}

function leg(c, { x, y, a, b, kneeX, kneeY, thigh }, upper, lower) {
  c.save();
  c.translate(kneeX, kneeY);
  c.rotate(b);
  c.drawImage(lower, -1, -7, 38, 14);
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.drawImage(upper, -.15 * thigh, -4, 1.3 * thigh, 8);
  c.restore();
}

function feeler(c) {
  c.translate(-6, 12);
  const silk = wash(c.createLinearGradient(0, 0, 10, -24), '#61bfdc', pearl, '#6ccfeb', gold);
  paint(c, 'M-1 0Q-.1-5 4.6-11Q5-19 12-24Q6-18 5.6-10Q1-5 1 0Z', silk, ink, .54);
  paint(c, 'M0 0Q1-7 5-10Q6-20 12-24', null, silk, .74);
  glow(c, 12, -24, 2.8, '#ffdf91bd', '#fca65300');
  oval(c, 12, -24, .67, 1.48, gold, .86);
  oval(c, 12.52, -24.59, .56, .68, pearl);
}

const layers = {};
export function drawStrider(ctx, stroke, time) {
  // Slightly oversample, caching half-step resolutions so rotation doesn't rebuild the art.
  const { a, b } = ctx.getTransform();
  const scale = Math.max(1, Math.min(6, Math.round(Math.hypot(a, b) * 2.5 + 1e-5) / 2));
  const art = layers[scale] ??= {
    body: plate(38, 60, scale, shell),
    upper: plate(26, 8, scale, femur),
    lower: pose(0).map(p => plate(38, 14, scale, c => tibia(c, p))),
    feeler: plate(18, 30, scale, feeler),
  };
  const legs = pose(stroke);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';
  const shade = new Path2D();
  for (const s of [-1, 1]) {
    for (const { x, y, kneeX, kneeY, footX, footY, a, b } of legs) {
      const dx = -s * Math.sin((a + b) / 2), dy = Math.cos((a + b) / 2);
      shade.moveTo(s * x + 2 - 2 * dx, y + 4 - 2 * dy);
      shade.lineTo(s * kneeX + 1.4 - dx, kneeY + 2.6 - dy);
      shade.lineTo(s * footX, footY);
      shade.lineTo(s * kneeX + 1.4 + dx, kneeY + 2.6 + dy);
      shade.lineTo(s * x + 2 + 2 * dx, y + 4 + 2 * dy);
    }
  }
  paint(ctx, shade, '#0108275a');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    legs.forEach((p, i) => leg(ctx, p, art.upper, art.lower[i]));
    ctx.translate(2, -17);
    ctx.rotate(.075 * Math.sin(time * 2.3 + side) + .027 * Math.sin(time * 5.5));
    ctx.drawImage(art.feeler, -3, -27, 18, 30);
    ctx.restore();
  }
  ctx.drawImage(art.body, -19, -30, 38, 60);
  ctx.restore();
}
