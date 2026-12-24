import { columns, rows, clipStrength } from './shuffle.js';

export async function loadKitchen() {
  const art = {};
  const names = ['alphabet', 'title', 'market', 'table', 'cookies', 'pin', 'tomato', 'cookie', 'paper', 'clip'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  await Promise.all(['FridgeScript', 'FridgePen', 'FridgeType'].map(face => document.fonts.load('24px ' + face)));
  return art;
}

// Board, paper and cat share the same plane, including in the stacked phone layout.
export function layout(w, h) {
  const portrait = w < h * .94;
  let cx, cy, dx, dy, title, photo, coupon, note, cat;
  if (portrait) {
    const head = Math.min(h * .315, w * .65);
    const foot = Math.min(h * .24, w * .48);
    dx = Math.min(w * .93 / columns, (h - head - foot) / rows * 1.18);
    dy = Math.min((h - head - foot) / rows, dx * 1.11);
    cx = w * .504;
    cy = (h + head - foot) / 2;
    title = [w * .282, head * .5, Math.min(w * .407, head * .9)];
    photo = [w * .24, h - foot * .46, Math.min(w * .28, foot * .69)];
    coupon = [w * .17, h - foot * .13, Math.min(w * .31, foot * .75)];
    note = { x: w * .72, y: head * .12, width: Math.min(w * .36, head * .64) };
    cat = { x: w * .731, y: h + 6, height: foot * 1.06 };
  } else {
    const narrow = w < h * 1.55;
    dx = Math.min(w * (narrow ? .53 : .493) / columns, h * .185);
    dy = Math.min(h * .94 / rows, dx * 1.19);
    cx = w * (narrow ? .45 : .493);
    cy = h * .5;
    const left = cx - dx * columns / 2;
    const right = cx + dx * columns / 2;
    const span = Math.min(left - w * (narrow ? .019 : .055), h * .42);
    const middle = left - span * .53;
    title = [middle, h * .243, span];
    photo = [middle - span * .062, h * .608, span * .79];
    coupon = [middle - span * .32, h * .906, span * .94];
    const width = Math.min((w - right) * (narrow ? .82 : .78), h * .38);
    note = { x: right + (w - right) * .49, y: Math.max(h * .07, h * .29 - width * .59), width };
    cat = { x: right + (w - right) * .554, y: h + 6, height: Math.min((w - right) * .9, h * .46) };
  }
  const left = cx - columns * dx / 2;
  const top = cy - rows * dy / 2;
  const size = Math.min(dx, dy);
  const point = ({ x, y }) => ({ x: left + (x + .5) * dx, y: top + (y + .5) * dy });
  const cell = (x, y) => ({ x: Math.floor((x - left) / dx), y: Math.floor((y - top) / dy) });
  return { w, h, portrait, dx, dy, size, point, cell, title, photo, coupon, note, cat };
}

function shadow(ctx, size) {
  ctx.shadowOffsetX = -size * .45;
  ctx.shadowOffsetY = size;
  ctx.shadowBlur = size * 1.25;
  ctx.shadowColor = '#421d0594';
}

function drawPhoto(ctx, art, [x, y, width], index) {
  const prints = [art.market, art.table, art.cookies];
  const captions = ['Market day!', 'Pasta night', 'Cookie time'];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(.105);
  ctx.scale(width / 200, width / 200);
  ctx.save();
  shadow(ctx, width * .04);
  ctx.drawImage(art.paper, -100, -113, 200, 226);
  ctx.restore();
  ctx.drawImage(prints[index], -90, -103, 180, 180);
  ctx.strokeStyle = '#6c3e1f47';
  ctx.strokeRect(-90, -103, 180, 180);
  ctx.fillStyle = '#344567';
  ctx.font = '24px FridgePen';
  ctx.textAlign = 'center';
  ctx.fillText(captions[index], 6, 105);
  shadow(ctx, width * .035);
  ctx.drawImage(art.pin, -22, -137, 44, 44);
  ctx.restore();
}

function drawCoupon(ctx, art, [x, y, width]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.21);
  ctx.scale(width / 240, width / 240);
  ctx.save();
  shadow(ctx, width * .027);
  ctx.drawImage(art.paper, -120, -63, 240, 126);
  ctx.restore();
  ctx.fillStyle = '#e57f0e35';
  ctx.fillRect(-120, -63, 240, 126);
  ctx.strokeStyle = '#985015a3';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.strokeRect(-114, -57, 228, 114);
  ctx.beginPath();
  ctx.moveTo(0, -57);
  ctx.lineTo(0, 57);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#aa3920';
  ctx.font = '30px FridgeScript';
  ctx.fillText('Sunny’s', -57, -6);
  ctx.font = '600 49px FridgeType';
  ctx.fillText('10¢', 56, 1);
  ctx.fillStyle = '#285f51';
  ctx.font = '600 15px FridgeType';
  ctx.fillText('MARKET', -57, 15);
  ctx.font = '600 20px FridgeType';
  ctx.fillText('O F F', 56, 25);
  ctx.restore();
}

