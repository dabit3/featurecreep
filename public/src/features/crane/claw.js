// One tile is 100 model units. Bake the material passes once, not per frame.
let parts;
const chainSpan = 23 * 10;

function canvas(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  return sheet;
}

// Fine tool marks on the castings, stable as each part moves.
function patina() {
  const sheet = canvas(64, 64);
  const c = sheet.getContext('2d');
  const pixels = c.createImageData(64, 64);
  let seed = 17;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = random() < 0.7 ? 0 : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 30 * random() ** 2;
  }
  c.putImageData(pixels, 0, 0);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = i % 3 ? '#30161029' : '#fff7c438';
    c.fillRect(random() * 64, random() * 64, random() ** 2 * 18, 1);
  }
  return sheet;
}

const brass = '63311d f49743 fff9c5 f7c365 a55a28 6a3421 b6773c ffd88d fffde6 b88039 59301f';
const chrome = '495268 f7bf78 fff5d6 97adba 425061 1c2838 687883 d7edf9 ffffff 9fc2dc 44576b';
const goldEdge = 'fff0b1 c18340 713421 3b1a17 cb7b38 ffea97';
const edges = 'f4ffff a8c3db 506274 202332 9c7b5e fff2c8';
const enamel = '31202c a01911 ff5a20 ff9f54 ed2410 c10c14 98021a 46061c 80011a c91b2a ff8476 611225';
const teal = 'acdddf 377584 18515d 0d394a 102532 331e20 97603c';
const deep = '#17202b';

function colors(g, palette) {
  const stops = palette.split(' ');
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), '#' + color));
  return g;
}

function band(c, x, y, u, v, palette) {
  return colors(c.createLinearGradient(x, y, u, v), palette);
}

function finish(c, path, fill, line, width) {
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke(path);
  }
}

function shape(c, d, ...style) {
  finish(c, new Path2D(d), ...style);
}

function oval(c, x, y, rx, ry, ...style) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  finish(c, p, ...style);
}

function flare(c, x, y, w, h, palette) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.fillStyle = colors(c.createRadialGradient(0, 0, 0, 0, 0, 1), palette);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function glint(c, x, y, r) {
  flare(c, x, y, r, r, 'fffffada fff3b33b ffd08200');
  flare(c, x, y, r * 1.5, 1, 'ffffff ffffea8a ffffea00');
  flare(c, x, y, 1, r * 0.7, 'ffffff ffffea70 ffffea00');
}

function pin(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 10, r / 10);
  flare(c, 0, 2, 13.8, 13.8, '100d1a 100c18ef 100c18ef 100c18c0 100c1800');
  oval(c, 0, 0, 10, 10, band(c, 3, -10, -4, 9, edges), deep, 1);
  oval(c, 0, 0, 8.2, 8.2, band(c, -4, -8, 3, 7, '0d1221 513525 9d672b 23131b 6b7881'), '#f1ce91', 0.6);
  oval(c, 0, 0, 6.4, 6.4, band(c, -5, -5, 4, 6, goldEdge));
  oval(c, 0, 0, 5, 5, band(c, 2, -5, -2, 6, 'fff8c9 fdc575 8f4620 ffbb51'));
  shape(c, 'M-3 2.8L3.8 -1.7', null, '#fada91', 1.3);
  shape(c, 'M-3.4 2.3L3.4 -2.3', null, '#391719', 1.7);
  oval(c, 1, -3.5, 2.1, 0.8, '#ffffe4');
  glint(c, -5.2, 6.9, 3.2);
  c.restore();
}

// Rolled lip with a slightly visible top face.
function rim(c, y, r, h, metal = brass) {
  c.save();
  c.translate(0, y);
  c.scale(r / 40, h / 8);
  shape(c, 'M-40 0Q-40 -5 0 -5T40 0V8Q40 13 0 13T-40 8Z', band(c, -40, 0, 40, 0, metal));
  oval(c, 0, 0, 40, 5, band(c, -31, 0, 38, 0, metal));
  shape(c, 'M-40 0C-39 7 39 7 40 0', null, '#fff6cfea', 1.1);
  shape(c, 'M-40 2C-39 9 39 9 40 2', null, '#2a0f0f78', 0.9);
  shape(c, 'M-40 7C-39 14 39 14 40 7', null, '#190e19ac', 2.8);
  shape(c, 'M-39 6C-36 12 36 12 39 6', null, '#ffcc8f99', 0.8);
  glint(c, -26, 4.4, 7);
  c.restore();
}

