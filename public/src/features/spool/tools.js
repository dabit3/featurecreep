// Canvas2D sewing tools. Geometry in a 500-unit elevation and a 1000-unit plan.
const PI = Math.PI, TAU = 2 * PI, tilt = 0.24;
const clamp = v => Math.max(0, Math.min(1, v));

function gradient(c, x, y, u, v, stops) {
  const g = c.createLinearGradient(x, y, u, v);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

function canvas2d(w, h) {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement('canvas'), {width: w, height: h});
  return canvas.getContext('2d');
}

// Prefilter the small sprite once so the individual threads don't shimmer at HUD size.
function surface(w, h, x, y, draw, factor = 3) {
  const c = canvas2d(w, h);
  c.translate(x, y);
  let seed = 317;
  draw(c, () => (seed = seed * 16807 % 2147483647) / 2147483647);
  const hud = canvas2d(Math.ceil(w / factor), Math.ceil(h / factor));
  hud.imageSmoothingQuality = 'high';
  hud.drawImage(c.canvas, 0, 0, hud.canvas.width, hud.canvas.height);
  return (ctx, small, dx = -x, dy = -y, width = w, height = h) =>
    ctx.drawImage(small ? hud.canvas : c.canvas, dx, dy, width, height);
}

function stroke(c, color, width, path) {
  c.strokeStyle = color;
  c.lineWidth = width;
  if (path) c.stroke(path);
  else c.stroke();
}

