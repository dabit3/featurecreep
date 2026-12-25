import { board, clearAt, dryTime, position, writeTime } from './lesson.js';

const star = new Path2D('M0 -24L7 -7L24 -5L11 6L15 23L0 14L-16 24L-12 6L-25 -5L-7 -8Z');
const swoop = new Path2D('M-115 3 Q-62 -19 -37 -7 Q-29 -2 -44 3 Q-60 6 -42 -16 Q-36 -23 -18 -27 M-29 -34L-13 -27L-22 -15');

function write(ctx, word) {
  ctx.fillStyle = word.color;
  ctx.strokeStyle = word.color;
  const x = word.star ? 28 : 0;
  if (word.star) {
    ctx.save();
    ctx.translate(-word.width / 2 + 25, -2);
    ctx.rotate(-.23);
    ctx.fillStyle = '#ffcf39';
    ctx.fill(star);
    ctx.lineWidth = 4.5;
    ctx.stroke(star);
    ctx.restore();
  }
  ctx.font = '67px "Homework Brush", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(word.text, x, 19, word.width - (word.star ? 56 : 4));
  ctx.lineWidth = 1.2;
  ctx.strokeText(word.text, x, 19, word.width - (word.star ? 56 : 4));
  if (word.star) {
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-word.width / 2 + 51, 32);
    ctx.quadraticCurveTo(x + 14, 25, word.width / 2 - 4, 30);
    ctx.stroke();
  } else if (word.slot % 3 === 1) {
    ctx.translate(word.width / 2 - 4, -27);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(5, -16);
    ctx.moveTo(8, 0);
    ctx.lineTo(19, -8);
    ctx.stroke();
  }
}

function ghost(ctx, word) {
  ctx.save();
  ctx.globalAlpha = word.done ? word.residue * .87 : .15;
  write(ctx, word);
  ctx.restore();
  // Fine horizontal streaks left in the direction of the felt nap.
  ctx.save();
  ctx.fillStyle = word.color;
  for (let i = 0; i < 17; i++) {
    const dx = Math.sin(i * 11 + word.slot) * 19;
    ctx.globalAlpha = word.smeared ? .072 : .034;
    ctx.fillRect(-word.width / 2 + dx, -29 + i * 3.6, word.width - dx * 2, i % 3 + .5);
  }
  ctx.restore();
}

function gauge(ctx, word) {
  const w = word.width * .86;
  const x = -w / 2;
  const y = 44;
  ctx.fillStyle = '#98a8ad80';
  ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = '#cc4951';
  ctx.fillRect(x, y, clearAt * w, 7);
  ctx.fillStyle = '#109161';
  ctx.fillRect(x + clearAt * w, y - 1, (.25 - clearAt) * w, 9);
  ctx.fillStyle = '#142d46';
  ctx.fillRect(x + word.residue * w - 2.5, y - 5, 5, 17);
}

function drawWord(ctx, word, time, still) {
  const writing = word.added && Math.min(1, (time - word.added) / writeTime);
  if (word.added && !still && writing < 1) {
    const nib = (writing - .5) * word.width;
    ctx.save();
    ctx.translate(nib, Math.sin(writing * 39) * 16);
    ctx.rotate(-.63);
    ctx.fillStyle = word.color;
    ctx.fillRect(0, -5, 18, 10);
    ctx.fillRect(14, -12, 78, 24);
    ctx.fillStyle = '#fff9e7';
    ctx.fillRect(28, -11, 49, 22);
    ctx.restore();
    ctx.beginPath();
    ctx.rect(-word.width / 2, -64, writing * word.width, 128);
    ctx.clip();
  }
  if (word.covered) {
    ghost(ctx, word);
    if (!word.done || time - word.finished < dryTime) gauge(ctx, word);
    if (word.done) return;
    const strip = word.width / word.ink.length;
    ctx.beginPath();
    word.ink.forEach((ink, i) => {
      if (ink === 1) ctx.rect(i * strip - word.width / 2, -60, strip + .25, 120);
    });
    ctx.clip();
  }
  write(ctx, word);
}

function showIncoming(ctx, point, left, still, columns) {
  const w = board.width / columns - 46;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.fillStyle = '#ffcb3c37';
  ctx.strokeStyle = '#bd5914';
  ctx.lineWidth = 3;
  ctx.setLineDash([11, 10]);
  ctx.lineDashOffset = still ? 0 : left * 45;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -47, w, 94, 17);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8d4315';
  ctx.textAlign = 'center';
  ctx.font = '44px "Homework Brush", sans-serif';
  ctx.fillText('In ' + left.toFixed(1) + 's', 0, 15);
  ctx.restore();
}

export function createBoard(canvas) {
  const ctx = canvas.getContext('2d');
  let width, height;
  const resize = () => {
    const ratio = Math.min(2.5, window.devicePixelRatio || 1);
    width = canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    height = canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  };
  resize();

  function draw(day, cursor, still) {
    const scale = Math.min(width / board.width, height / board.height * 1.16);
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.lineJoin = ctx.lineCap = 'round';
    const place = point => ctx.setTransform(scale, 0, 0, scale, point.x / board.width * width, point.y / board.height * height);
    for (const word of day.slots) {
      if (!word || day.warning?.slot === word.slot) continue;
      ctx.save();
      place(word);
      ctx.rotate(word.angle);
      drawWord(ctx, word, day.elapsed, still);
      ctx.restore();
    }
    if (day.warning) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const point = position(day.warning.slot, day.lesson.columns);
      point.x *= width / (scale * board.width);
      point.y *= height / (scale * board.height);
      showIncoming(ctx, point, day.warning.at - day.elapsed, still, day.lesson.columns);
    }
    if (cursor.keyboard) {
      place(position(cursor.slot, day.lesson.columns));
      const w = board.width / day.lesson.columns - 18;
      ctx.strokeStyle = '#1b598b';
      ctx.lineWidth = 4;
      ctx.setLineDash([13, 9]);
      ctx.beginPath();
      ctx.roundRect(-w / 2, -59, w, 118, 16);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (day.phase === 'ready' && day.index === 0) {
      place(position(4, 3));
      ctx.strokeStyle = '#1c4574';
      ctx.lineWidth = 4;
      ctx.translate(48, 60);
      ctx.stroke(swoop);
    }
  }

  return { draw, resize };
}