function roller(c) {
  oval(c, 0, 0, 18.2, 18.2, band(c, 0, -18, 0, 17, edges), deep, 1.1);
  oval(c, 0, 0, 16.3, 16.3, band(c, 0, -17, 0, 16, '112335 506274 071728 374657 e2a66d'));
  oval(c, 0, 0, 13.4, 13.4, band(c, 0, -13, 0, 13, teal), band(c, -12, -7, 10, 8, brass), 1.6);
}

function spokes(c) {
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    oval(c, 0, -14, 2.6, 3.4, '#081420', '#91b1ac', 0.75);
  }
}

function trolley(c) {
  const plate = 'M-68 -10Q-68 -16 -62 -16H62Q68 -16 68 -10V4Q68 8 62 10L38 21H-38L-62 10Q-68 8 -68 4Z';
  c.save();
  c.translate(0, 4);
  shape(c, plate, band(c, -68, 0, 68, 0, chrome), '#101523', 2);
  c.restore();
  shape(c, plate, band(c, 0, -16, 0, 18, teal), band(c, -68, 0, 68, 0, brass), 3.5);
  shape(c, 'M-62 -17H62', null, '#ffedbd', 1);
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    shape(c, 'M39 -15L43 -29Q50 -39 57 -29L61 -15Z', band(c, 38, 0, 62, 0, chrome), '#3b2523', 1);
    pin(c, 50, -27, 7.8);
    shape(c, 'M26 -10H62L56 6L26 13Z', '#0b1c29', '#679295', 1);
    for (let x = 31; x < 57; x += 6) {
      shape(c, `M${x} -7l-4 ${20 - x / 5}`, null, band(c, x - 3, 0, x, 1, brass), 3.3);
    }
    pin(c, 62, 2, 4.3);
    flare(c, 27, 0, 12, 20, '150b1b 150b1ba3 150b1b00');
    glint(c, 59, -17, 6);
    c.restore();
  }
  rim(c, 27, 15, 8, chrome);
  shape(c, 'M-29 -16Q0 -37 29 -16V9L16 30H-16L-29 9Z', band(c, -29, 0, 29, 0, enamel), band(c, -25, 0, 29, 0, brass), 3);
  shape(c, 'M-28 -17Q0 -37 28 -17', null, '#ffffde', 1.2);
  flare(c, 0, 4, 28, 28, '180f16 180f16 180f16 180f16ba 180f1600');
  for (const x of [-24, 24]) pin(c, x, -12, 3.2);
  oval(c, 0, 2, 22, 22, band(c, 0, -20, 0, 24, goldEdge), '#462127', 2);
  oval(c, 0, 2, 19, 19, band(c, 0, -16, 0, 21, teal));
  oval(c, 0, 2, 18, 18, null, '#e4c57c', 0.8);
  pin(c, 0, 2, 10);
  glint(c, 9, -17, 8);
}

function chain(c) {
  const edge = band(c, -6, 0, 6, 0, chrome);
  const link = band(c, -3, 0, 3, 0, chrome);
  for (let y = -8; y > -chainSpan - 23; y -= 23) {
    oval(c, 0, y, 4.6, 9, null, '#121523', 5.2);
    oval(c, 0, y, 4.6, 9, null, edge, 3.4);
    oval(c, 0, y - 11.5, 3, 9, link, '#312635', 0.9);
    oval(c, 0.3, y - 6, 1.5, 1.1, '#ffffdf');
  }
}

