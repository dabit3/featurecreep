import { ALLEY, clamp, lane, roofs, seams, shadeAt, shadows, trace } from './square.js';

const W = 1320, H = 702;
const backgrounds = ['plaza', 'fountain', 'market'];
const ads = ['soleil', 'frosty', 'velo'];
const enamel = '#062f3d';
const gold = '#ffcc53';
const rad = Math.PI / 180;

export async function loadArt() {
  const art = {};
  await Promise.all([...backgrounds, ...ads, 'courier', 'frame', 'fontana'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  for (const ad of ads) {
    const panel = document.createElement('canvas');
    panel.width = art.frame.width;
    panel.height = art.frame.height;
    const ctx = panel.getContext('2d');
    ctx.drawImage(art[ad], 113, 120, 794, 323);
    ctx.drawImage(art.frame, 0, 0);
    art[ad] = panel;
  }
  return art;
}

export function hitSign(canvas, event) {
  const box = canvas.getBoundingClientRect();
  const x = W * (event.clientX - box.left) / box.width;
  const y = H * (event.clientY - box.top) / box.height;
  return y <= 265 ? roofs.findIndex(pivot => Math.abs(x - pivot) < 182) : -1;
}

function oval(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
  ctx.fill();
}

function stroke(ctx, color, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function line(ctx, x, y, x2, y2, color, width) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  stroke(ctx, color, width);
}

function billboard(ctx, art, run, i) {
  const a = run.angles[i] * rad;
  const x = roofs[i], y = 234 - i * 9;
  const selected = run.selected === i;
  oval(ctx, x + 13, y - 4, 81, 9, '#2d18257a');
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(.22 + .78 * Math.cos(a), .18 * Math.sin(a) - .026, 0, 1, 0, 0);
  ctx.drawImage(art[ads[i]], -181, -206, 362, 206);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y - 27);
  if (selected) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(29 * dir, -9);
      ctx.lineTo(40 * dir, 0);
      ctx.lineTo(29 * dir, 9);
      stroke(ctx, enamel, 10);
      stroke(ctx, gold, 6);
    }
  }
  oval(ctx, 0, 0, 23, 23, enamel);
  oval(ctx, 0, 0, 20, 20, selected ? gold : '#fff1cd');
  oval(ctx, 0, 0, 17, 17, selected ? gold : enamel);
  ctx.fillStyle = selected ? enamel : '#fff1cd';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(i + 1, 0, 9);
  ctx.restore();
}

function gearReadout(ctx, run, i, direction, linked) {
  ctx.save();
  ctx.translate(roofs[i], 263 - 9 * i);
  ctx.fillStyle = linked ? '#8f3210' : enamel;
  ctx.beginPath();
  ctx.roundRect(-62, -23, 124, 46, 16);
  ctx.fill();
  stroke(ctx, linked ? '#ffd494' : gold, 3);
  ctx.fillStyle = '#fffae0';
  ctx.font = 'bold 29px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(Math.round(run.angles[i]) + '°', -direction * 14, 10);
  ctx.scale(direction, 1);
  ctx.beginPath();
  ctx.moveTo(29, 0);
  ctx.lineTo(48, 0);
  ctx.moveTo(40, -8);
  ctx.lineTo(48, 0);
  ctx.lineTo(40, 8);
  stroke(ctx, gold, 5);
  ctx.restore();
}

function panelShadow(ctx, p, i) {
  const { x, y, ux, uy, vx, vy } = p;
  const px = roofs[i];
  const py = 380 + .063 * px;
  const mx = x + ux / 2, my = y + uy / 2;
  for (const dir of [-1, 1]) {
    line(ctx, px + dir * 20, py, mx + dir * 20, my, '#17134b82', 6);
    line(ctx, px + dir * 20, py, mx - dir * 20, my, '#17134b65', 4);
  }
  line(ctx, x + vx * .055, y + vy * .055, x + ux + vx * .055, y + uy + vy * .055, '#1c1e545c', 6);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + ux, y + uy);
  ctx.lineTo(x + ux + vx, y + uy + vy);
  ctx.lineTo(x + vx, y + vy);
  ctx.closePath();
  const tint = ctx.createLinearGradient(mx, my, mx + vx, my + vy);
  tint.addColorStop(0, '#14154ed6');
  tint.addColorStop(1, '#282575bf');
  ctx.fillStyle = tint;
  ctx.fill();
  stroke(ctx, '#282350bb', 2);
}

