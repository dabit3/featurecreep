import { pigments, SIZE, TAU } from './motifs.js';

export function outline(points) {
  const path = new Path2D();
  path.moveTo(points[0].x, points[0].y);
  for (const p of points) path.lineTo(p.x, p.y);
  path.closePath();
  return path;
}

export function dot(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

function leaf(ctx, x, y, angle, length, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * .34, -width, length * .7, -width, length, 0);
  ctx.bezierCurveTo(length * .7, width, length * .34, width, 0, 0);
  ctx.fill();
  ctx.restore();
}

function bloom(ctx, x, y, r, color, heart, count = 8) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < count; i++) {
    ctx.rotate(TAU / count);
    leaf(ctx, r * .19, 0, 0, r * .82, r * .23, color);
    dot(ctx, r * .79, r * .31, r * .052, color);
  }
  dot(ctx, 0, 0, r * .24, color);
  dot(ctx, 0, 0, r * .15, heart);
  ctx.restore();
}

// Isen: small printed details inside the larger hand-waxed forms.
function seeds(ctx, loop, index, dark, light, gold) {
  ctx.save();
  ctx.translate(loop.x, loop.y);
  ctx.rotate(loop.angle);
  const n = loop.points.length;
  if (index === 2 && loop.x === 180 && loop.y === 180) {
    bloom(ctx, 0, 0, 25, dark, gold);
    bloom(ctx, 0, 0, 12, gold, light);
  } else if (index === 1) {
    for (const sign of [1, -1]) {
      ctx.rotate(Math.PI);
      const c = sign > 0 ? dark : gold;
      dot(ctx, 19, 8, 5.2, c);
      dot(ctx, 19, 8, 2.1, light);
      leaf(ctx, 13, 6, -2.62, 17, 3.6, c);
      leaf(ctx, 11, 11, -2.96, 12, 2.3, c);
      for (let i = 0; i < 5; i++) dot(ctx, 26 + 2.4 * i, 7 - i * .88, 1.15 - i * .14, c);
    }
  } else {
    const scale = n / 320;
    ctx.scale(scale, scale);
    for (let side = 0; side < 2; side++) {
      ctx.rotate(Math.PI);
      leaf(ctx, 3, 0, 0, 27, 7.5, dark);
      leaf(ctx, 7, 0, 0, 16, 2, light);
      for (const sign of [-1, 1]) {
        leaf(ctx, 2, 4 * sign, sign * .45, 20, 3.2, gold);
        leaf(ctx, 23, 7 * sign, -sign * .21, 11, 2, gold);
        dot(ctx, 24, 13 * sign, 1.75, dark);
      }
      dot(ctx, 35, 0, 2.4, dark);
      dot(ctx, 41, 0, 1.5, gold);
    }
    dot(ctx, 0, 0, 2.6, gold);
  }
  ctx.restore();
}

function border(ctx, thread, gold, dark) {
  ctx.save();
  for (let side = 0; side < 4; side++) {
    ctx.translate(SIZE, 0);
    ctx.rotate(TAU / 4);
    ctx.strokeStyle = thread;
    ctx.lineWidth = .85;
    ctx.beginPath();
    ctx.moveTo(38, 15);
    ctx.lineTo(SIZE - 38, 15);
    ctx.moveTo(42, 18);
    ctx.lineTo(SIZE - 42, 18);
    ctx.stroke();
    for (let i = -10; i <= 10; i++) {
      const x = 180 + i * 13;
      leaf(ctx, x - 4, 11, 0, 8, 2.6, thread);
      dot(ctx, x + 6.5, 11, 1.1, gold);
      dot(ctx, x, 21.5, 1.25, thread);
      dot(ctx, x + 6.5, 21.5, .78, thread);
    }
    bloom(ctx, 30, 30, 14, thread, dark);
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(30, 30);
      ctx.rotate(Math.PI / 4);
      ctx.scale(1, sign);
      leaf(ctx, 16, 0, .04, 18, 3.1, gold);
      leaf(ctx, 14, 4, .38, 21, 3.8, thread);
      leaf(ctx, 10, 10, .84, 28, 3.5, gold);
      for (let i = 0; i < 7; i++) dot(ctx, 11 + Math.sin(i * .6) * 3, 17 + 4 * i, 1.25, thread);
      ctx.restore();
    }
    for (const x of [94, 266]) {
      bloom(ctx, x, 40, 10, thread, dark, 6);
      for (const sign of [-1, 1]) {
        leaf(ctx, x + sign * 8, 39, sign > 0 ? -.32 : Math.PI + .32, 19, 3.4, thread);
        leaf(ctx, x + sign * 8, 43, sign > 0 ? .08 : Math.PI - .08, 12, 2.4, gold);
        for (let i = 0; i < 4; i++) dot(ctx, x + sign * (23 + i * 5), 41 - i * 1.5, 1.45 - i * .19, thread);
      }
    }
  }
  ctx.restore();
}

export function printMotif(ctx, motif, index, stage, revealed) {
  const cream = '#ffedc8', navy = '#172745', gold = '#edb342', tan = '#a45823';
  const thread = revealed ? cream : stage ? '#fff0b5bd' : '#97572493';
  border(ctx, thread, revealed ? gold : thread, stage ? navy : cream);
  if (index === 0) bloom(ctx, 180, 180, 18, stage ? cream : tan, gold);
  if (index === 1) {
    for (const x of [131, 229]) bloom(ctx, x, x, 10, thread, gold);
    bloom(ctx, 180, 180, 10, thread, gold);
  }
  for (const loop of motif.loops) {
    const pale = loop.stage !== 2;
    ctx.save();
    ctx.globalAlpha = revealed ? .93 : stage ? .6 : .54;
    const ink = revealed ? (pale ? navy : cream) : stage ? '#652e14' : '#a05d24';
    seeds(ctx, loop, index, ink, cream, revealed ? (pale ? tan : gold) : ink);
    const { points } = loop;
    for (let i = 0; i < points.length; i += 6) {
      const p = points[i];
      const near = points[(i + 2) % points.length];
      const a = Math.atan2(near.y - p.y, near.x - p.x);
      dot(ctx, p.x - Math.sin(a) * 9, p.y + Math.cos(a) * 9, i % 12 ? .75 : 1.1, ink);
      if (revealed && !(i % 12)) dot(ctx, p.x + Math.sin(a) * 7, p.y - Math.cos(a) * 7, .95, cream);
    }
    ctx.restore();
  }
}

export function swatch(canvas, motif, index) {
  const ctx = canvas.getContext('2d');
  const s = canvas.width / SIZE;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.fillStyle = pigments[3];
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (const loop of motif.loops) {
    ctx.fillStyle = pigments[loop.stage];
    ctx.fill(outline(loop.points));
  }
  printMotif(ctx, motif, index, 3, true);
}