function bell(c) {
  oval(c, 0, -192, 10, 10, null, deep, 8);
  oval(c, 0, -192, 10, 10, null, band(c, -10, -194, 9, -191, brass), 6);
  oval(c, 0, -192, 12, 12, null, band(c, 0, -205, 0, -185, goldEdge), 1.4);
  glint(c, 6, -202, 5);
  rim(c, -188, 17, 6, chrome);
  rim(c, -182, 23, 6);
  oval(c, 0, -112, 45, 10, band(c, -45, 0, 45, 0, '463039 281825 0d1019 28181d 6d3e33'));
  rim(c, -110, 18, 5, brass);
  const shell = 'M-45 -121C-30 -137 -44 -176 -17 -178Q0 -174 17 -178C44 -176 30 -137 45 -121Q0 -110 -45 -121Z';
  shape(c, shell, band(c, -40, 0, 40, 0, enamel), '#491528', 2);
  c.save();
  c.clip(new Path2D(shell));
  flare(c, -30, -129, 38, 42, 'ff731dbf ff230564 fd391800');
  flare(c, 22, -165, 46, 20, 'ffddf575 e38ea244 991d3300');
  for (let i = -4; i <= 4; i++) {
    const x = Math.sin(i * 0.31);
    const flute = `M${20*x} -177C${39*x} -162 ${28*x} -142 ${45*x} -118`;
    shape(c, flute, null, '#4c001578', 4);
    shape(c, flute, null, '#36011cb8', 1.6);
    c.translate(-1.7, 0);
    shape(c, flute, null, band(c, 0, -177, 0, -122, 'fff4e01a fff4e0ad ff9e6435 ff721c6a ffd8a482'), 1.3);
    c.translate(1.7, 0);
  }
  shape(c, 'M-30 -178Q0 -168 30 -178', null, '#32091a70', 6);
  shape(c, 'M-30 -164Q-12 -153 8 -158L6 -151Q-14 -146 -32 -153Z', '#ffdbb130');
  shape(c, 'M17 -173Q28 -171 32 -161Q23 -165 14 -165Z', '#fff5ffac');
  shape(c, 'M-30 -149Q-31 -164 -23 -169L-19 -169Q-26 -162 -26 -149Z', '#fffbd5b0');
  shape(c, 'M-34 -139L-29 -142L-30 -130L-36 -128ZM-27 -142L-23 -143L-23 -132L-28 -131Z', '#ffcf8280');
  shape(c, 'M20 -174Q31 -168 33 -158L30 -159Q28 -167 20 -174Z', '#eaffffce');
  shape(c, 'M34 -160Q36 -143 41 -130L37 -130Q34 -142 34 -160Z', '#e1faffad');
  flare(c, 0, -144, 24, 25, '370117 370117 370117bd 37011700');
  shape(c, 'M-43 -129Q0 -117 43 -129L49 -110H-50Z', '#370717a0');
  c.restore();
  rim(c, -126, 46, 9);
  rim(c, -116, 40, 4, chrome);
  for (const s of [-1, 1]) {
    pin(c, 12 * s, -117, 2.4);
    pin(c, 31 * s, -109, 11.5);
    c.save();
    c.scale(s, 1);
    shape(c, 'M13 -152L31 -155L25 -145L12 -141Z', '#44121eaa');
    shape(c, 'M13 -153L31 -156L25 -147L12 -143Z', band(c, 0, -155, 0, -144, goldEdge));
    shape(c, 'M13 -153L31 -156M14 -149L28 -152', null, '#ffdf8f', 1);
    c.restore();
  }
  oval(c, 0, -144, 17, 17, '#38091d9a');
  oval(c, 0, -147, 16, 16, band(c, 4, -162, -5, -131, goldEdge));
  oval(c, 0, -147, 13, 13, '#361822', '#f4c575', 1.1);
  oval(c, 0, -147, 10.6, 10.6, band(c, 0, -158, 0, -136, 'ffeaac ef6721 a42511 ff9d1f ffe980'));
  flare(c, -1, -146, 9, 8, 'fff9bb fbb339d0 ff6d1400');
  oval(c, 3, -153, 4, 1.9, '#fffae8');
  glint(c, 10, -158, 8);
  glint(c, -30, -125, 13);
  glint(c, 28, -170, 10);
}

function lamp(c) {
  flare(c, 0, -147, 61, 60, 'ffedacff ffad308b ff6a0a4f ff4e001c ff430000');
  flare(c, 0, -147, 28, 28, 'fffffaff fffecdff ffd45670 ff780000');
  flare(c, 0, -147, 53, 3.4, 'ffffeebb fffe9d58 f7953600');
  oval(c, 0, -147, 8.4, 8.4, '#ffffe8');
}