export function decorate(ctx, art, frame, game) {
  const { w, h, title, photo, coupon, point, size } = frame;
  ctx.clearRect(0, 0, w, h);
  drawPhoto(ctx, art, photo, game.index);
  drawCoupon(ctx, art, coupon);
  const [x, y, width] = title;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.068);
  shadow(ctx, width * .023);
  ctx.drawImage(art.title, -width / 2, -width * .465, width, width * .93);
  ctx.restore();
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const p = point({ x: i, y: j });
      if (game.fixed(i, j)) {
        ctx.save();
        shadow(ctx, size * .068);
        ctx.drawImage(game.index === 1 ? art.tomato : art.cookie,
          p.x - size * .385, p.y - size * .385, size * .77, size * .77);
        ctx.restore();
      } else {
        const r = Math.max(1.65, size * .039);
        for (const [offset, color] of [[r * .42, '#fffad96e'], [0, '#2f5c453d']]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y + offset, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

const heart = new Path2D('M0 10C-4 6-13 0-10-6Q-6-13 0-7Q6-13 10-6C13 0 4 6 0 10Z');
const tick = new Path2D('M-2 2L6 9Q16-9 27-17');

// Render the lettering and pencil marks once per change, not on every wobble.
export function shoppingList(art, game) {
  const paper = document.createElement('canvas');
  paper.width = 504;
  paper.height = 632;
  const ctx = paper.getContext('2d');
  ctx.scale(2, 2);
  ctx.translate(126, 0);
  ctx.fillStyle = '#ac8050';
  ctx.fillRect(-123, 5, 240, 305);
  ctx.drawImage(art.paper, -122, 3, 240, 305);
  ctx.drawImage(art.paper, -120, 0, 240, 305);
  ctx.fillStyle = '#346eac69';
  for (let y = 74; y < 300; y += 37) ctx.fillRect(-120, y, 240, 1);
  ctx.fillStyle = '#ca372947';
  ctx.fillRect(-63, 12, 1, 250);
  ctx.textAlign = 'center';
  ctx.font = '30px FridgePen';
  ctx.fillStyle = '#203a6c';
  ctx.fillText('Shopping List', 0, 65);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#193c73';
  ctx.lineWidth = 1.8;
  ctx.stroke(new Path2D('M-94 68 Q28 65 95 69'));
  ctx.textAlign = 'left';
  ctx.font = '32px FridgePen';
  game.kitchen.words.forEach((word, i) => {
    const y = 96 + i * 37;
    ctx.save();
    ctx.translate(-89, y);
    ctx.rotate(Math.sin(i * 4) * .023);
    ctx.stroke(new Path2D('M-9-9 L9-10 L10 8 L-9 9 Z'));
    ctx.fillText(word, 42, 11);
    if (game.checked.has(word)) {
      ctx.strokeStyle = '#c12d19';
      ctx.lineWidth = 4;
      ctx.stroke(tick);
      ctx.lineWidth = 2;
      const end = 50 + ctx.measureText(word).width;
      ctx.beginPath();
      ctx.moveTo(35, 4);
      ctx.quadraticCurveTo(85, -2, end, -3);
      ctx.stroke();
    }
    ctx.restore();
  });
  ctx.fillStyle = '#34486b';
  ctx.font = '550 20px FridgeType';
  ctx.fillText('Clip', -75, 287);
  for (let i = 0; i < clipStrength; i++) {
    ctx.save();
    ctx.translate(-9 + i * 36, 280);
    ctx.strokeStyle = '#ad301c';
    ctx.fillStyle = '#d43a23';
    if (i < game.hearts) ctx.fill(heart);
    ctx.stroke(heart);
    ctx.restore();
  }
  return paper;
}

export function drawPaper(ctx, art, frame, game, paper, hitAge, reduced) {
  const { x, y, width } = frame.note;
  const lost = clipStrength - game.hearts;
  const shake = reduced ? 0 : Math.sin(hitAge * 23) * Math.exp(-hitAge * 5);
  const fall = game.phase !== 'lost' ? 0 : reduced ? 1 : Math.min(1, hitAge * hitAge * 1.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 240, width / 240);
  ctx.save();
  ctx.translate(0, lost * 13 + fall * frame.h * 300 / width);
  ctx.rotate([.081, -.085, .134, .36][lost] + shake * .29 + fall * .5);
  shadow(ctx, width * .032);
  ctx.drawImage(paper, -126, 0, 252, 316);
  ctx.restore();
  if (game.phase !== 'lost') {
    ctx.rotate(shake * -.18);
    shadow(ctx, width * .031);
    ctx.drawImage(art.clip, -34, -33, 68, 68);
  }
  ctx.restore();
}