function oval(c, y, r, color, depth = r * tilt) {
  c.beginPath();
  c.ellipse(0, y, r, depth, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

// A lathe cut between two projected circles, viewed from 14 degrees above.
function band(c, y, r, bottom, radius, color) {
  c.beginPath();
  c.ellipse(0, y, r, r * tilt, 0, PI, 0, true);
  c.ellipse(0, bottom, radius, radius * tilt, 0, 0, PI);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

const brass = [[0,'#572814'],[0.06,'#eda44b'],[0.18,'#fff7b1'],[0.22,'#fffce4'],
  [0.31,'#e9a040'],[0.56,'#99532a'],[0.64,'#f6c873'],[0.73,'#8a431e'],
  [0.88,'#532b1d'],[0.98,'#f0be80'],[1,'#55372d']];
const walnut = [[0,'#47201b'],[0.04,'#ab5825'],[0.14,'#dc8543'],[0.23,'#f6af5d'],
  [0.32,'#be5823'],[0.45,'#98421b'],[0.67,'#612415'],[0.87,'#341b1e'],
  [0.98,'#794535'],[1,'#271e24']];

function flange(c, rand, y) {
  const wood = gradient(c, -200, 0, 200, 0, walnut);
  const gold = gradient(c, -200, 0, 200, 0, brass);
  band(c, y, 190, y + 35, 190, '#261319');
  band(c, y, 190, y + 8, 200, wood);
  band(c, y + 4, 196, y + 25, 200, wood);
  band(c, y + 23, 200, y + 33, 192, wood);
  for (let i = 0; i < 180; i++) {
    const a = PI * rand(), b = y + 7 + 17 * rand();
    c.beginPath();
    c.ellipse(0, b, 199, 48, 0, a, Math.min(PI, a + rand() * 0.55));
    stroke(c, i % 4 ? '#370d093b' : '#ffda8388', rand() * 1.8 + 0.4);
  }
  band(c, y + 22, 200, y + 34, 190, '#210a0a73');
  band(c, y + 4, 196, y + 6, 198, '#ffdc9599');
  band(c, y + 18, 200, y + 24, 200, '#331311');
  band(c, y + 19, 200, y + 22, 200, gold);
  band(c, y + 28, 196, y + 31, 194, '#250b0ca8');
  oval(c, y, 190, gradient(c, -130, y - 40, 95, y + 46,
    [[0,'#ffda8d'],[0.22,'#dd8c43'],[0.52,'#ae5225'],[1,'#652b1c']]));
  stroke(c, gold, 2);
  for (const r of [179, 173, 97, 94]) {
    c.beginPath();
    c.ellipse(0, y, r, r * tilt, 0, 0, TAU);
    stroke(c, '#481707c0', 1.6);
    c.translate(0, 1.3);
    stroke(c, '#ffd48b99', 1);
    c.translate(0, -1.3);
  }
}

function base(c, rand) {
  flange(c, rand, 169);
  c.translate(0, 169);
  c.scale(1, tilt);
  for (let i = 0; i < 105; i++) {
    const r = 69 + rand() * 110, a = rand() * TAU;
    c.beginPath();
    c.arc(0, 0, r, a, a + rand() * 1.8);
    stroke(c, i % 3 ? '#5519003b' : '#ffd5854a', rand() * 2.3);
  }
  const shade = c.createRadialGradient(15, -10, 60, 8, -4, 178);
  shade.addColorStop(0, '#270e0bfa');
  shade.addColorStop(1, '#541a0800');
  oval(c, 0, 183, shade, 183);
}

function spindle(c, rand) {
  c.fillStyle = gradient(c, -67, 0, 67, 0, walnut);
  c.fillRect(-67, -179, 134, 365);
  for (let i = 0; i < 140; i++) {
    const x = rand() * 136 - 68, y = rand() * 465 - 300;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x - 6, y + 60, x + 10, y + 151, x + 2, y + 180 + rand() * 160);
    stroke(c, i % 3 ? '#3f180d35' : '#ffdd8c33', 0.5 + rand() * 2.1);
  }
  c.fillStyle = gradient(c, 0, -135, 0, 185,
    [[0,'#1f070bfd'],[0.25,'#42110900'],[0.87,'#48110900'],[1,'#220914bd']]);
  c.fillRect(-68, -180, 136, 370);
  c.globalCompositeOperation = 'destination-in';
  band(c, -179, 67, 166, 67, '#000');
}

// End grain and the inlaid compass turn independently of the sun reflection.
function endGrain(c, rand) {
  for (let i = 0; i < 320; i++) {
    const x = rand() * 390 - 195, y = rand() * 540 - 360, a = 7 * Math.sin(x / 22);
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + a, y + 82, x - a, y + 132, x + 3, y + 156 + 170 * rand());
    stroke(c, i % 3 ? '#45140333' : '#ffda9a33', 0.5 + rand() * 2);
  }
  for (let i = 0; i < 16; i++) {
    c.rotate(PI / 8);
    c.beginPath();
    c.moveTo(-14, 61);
    c.lineTo(0, i % 2 ? 113 : 162);
    c.lineTo(14, 61);
    stroke(c, '#572009b8', 5);
    c.fillStyle = '#ffc867b5';
    c.fill();
    c.lineTo(0, 61);
    c.fillStyle = '#7e3410a0';
    c.lineTo(0, i % 2 ? 113 : 162);
    c.fill();
  }
  c.globalCompositeOperation = 'destination-in';
  oval(c, 0, 184, '#000', 184);
}

function silk(c, rand) {
  const red = gradient(c, -174, 0, 174, 0, [[0,'#680c27'],[0.035,'#c51423'],
    [0.14,'#f72e1d'],[0.27,'#ff6e49'],[0.37,'#fb2920'],[0.53,'#dc0924'],
    [0.67,'#a30423'],[0.85,'#570a23'],[0.96,'#95162b'],[1,'#461d2e']]);
  const edge = new Path2D();
  edge.ellipse(0, -171, 165, 24, 0, PI, 0, true);
  edge.quadraticCurveTo(174, -170, 174, -122);
  edge.lineTo(174, 138);
  edge.quadraticCurveTo(174, 163, 163, 168);
  edge.ellipse(0, 168, 163, 37, 0, 0, PI);
  edge.quadraticCurveTo(-174, 163, -174, 138);
  edge.lineTo(-174, -122);
  edge.quadraticCurveTo(-174, -170, -165, -171);
  c.fillStyle = red;
  c.fillRect(-174, -190, 348, 420);
  const winding = new Path2D();
  winding.ellipse(0, 0, 175, 40, 0, 0, PI);
  for (let i = 0; i < 112; i++) {
    const y = i < 86 ? i * 4.8 - 203 : rand() * 320 - 170;
    const roll = (rand() - 0.5) * (i < 86 ? 0.06 : 0.47);
    const width = 3.8 + 2 * rand();
    c.save();
    c.transform(1, roll, 0, 1, 0, y);
    if (i >= 86) stroke(c, red, width, winding);
    stroke(c, i % 2 ? '#80062136' : '#ffbd7b24', width, winding);
    c.translate(0, width * 0.46);
    stroke(c, '#340316a0', 1.3, winding);
    c.translate(0, -width * 0.72);
    stroke(c, '#ffb27480', 1.1, winding);
    const a = 1.94 + (rand() - 0.5) * 0.37;
    c.beginPath();
    c.ellipse(0, 0, 175, 40, 0, a, a + rand() * 0.31);
    stroke(c, '#fff8caac', rand() * 1.8 + 0.4);
    c.restore();
  }
  c.fillStyle = gradient(c, -40, -136, 0, 207,
    [[0,'#31061be5'],[0.2,'#45011800'],[0.8,'#70081900'],[1,'#230019e6']]);
  c.fillRect(-174, -190, 348, 420);
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = '#000';
  c.fill(edge);
  c.globalCompositeOperation = 'destination-over';
  c.translate(4, 167);
  c.scale(1, tilt);
  const contact = c.createRadialGradient(0, 0, 146, 0, 0, 185);
  contact.addColorStop(0, '#1a0609f2');
  contact.addColorStop(1, '#37130f00');
  oval(c, 0, 185, contact, 185);
}

function filament(c, paired) {
  const gold = gradient(c, -174, 0, 174, 0, brass);
  c.beginPath();
  c.ellipse(0, 0, 175, 38, 0, 0, PI);
  if (paired) {
    c.moveTo(175, 8);
    c.ellipse(0, 8, 175, 38, 0, 0, PI);
  }
  stroke(c, '#550519ba', 8);
  stroke(c, gold, 4.5);
  stroke(c, '#fff8d69b', 1.4);
  c.setLineDash([1, 2.4]);
  stroke(c, '#5e1f1438', 4);
}

function sheen(c) {
  c.scale(1, 3.7);
  const glow = c.createRadialGradient(0, 0, 1, 0, 0, 40);
  glow.addColorStop(0, '#fffadb55');
  glow.addColorStop(1, '#ffcf7a00');
  oval(c, 0, 40, glow, 40);
}

function bearing(c) {
  const gold = gradient(c, -67, 0, 67, 0, brass);
  oval(c, 2, 69, '#210e0e98');
  oval(c, -2, 65, gold);
  oval(c, -5, 61, '#ffcb71');
  stroke(c, '#693318', 1.5);
  oval(c, -5, 50, gradient(c, 0, -16, 0, 7,
    [[0,'#572419'],[0.6,'#170e13'],[1,'#0c0b10']]));
  stroke(c, gold, 3);
}

const wraps = [[-103, 13], [7, -34], [117, 15]];
let spool;
export function drawSpool(ctx, height, fraction = 1, angle = 0) {
  spool ??= {
    foot: surface(404, 132, 202, -120, base),
    spindle: surface(134, 366, 67, 180, spindle),
    thread: surface(374, 386, 184, 173, silk),
    sheen: surface(80, 300, 40, 150, sheen),
    trim: surface(348, 48, 174, 4, c => filament(c, false)),
    pair: surface(348, 56, 174, 4, c => filament(c, true)),
    top: surface(404, 140, 202, 252, (c, rand) => flange(c, rand, -204)),
    grain: surface(372, 372, 186, 186, endGrain),
    hub: surface(142, 48, 71, 24, bearing)
  };
  ctx.save();
  const small = height <= 190;
  ctx.scale(height / 500, height / 500);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';
  spool.foot(ctx, small);
  const last = clamp(fraction / 0.065);
  if (last < 1) spool.spindle(ctx, small);
  if (fraction > 0) {
    // Remaining thread occupies an annulus around the spindle.
    const r = Math.sqrt(67 ** 2 + (174 ** 2 - 67 ** 2) * clamp(fraction));
    ctx.save();
    ctx.translate(0, (1 - last) * 180);
    ctx.scale(r / 174, last);
    spool.thread(ctx, small, -184, -173, 374, 350 + r * 0.22);
    const wave = Math.sin(angle), pitch = Math.cos(angle);
    spool.sheen(ctx, small, -114 + pitch * 36, -132 + wave * 14);
    for (const [y, k] of wraps) {
      ctx.save();
      ctx.transform(1, pitch * k / 174, 0, 1 + wave * k / 83, 0, y + wave * k / 2 + (r - 174) * 0.13);
      const wrap = k > 0 ? spool.pair : spool.trim;
      wrap(ctx, small);
      ctx.restore();
    }
    ctx.restore();
  }
  spool.top(ctx, small);
  ctx.translate(0, -204);
  ctx.save();
  ctx.scale(1, tilt);
  ctx.rotate(angle);
  spool.grain(ctx, small);
  ctx.restore();
  spool.hub(ctx, small);
  ctx.restore();
}

function needleBody(c, rand) {
  const body = new Path2D('M-106 0C-106-34-80-40-39-40C70-40 72-28 195-27Q540-27 727-21Q875-15 1000 0'
    + 'Q875 15 727 21Q540 27 195 27C72 28 70 40-39 40C-80 40-106 34-106 0Z');
  const eye = new Path2D('M-70 0C-70-18-51-19-25-19C26-19 72-14 72 0S26 19-25 19C-51 19-70 18-70 0Z');
  const steel = gradient(c, 0, -38, 0, 38, [[0,'#fff5db'],[0.1,'#98928b'],
    [0.17,'#707c83'],[0.22,'#ccdbde'],[0.29,'#fffef2'],[0.39,'#efffff'],
    [0.49,'#9fbdc7'],[0.53,'#5a707e'],[0.56,'#283641'],[0.65,'#48525b'],
    [0.76,'#d9b784'],[0.83,'#fff5ca'],[0.9,'#71898d'],[1,'#2b292d']]);
  c.fillStyle = steel;
  c.fill(body);
  c.save();
  c.clip(body);
  const facet = (shape, color) => {
    c.fillStyle = color;
    c.fill(new Path2D(shape));
  };
  facet('M-104 0Q-102-45-30-39Q10-38 65-31Q-79-47-104 0', '#fff8c2');
  facet('M72-26Q665-22 755-16L1000 0Q800-30 113-31', '#fff8db');
  facet('M65-19 Q806-13 1000 0 Q727-18 65-19', '#ffffff');
  facet('M108 20Q677 17 1000 0Q773 25 108 20', '#fff6dd');
  facet('M0-40L-80 40H-125V-40', '#ffdf9540');
  c.fillStyle = gradient(c, -90, -40, 989, 136, [[0,'#40372455'],[0.036,'#fff6ed88'],
    [0.12,'#43687540'],[0.18,'#25323a55'],[0.25,'#fff6cc40'],[0.32,'#fff7dc99'],
    [0.4,'#ffe4bb22'],[0.56,'#2e475a4a'],[0.72,'#fff4db65'],
    [0.8,'#9df8ff15'],[0.91,'#1a273951'],[1,'#fffebb']]);
  c.fillRect(-109, -42, 1110, 84);
  for (let i = 0; i < 330; i++) {
    const x = rand() * 1020 - 110, y = rand() * 76 - 38;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + rand() * 54, y + rand() - 0.5);
    stroke(c, i % 2 ? '#1a1f2f34' : '#ffffff72', 0.3 + rand() * 0.7);
  }
  facet('M39-23Q125-17 192 0Q116-6 39 23L0 0', '#2526327a');
  facet('M45 21Q120 1 192 0Q81 9 45 21', '#ffedc0');
  facet('M33-23Q123-17 192 0Q118-21 33-23', '#536269');
  facet('M-98-6Q-81-35-11-28Q-70-29-98-6', '#ffffffae');
  stroke(c, gradient(c, 0, -27, 0, 27, [[0,'#34393d'],[0.3,'#94887b'],
    [0.5,'#fef7e5'],[0.75,'#bcced1'],[0.9,'#ffffff'],[1,'#d5aa72']]), 14, eye);
  stroke(c, '#242434', 6, eye);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  c.fill(eye);
  c.restore();
  c.lineJoin = 'round';
  stroke(c, '#242934', 3.5, body);
}

function gleam(c) {
  const flare = c.createRadialGradient(0, 0, 0, 0, 0, 55);
  flare.addColorStop(0, '#fffdf0fa');
  flare.addColorStop(0.26, '#fff5bb8a');
  flare.addColorStop(1, '#ffde9e00');
  oval(c, 0, 55, flare, 55);
  c.fillStyle = '#fffff1';
  c.rotate(0.17);
  c.fill(new Path2D('M-62 0C-5-3-3-3 0-52C3-3 5-3 62 0C5 3 3 3 0 52C-3 3-5 3-62 0Z'));
}

let needle, flash;
export function drawNeedle(ctx, length, glint = 0) {
  needle ??= surface(1112, 86, 110, 43, needleBody, 6);
  flash ??= surface(128, 112, 64, 56, gleam, 4);
  const small = length <= 245;
  ctx.save();
  ctx.scale(length / 1000, length / 1000);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';
  needle(ctx, small);
  const p = clamp(glint);
  ctx.translate(1000 * p, -10 - 20 * Math.max(0, 1 - 8 * p) + 10 * p ** 7);
  const intensity = Math.sin(p * PI);
  ctx.scale(intensity, intensity);
  flash(ctx, small);
  ctx.restore();
}