function arm(c) {
  // Slotted arm and the brass return rod on its underside.
  shape(c, 'M-4 7L11 17H59L73 5', null, deep, 7);
  shape(c, 'M-4 7L11 17H59L73 5', null, band(c, 0, 14, 0, 20, brass), 5);
  shape(c, 'M10 17H32', null, band(c, 0, 13, 0, 21, edges), 8);
  pin(c, 11, 17, 4.3);
  shape(c, 'M28 17H32', null, band(c, 0, 12, 0, 22, goldEdge), 9.5);
  const beam = 'M-7 5Q-12 -5 -3 -10Q29 -20 71 -9Q84 -4 77 7Q73 12 64 10Q34 3 4 10Z';
  shape(c, beam, band(c, 0, -14, 0, 11, edges), deep, 1.8);
  shape(c, 'M-3 4V-8Q30 -17 73 -6V5Q36 0 0 7Z', band(c, 5, -11, 60, 10, chrome));
  shape(c, 'M4 -11Q34 -17 68 -9', null, '#eeffff', 1.8);
  shape(c, 'M15 -6Q36 -10 55 -6Q60 -4 55 -1Q34 -3 15 0Q10 -2 15 -6Z', band(c, 0, -8, 0, 0, '081018 101f2d 3d5061 3d241c c97a32'), '#fff3ca', 0.9);
  shape(c, 'M12 7Q37 2 58 7', null, '#ffdfaa', 1.5);
  flare(c, 2, 0, 16, 11, '07121c 07121c9a 07121c00');
  flare(c, 68, 0, 15, 11, '07121c 07121c9a 07121c00');
  glint(c, 44, -12.7, 7);
}

function finger(c, right) {
  const light = right ? 'd4f8ff' : 'ffdf9d';
  const outer = 'M-8 4Q-8 -8 3 -7C21 -4 26 33 19 53Q13 71 1 79L-3 76C10 46 7 20 -8 4Z';
  shape(c, outer, band(c, -3, 0, 23, 0, right ? chrome : '426380 fcfeff 7e899b 172333 855339 fff0ce f6b760'), deep, 1.9);
  shape(c, 'M-4 3C11 24 11 45 -2 74Q21 45 7 5Z', band(c, 0, 7, 5, 66, edges));
  shape(c, 'M5 2C24 11 24 56 1 76Q20 51 5 2Z', band(c, -4, 5, 11, 73,
    '617388 ffffff ' + light + ' 647d97 25364c 131d2d 9fb9c6 fffffc eab774 63331d'));
  shape(c, 'M9 5C25 25 21 60 0 76', null, '#' + light, 1.6);
  shape(c, 'M8 13Q16 31 10 51', null, '#eff8ff', 1.1);
  shape(c, 'M11 24L19 22L20 25L12 27ZM12 28L20 26L20 27L12 30ZM12 43L20 42L18 48L11 50Z', '#d3f6ff70');
  shape(c, 'M12 36L20 34L20 35L12 38ZM12 40L20 37L20 38L12 41Z', '#ffc37977');
  shape(c, 'M4 61L11 65L2 78L-3 78Q-5 77 -3 73Z', band(c, -2, 72, 9, 76, brass), '#603528', 1.25);
  shape(c, 'M4 62L11 66M3 64L10 68', null, '#ffe6a9', 0.9);
  glint(c, right ? 16 : 14, right ? 30 : 53, 6.4);
  pin(c, 0, 0, 12);
}

function centerJaw(c) {
  shape(c, 'M-8 0Q-23 36 -8 59L1 70Q6 71 7 65Q-5 41 9 0Z', band(c, -15, 0, 8, 0, chrome), deep, 2);
  shape(c, 'M-10 31Q-12 58 4 67L3 59Q-2 48 0 32Z', band(c, 0, 31, -9, 65, edges));
  shape(c, 'M-1 58L5 56L8 67L2 70L-3 65Z', band(c, -1, 63, 6, 61, brass));
  shape(c, 'M-11 6H7L3 20H-14Z', band(c, 0, 6, 0, 20, '0d1220ee 0d122000'));
  pin(c, -7, 30, 9);
}

function contact(c) {
  for (const x of [-48, 48]) {
    flare(c, x, 4, 6, 6, '35131bc0 35131b66 35131b00');
  }
  flare(c, 3, -51, 9, 8, '35131bc0 35131b80 35131b00');
}

