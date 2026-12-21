import { clamp, smooth, TRAIN_LENGTH } from './crossing.js';

export function glow(c, x, y, r, rgb, power = 1) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, 'rgba(' + rgb + ',' + power + ')');
  light.addColorStop(.24, 'rgba(' + rgb + ',' + power * .38 + ')');
  light.addColorStop(1, 'rgba(' + rgb + ',0)');
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}

function stroke(c, color, width, points) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function sparks(c, x, y, size, age) {
  if (age < 0 || age > .72) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 1; i <= 46; i++) {
    const t = (age - (i % 8) * .018) * (1.7 + i % 4 * .23);
    if (t < 0 || t > 1) continue;
    const a = i * 2.399;
    const v = size * (.15 + .4 * (i % 11) / 11);
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v;
    const ox = x + t * dx, oy = y + t * (dy + t * size * .22);
    c.globalAlpha = 1 - t * t;
    stroke(c, i % 3 ? '#ff8d28' : '#ffe6ac', 1.5 - t, [[ox, oy], [ox + dx * .085, oy + dy * .085]]);
  }
  c.restore();
  glow(c, x, y, size * .34, '255,138,48', clamp(1 - age * 2));
  glow(c, x, y, size * .14, '174,220,255', clamp(1 - age * 3));
}

// Each sleeper and both rails are sampled from the same continuously curved bed.
export function panel(c, at, unit, time) {
  const w = unit / 240;
  const pts = Array.from({ length: 13 }, (_, i) => at(i / 12));
  const rail = (offset, color, width) =>
    stroke(c, color, w * width, pts.map(([x, y]) => [x, y + w * offset]));
  rail(19, '#0a1016', 10);
  rail(19, '#6c5347', 2);
  for (let i = 0; i < 12; i++) {
    const [x, y] = pts[i], [x2, y2] = pts[i + 1];
    c.save();
    c.translate((x + x2) / 2, (y + y2) / 2);
    c.transform((x2 - x) / 20, (y2 - y) / 20, -.38 * w, w, 0, 0);
    c.fillStyle = '#0d1318';
    c.fillRect(-6, -10, 12, 34);
    c.fillStyle = i % 2 ? '#6b5041' : '#926541';
    c.fillRect(-6, -10, 11, 28);
    c.fillStyle = '#be9163';
    c.fillRect(-5, -10, 2, 28);
    c.fillStyle = '#574436';
    c.fillRect(-3, 5, 8, 11);
    c.fillStyle = '#e8ad62';
    c.fillRect(-1, 10, 3, 3);
    c.restore();
  }
  rail(-5, '#1d2a32', 6);
  rail(-8, '#9aaeb6', 2);
  rail(-6, '#604532', 1);
  rail(5, '#151e26', 9);
  rail(6, '#796456', 2);
  const [x, y] = pts[0], [endX, endY] = pts[12];
  const glint = c.createLinearGradient(x, y, endX, endY);
  glint.addColorStop(0, '#8e99a6');
  glint.addColorStop(.48 + .34 * Math.sin(.95 * time + x / 600), '#fff5db');
  glint.addColorStop(1, '#b58c60');
  rail(1, glint, 3.7);
  for (const k of [.03, .97]) {
    const [px, py] = at(k);
    c.fillStyle = '#bc8346';
    c.fillRect(px - 6 * w, py, 12 * w, 10 * w);
    c.fillStyle = '#ffe79f';
    c.fillRect(px - 5 * w, py, 10 * w, 2 * w);
  }
}

export function bots(c, art, at, u, time, moving, reduce) {
  const size = u * .31;
  for (const side of [-1, 1]) {
    const [x, y] = at(.5 + side * .35);
    const hover = reduce ? 0 : Math.cos(time * 7 + side) * .024;
    c.save();
    c.translate(x, y);
    c.scale(-side, 1);
    c.rotate(hover + moving * side * .22);
    c.scale(size, size);
    c.translate(0, -.025 + hover);
    for (const dx of [-.37, .12]) {
      c.save();
      c.translate(dx, -.29);
      c.scale(.42, 1.35 + 1.4 * Math.abs(moving) + hover * 6);
      glow(c, 0, .1, .19, '35,157,255', .9);
      glow(c, 0, .04, .076, '183,235,255');
      c.restore();
    }
    c.drawImage(art.bot, -.635, -.99, 1, 1.023);
    glow(c, .015, -.585, .26, '0,162,255', .5);
    glow(c, -.275, -.97, .13, '255,112,25', .62);
    c.restore();
  }
}