function badge(ctx, x, y, stitched) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 45);
  glow.addColorStop(0, stitched ? '#50ffeb' : '#fffad2');
  glow.addColorStop(1, stitched ? '#52fce800' : '#ffb10000');
  oval(ctx, 0, 0, 45, 45, glow);
  if (stitched) {
    oval(ctx, 0, 0, 20, 20, '#adfffb');
    oval(ctx, 0, 0, 17, 17, '#00656e');
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-2, 6);
    ctx.lineTo(9, -7);
    stroke(ctx, '#f1fff4', 5);
  } else {
    oval(ctx, 0, 0, 18, 18, '#fff6ce');
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      line(ctx, 0, 12, 0, 17, '#c23b09', 3);
    }
    oval(ctx, 0, 0, 9, 9, '#f15d04');
  }
  ctx.restore();
}

function route(ctx, level, spans) {
  for (const { from, to, mask } of spans) {
    ctx.beginPath();
    ctx.moveTo(from, lane(level, from));
    for (let x = from + 8; x < to; x += 8) ctx.lineTo(x, lane(level, x));
    ctx.lineTo(to, lane(level, to));
    const sewn = (mask & (mask - 1)) !== 0;
    stroke(ctx, sewn ? '#5afbee99' : mask ? '#0d104956' : '#ff9203aa', sewn ? 25 : 16);
    ctx.setLineDash([13, 15]);
    ctx.lineDashOffset = -from;
    stroke(ctx, sewn ? '#bcfffa' : mask ? '#dceaff' : '#fff9d0', 6);
    ctx.setLineDash([]);
    if (!mask && to - from > 50) {
      const x = (from + to) / 2;
      badge(ctx, x, lane(level, x), false);
    }
  }
  for (const seam of seams(spans)) {
    if (!seam) continue;
    const x = (seam.from + seam.to) / 2;
    badge(ctx, x, lane(level, x), true);
  }
}

function alley(ctx, level, tick) {
  const y = lane(level, ALLEY);
  ctx.beginPath();
  ctx.moveTo(1120, 461);
  ctx.lineTo(1302, 461);
  ctx.lineTo(1252, y + 15);
  ctx.lineTo(ALLEY, y + 14);
  ctx.closePath();
  const blue = ctx.createLinearGradient(0, 460, 0, y + 15);
  blue.addColorStop(0, '#111144ed');
  blue.addColorStop(1, '#3553917d');
  ctx.fillStyle = blue;
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = .72 + .27 * Math.sin(tick * 4 - i);
    ctx.beginPath();
    ctx.moveTo(1189 - i * 6, 489 + i * 30);
    ctx.lineTo(1210 - i * 6, 476 + i * 30);
    ctx.lineTo(1228 - i * 6, 489 + i * 30);
    stroke(ctx, '#94fffc', 7);
  }
  ctx.globalAlpha = 1;
  oval(ctx, ALLEY, y, 19, 10, enamel);
  stroke(ctx, '#96fffd', 5);
}

function water(ctx, x, y, size, age) {
  oval(ctx, x, y, size, size * .28, '#1b698e87');
  stroke(ctx, '#e4faffb0', 2);
  oval(ctx, x - size * .22, y, size * (.22 + .5 * age), size * (.06 + .15 * age), '#86ebf68c');
  stroke(ctx, '#fffad3bb', 2);
  oval(ctx, x + size * .43, y + 3, size * .22, 2.3, '#f5fffe');
}