function buildParts() {
  const sheet = canvas(816, 480);
  const c = sheet.getContext('2d');
  c.lineJoin = 'round';
  // (u, v) locates a sprite in the atlas; (x, y) offsets it from its pivot.
  function sprite(u, v, x, y, w, h, paint) {
    c.save();
    c.setTransform(2, 0, 0, 2, 2 * (u - x), 2 * (v - y));
    paint(c);
    c.restore();
    return (ctx, length = h) => ctx.drawImage(sheet,
      2 * u, 2 * (v + h - length), 2 * w, 2 * length, x, y + h - length, w, length);
  }
  const art = {
    trolley: sprite(2, 2, -73, -46, 146, 90, trolley),
    bell: sprite(154, 2, -50, -208, 100, 114, bell),
    lamp: sprite(260, 2, -62, -208, 124, 122, lamp),
    arm: sprite(2, 134, -14, -23, 100, 47, arm),
    roller: sprite(2, 190, -20, -19, 40, 39, roller),
    spokes: sprite(50, 190, -20, -20, 40, 40, spokes),
    left: sprite(108, 134, -16, -16, 46, 100, c => finger(c, false)),
    right: sprite(160, 134, -16, -16, 46, 100, c => finger(c, true)),
    center: sprite(212, 134, -24, -10, 40, 85, centerJaw),
    contact: sprite(260, 134, -50, -58, 100, 68, contact),
    chain: sprite(390, 4, -8, -chainSpan, 16, chainSpan, chain),
  };
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = c.createPattern(patina(), 'repeat');
  c.fillRect(0, 0, 255 * 2, sheet.height); // Exclude the light and shadow passes.
  return art;
}

export function drawClaw(ctx, x, railY, tileY, size, closed, swing, light) {
  if (!(size > 0)) return;
  parts ??= buildParts();
  const scale = size / 100;
  const drop = (tileY - railY) / scale;
  ctx.save();
  ctx.translate(x, railY);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.save();
  ctx.rotate(swing);
  ctx.translate(0, drop);
  // Anchor the last link to the eye. Reel in slack behind the winch.
  ctx.save();
  ctx.translate(0, -195);
  for (let length = drop - 225; length > 0; length -= chainSpan) {
    parts.chain(ctx, Math.min(length, chainSpan));
    ctx.translate(0, -chainSpan);
  }
  ctx.restore();

  if (closed > 0.75) {
    ctx.save();
    ctx.globalAlpha *= 4 * closed - 3;
    parts.contact(ctx);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(0, -111);
  ctx.rotate((1 - closed) * 0.33);
  ctx.scale(1, 0.73 + closed * 0.17);
  parts.center(ctx);
  ctx.restore();

  // Two rigid links, 70 and 77 units. Solve the outward elbow from tip position.
  const dx = 44 - closed * 28;
  const dy = 115.8;
  const distance = Math.hypot(dx, dy);
  const along = (distance * distance + 70 * 70 - 77 * 77) / (2 * distance);
  const height = Math.sqrt(70 * 70 - along * along);
  const ex = (along * dx + height * dy) / distance;
  const ey = (along * dy - height * dx) / distance;
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    ctx.translate(31, -109);
    ctx.save();
    ctx.rotate(Math.atan2(ey, ex));
    parts.arm(ctx);
    ctx.restore();
    ctx.translate(ex, ey);
    ctx.rotate(Math.atan2(ex - dx, dy - ey));
    (s < 0 ? parts.left : parts.right)(ctx);
    ctx.restore();
  }
  parts.bell(ctx);
  if (light > 0) {
    ctx.globalAlpha *= light;
    parts.lamp(ctx);
  }
  ctx.restore();
  // Only the perforations turn; reflections stay oriented to the light.
  for (const offset of [-50, 50]) {
    ctx.save();
    ctx.translate(offset, -27);
    parts.roller(ctx);
    ctx.rotate(x / (18 * scale));
    ctx.scale(0.71, 0.71);
    parts.spokes(ctx);
    ctx.restore();
  }
  parts.trolley(ctx);
  ctx.translate(0, 2);
  ctx.rotate(drop / 18);
  parts.spokes(ctx);
  ctx.restore();
}