function steam(c, image, x, y, time, size, intensity) {
  c.save();
  c.translate(x, y);
  for (let i = 0; i < 19; i++) {
    const t = (time * .74 + i / 19) % 1;
    const diameter = size * (.18 + t * .56);
    c.globalAlpha = (1 - t) * .72 * intensity;
    const dx = -size * (t * t * .48 + t * .72);
    const dy = -size * (Math.sqrt(t) * .34 + t * .06 * Math.sin(i * 2.7));
    c.drawImage(image, dx - diameter / 2, dy - diameter / 2, diameter, diameter);
  }
  c.restore();
}

function drivers(c, wheel, travel) {
  const phase = travel / 74;
  const pins = [];
  for (const x of [242,436,599]) {
    c.save();
    c.translate(x, 323);
    c.rotate(phase);
    c.drawImage(wheel, -76, -76, 152, 152);
    c.restore();
    pins.push([x - 31 * Math.sin(phase), 323 + 31 * Math.cos(phase)]);
  }
  for (const rod of [pins, [pins[1], [680 - 27 * Math.sin(phase), 312]]]) {
    stroke(c, '#392c27', 20, rod);
    stroke(c, '#9ea2a6', 13, rod);
    stroke(c, '#e4eff6', 4, rod.map(([x, y]) => [x, y - 5]));
  }
  c.lineCap = 'round';
  for (const [x, y] of pins) {
    stroke(c, '#5c493b', 24, [[x,y], [x+1,y]]);
    stroke(c, '#ffe1a8', 12, [[x,y], [x+1,y]]);
  }
}

function engine(c, art, run, reduce) {
  const flying = run.phase === 'flight';
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.drawImage(art.beam, 865, -167, 1530, 550);
  c.restore();
  if (!reduce) steam(c, art.vapor, 784, -7, run.time, 1090, .9);
  c.drawImage(art.engine, 0, 0);
  drivers(c, art.wheel, 1100 * run.position + (flying ? run.age * 350 : 0));
  glow(c, 866, 105, 162, '255,175,75', .86);
  glow(c, 870, 104, 50, '255,245,224');
  glow(c, 157, 130, 122, '255,160,42', .41);
  const x = 272 + ((run.time * 179) % 580);
  c.save();
  c.translate(x, 165);
  c.scale(1, .33);
  glow(c, 0, 0, 123, '255,230,175', .32);
  c.restore();
  if (!reduce && !flying && run.phase !== 'docked') {
    steam(c, art.vapor, 725, 378, run.time * 2, 460, .3);
  }
}

function car(c, a, b, length, height, draw) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const scale = Math.hypot(dx, dy) / length;
  c.save();
  c.translate(...a);
  c.rotate(Math.atan2(dy, dx));
  c.scale(scale, scale);
  c.translate(0, -height);
  draw();
  c.restore();
}

export function train(c, art, bed, run, u, reduce) {
  const flying = run.phase === 'flight';
  const t = flying ? run.age : 0;
  const pos = run.position;
  const a = bed(pos - TRAIN_LENGTH), b = bed(pos - .92), d = bed(pos);
  c.save();
  if (flying) {
    const spin = reduce ? .35 : t * 1.87;
    const s = 1 - .24 * smooth(t / 3);
    const drift = smooth(t / 2.25);
    c.translate(b[0] + u * 1.36 * drift, b[1] - u * .47 * drift);
    c.scale(s, s);
    c.rotate(spin);
    c.translate(-b[0], -b[1]);
  } else {
    stroke(c, '#030505ad', .052 * u, [a, b, d]);
    if (!reduce && (run.position < 3.8 || run.phase === 'brake')) {
      steam(c, art.vapor, a[0], a[1] + u * .09, run.time, u * 1.48, .56);
    }
  }
  car(c, a, b, 650, 326, () => {
    if (flying) {
      c.save();
      c.translate(26, 219);
      c.scale(3.4 + .7 * Math.sin(t * 20), .82);
      glow(c, -46, 0, 123, '47,153,255');
      glow(c, -24, 0, 68, '143,227,255');
      c.restore();
    }
    c.drawImage(art.coach, 0, 0);
    glow(c, 18, 206, 76, '255,40,10');
    glow(c, 370, 120, 210, '255,151,34', .24);
  });
  car(c, b, d, 1000, 398, () => engine(c, art, run, reduce));
  c.restore();
}