function courier(ctx, sheet, run, hot, tick, arrival, reduced) {
  const { x, snow, level, phase } = run;
  const y = lane(level, x);
  const cx = x + arrival * 38, cy = y - arrival * (y - 414);
  const moving = !reduced && (phase === 'running' || (phase === 'safe' && arrival < 1));
  const stride = moving ? (x + arrival * 180) / 41 : 0;
  const step = Math.floor(stride * 4) % 4;
  const scale = (.52 + .48 * snow) * (1 - .38 * arrival);
  const bounce = moving ? Math.abs(Math.sin(stride * Math.PI * 2)) * 5 : 0;
  const h = 134 * scale;
  if (phase === 'puddle') {
    water(ctx, x, y, 67, .82);
    oval(ctx, x - 13, y - 2, 10, 5, '#19263a');
    oval(ctx, x + 9, y - 1, 8, 4, '#19263a');
    line(ctx, x - 6, y + 7, x + 25, y + 11, '#de5100', 8);
    return;
  }
  oval(ctx, cx, cy, 49 * scale, 10 * scale, '#19143e80');
  if (hot) {
    const glare = ctx.createRadialGradient(cx, cy - h / 2, h * .22, cx, cy - h / 2, h * .83);
    glare.addColorStop(0, '#fff99ad9');
    glare.addColorStop(1, '#ff930000');
    oval(ctx, cx, cy - h / 2, h * .84, h * .84, glare);
    if (phase === 'running') {
      water(ctx, cx - 4, cy, 34 + 13 * (1 - snow), (tick * 2) % 1);
      for (let i = 0; i < 5; i++) {
        const t = (tick * 1.9 + i * .34) % 1;
        const dx = (i % 2 ? 1 : -1) * (28 + i * 5) * scale;
        oval(ctx, cx + dx, cy - h * .65 * (1 - t * t), 4, 8, '#3fbeee');
        stroke(ctx, 'white', 1.8);
      }
    }
  }
  const fw = sheet.width / 4;
  const w = h * fw / sheet.height;
  ctx.drawImage(sheet, fw * step, 0, fw, sheet.height,
    cx - w / 2, cy - h - bounce + 4, w, h);
}

export function drawSquare(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const backdrop = document.createElement('canvas');
  const back = backdrop.getContext('2d', { alpha: false });
  let previous, square;
  function resize() {
    const factor = clamp(canvas.clientWidth * devicePixelRatio / W, .6, 1);
    canvas.width = backdrop.width = Math.round(W * factor);
    canvas.height = backdrop.height = Math.round(H * factor);
    for (const c of [ctx, back]) {
      c.scale(canvas.width / W, canvas.height / H);
      c.lineJoin = c.lineCap = 'round';
    }
    back.imageSmoothingQuality = 'high';
    previous = square = null;
  }

  function paint(run, tick, arrival, pools, reduced, link) {
    if (square !== run.level) {
      const image = art[backgrounds[run.level]];
      back.drawImage(image, 0, 0, image.width, 190, 0, 0, W, 149);
      back.drawImage(image, 0, 190, image.width, image.height - 190, 0, 149, W, 595);
      square = run.level;
    }
    // Leave the rooftop pixels alone between turns. Only the cobbles, sun
    // and courier need repainting during a straight run.
    const key = [run.level, run.selected, ...run.angles, link?.direction].join();
    const top = previous === key ? Math.floor(canvas.height * .42) : 0;
    ctx.save();
    ctx.resetTransform();
    const h = canvas.height - top;
    ctx.drawImage(backdrop, 0, top, canvas.width, h, 0, top, canvas.width, h);
    ctx.restore();
    if (!top) {
      for (let i = 0; i < 3; i++) billboard(ctx, art, run, i);
      if (link) {
        gearReadout(ctx, run, run.selected, link.direction, false);
        gearReadout(ctx, run, link.next, -link.direction, true);
      }
      previous = key;
    }
    const panels = shadows(run);
    const spans = trace(run.level, panels);
    const hot = !shadeAt(panels, run.x, lane(run.level, run.x));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 369);
    ctx.lineTo(W, 462);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.clip();
    panels.forEach((panel, i) => panelShadow(ctx, panel, i));
    ctx.restore();
    if (run.level === 1) {
      oval(ctx, 752, 523, 98, 29, '#261b4d6b');
      ctx.drawImage(art.fontana, 643, 386, 194, 168);
    }
    alley(ctx, run.level, tick);
    route(ctx, run.level, spans);
    for (const pool of pools) {
      const age = (run.time - pool.time) / 3;
      ctx.globalAlpha = clamp(1 - age, 0, 1);
      water(ctx, pool.x, lane(run.level, pool.x), 21 + 28 * age, age);
    }
    ctx.globalAlpha = 1;
    courier(ctx, art.courier, run, hot, tick, arrival, reduced);
    return { hot, stitches: seams(spans).filter(Boolean).length };
  }

  resize();
  return { paint, resize };
}
