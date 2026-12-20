import { surface } from './materials.js';

function type(ctx, text, x, y, font, color = '#09284a') {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.fillText(text, x, y);
}

function waves(ctx) {
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 66; i++) {
    ctx.strokeStyle = i % 2 ? '#266c8a36' : '#ffffffa3';
    ctx.beginPath();
    for (let x = 0; x <= 1200; x += 5) {
      const y = 116 + 9 * i + 39 * Math.sin(x / 72 + i * .16)
        + 27 * Math.sin(x / 41 - i * .12);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function seal(ctx, grade) {
  ctx.save();
  ctx.translate(1031, 281);
  const foil = ctx.createLinearGradient(-112, -96, 112, 94);
  ['#55b1cf', '#b4ecca', '#fff9ad', '#f2c3eb', '#64c1e2'].forEach((color, i) => foil.addColorStop(i / 4, color));
  ctx.fillStyle = foil;
  ctx.beginPath();
  for (let n = 0; n < 96; n++) {
    const r = n % 2 ? 102 : 112;
    const angle = n * Math.PI / 48;
    ctx.lineTo(r * Math.cos(angle), r * Math.sin(angle));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#144c60';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const radius of [91, 97]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  type(ctx, 'CLASS', 0, -29, '700 26px Spline, monospace');
  type(ctx, grade, 0, 59, '111px Racing, sans-serif');
  ctx.restore();
}

function permit(ctx, run, photo, icon) {
  const paper = ctx.createLinearGradient(0, 0, 1200, 730);
  paper.addColorStop(0, '#82dec7');
  paper.addColorStop(.48, '#ebffed');
  paper.addColorStop(1, '#8fcff4');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1200, 730);
  waves(ctx);
  ctx.fillStyle = '#0c2949';
  ctx.fillRect(0, 0, 1200, 126);
  ctx.drawImage(icon, 33, 20, 112, 84);
  type(ctx, 'Flying Saucer License', 170, 87, '76px Racing, sans-serif', '#f6ffed');
  type(ctx, 'EARTH', 1000, 77, '700 40px Spline, monospace', '#ddff1e');
  ctx.fillStyle = '#e1ff27';
  ctx.fillRect(0, 126, 1200, 10);
  const pw = Math.min(466, 507 * photo.width / photo.height);
  const ph = pw * photo.height / photo.width;
  ctx.fillStyle = '#f7fff7';
  ctx.fillRect(31, 166, 486, 527);
  ctx.fillStyle = '#0c2949';
  ctx.fillRect(41, 176, 466, 507);
  ctx.drawImage(photo, 274 - pw / 2, 430 - ph / 2, pw, ph);
  seal(ctx, run.course.grade);
  type(ctx, 'PILOT', 554, 217, '700 30px Spline, monospace');
  type(ctx, 'Unidentified', 550, 288, '62px Racing, sans-serif');
  type(ctx, 'TEST SITE', 554, 353, '600 26px Spline, monospace');
  type(ctx, run.course.name, 553, 401, '800 42px Onest, sans-serif');
  ctx.fillStyle = '#0a547888';
  ctx.fillRect(554, 435, 600, 2);
  type(ctx, 'GNOME', 554, 493, '700 28px Spline, monospace');
  type(ctx, 'SAUCER', 863, 493, '700 28px Spline, monospace');
  type(ctx, 'Sharp', 552, 550, '800 52px Onest, sans-serif');
  type(ctx, 'Blurred', 861, 550, '800 52px Onest, sans-serif');
  ctx.fillStyle = '#0c2949';
  ctx.fillRect(553, 596, 647, 88);
  type(ctx, 'SCORE  ' + run.score + ' / 100', 577, 655, '700 39px Spline, monospace', '#f2ffe2');
  for (let i = 0; i < 4; i++) {
    const x = 1020 + i * 34;
    ctx.fillStyle = '#dcff32';
    ctx.beginPath();
    ctx.moveTo(x, 615);
    ctx.lineTo(x + 19, 615);
    ctx.lineTo(x - 2, 665);
    ctx.lineTo(x - 21, 665);
    ctx.fill();
  }
}

export function printResult(run, photo, icon) {
  const shot = run.shots.at(-1);
  const ctx = shot.passed ? surface(1200, 730) : surface(photo.width + 52, photo.height + 152);
  ctx.imageSmoothingQuality = 'high';
  if (shot.passed) {
    permit(ctx, run, photo, icon);
  } else {
    ctx.fillStyle = '#fbfbee';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(photo, 26, 26);
    ctx.textAlign = 'center';
    type(ctx, 'REJECTED', ctx.canvas.width / 2, photo.height + 117, '700 63px Spline, monospace', '#ba3b21');
  }
  ctx.canvas.setAttribute('role', 'img');
  ctx.canvas.setAttribute('aria-label', [
    shot.passed ? 'Flying Saucer License, Class ' + run.course.grade + '. Score: ' + run.score + '.' : 'Rejected photo.',
    shot.sharp ? 'Sharp gnome giving a thumbs-up.' : 'Out-of-focus gnome.',
    shot.blurred ? 'Motion-blurred saucer.' : 'Clearly visible saucer.',
  ].join(' '));
  return ctx.canvas;
}
