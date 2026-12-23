import { clamp, days, jobs } from './timetable.js';

export const red = '#ad2e1d';
export const green = '#134c45';
const slants = [-.036, .021, -.017, .04, -.033, .029, -.021];

export function offscreen(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas.getContext('2d');
}

export function text(ctx, value, x, y, size, color, weight = 750, face = 'XP Condensed', max = 9999) {
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = weight + ' ' + size + 'px "' + face + '"';
  ctx.fillText(value, x, y, max);
}

// The illustrated layer is separate so the eraser can roll back just the ink.
function print(art, week, day, w, h) {
  const stock = offscreen(360, 504);
  const ink = offscreen(360, 504);
  const cell = [1, 2, 0, 3, 1, 0, 2][day];
  stock.save();
  if (cell === 3) stock.setTransform(-1, 0, 0, -1, 360, 504);
  stock.drawImage(art.pages, cell % 2 * 384, (cell >> 1) * 516, 384, 516, 0, 0, 360, 504);
  stock.restore();
  const color = day === 1 || day === 6 ? red : green;
  stock.save();
  stock.globalCompositeOperation = 'source-atop';
  const tint = stock.createLinearGradient(30, 0, 325, 505);
  tint.addColorStop(0, '#fcd98a29');
  tint.addColorStop(.55, '#efb9520b');
  tint.addColorStop(1, '#8b56112a');
  stock.fillStyle = tint;
  stock.fillRect(0, 0, 360, 504);
  stock.fillStyle = color;
  stock.fillRect(23, 116, 314, 4);
  stock.fillRect(23, 125, 314, 2);
  stock.fillRect(44, 409, 272, 2);
  stock.restore();
  const short = w < 75 || h < 108;
  const name = short ? days[day].slice(0, 3) : days[day];
  text(stock, name.toUpperCase(), 180, 74, short ? 74 : w < 100 ? 63 : 54, color, 810, 'XP Condensed', 316);
  text(stock, 7 * week + day + 1, 180, 203, 116, color, 850, 'XP Besley', 242);
  ink.drawImage(art.engravings, day % 3 * 352, Math.floor(day / 3) * 224, 352, 224, 62, 264, 236, 135);
  ink.globalCompositeOperation = 'source-in';
  ink.fillStyle = day === 6 ? red : '#133e44';
  ink.fillRect(0, 0, 360, 504);
  ink.globalCompositeOperation = 'source-over';
  const small = w < 100 || h < 145;
  text(ink, jobs[day], 180, 444, small ? 63 : 40, color, 750, small ? 'XP Condensed' : 'XP Besley', 240);

  // Bake the cast shadow once. Ink is flush with the page, not floating above it.
  const sheet = offscreen(432, 594);
  sheet.shadowColor = '#2e1305ae';
  sheet.shadowOffsetX = 12;
  sheet.shadowOffsetY = 19;
  sheet.shadowBlur = 18;
  sheet.drawImage(stock.canvas, 36, 36);
  sheet.shadowColor = 'transparent';
  sheet.drawImage(ink.canvas, 36, 36);
  return { stock: stock.canvas, ink: ink.canvas, sheet: sheet.canvas };
}

export function calendarLayout(w, h) {
  const tall = h > w * .87;
  const narrow = w < 620;
  const board = h * (tall ? .615 : .56);
  const bleed = (narrow ? .074 : .008) * w;
  const pitch = (w + bleed * 2) * .796 / (tall ? 4 : 7);
  const row = board * (tall ? .398 : .772);
  const pageW = Math.min(pitch * .91, row * .76);
  const pageH = Math.min(row * .9, pageW * 1.69);
  const pin = Math.min(pageW * .38, pageH * .28);
  const pinRise = pin * .66;
  // Staggered rows need room for the lower tacks beneath the tilted upper sheets.
  const rowPitch = Math.max(row, pageH + pinRise + pageW * .035);
  const pages = days.map((_, i) => {
    const col = tall ? (i < 4 ? i - 1.5 : i - 5) : i - 3;
    const mid = board * .566 + (tall ? rowPitch * (i < 4 ? -.5 : .5) : 0);
    const x = w / 2 + pitch * col;
    const y = mid - pageH / 2;
    return { x, y, w: pageW, h: pageH, pin, hitTop: y - pinRise, angle: slants[i] };
  });
  return { pages, board, bleed, tall };
}

export function calendar(art, week, w, h) {
  const layout = calendarLayout(w, h);
  layout.pages.forEach((card, day) => Object.assign(card, print(art, week, day, card.w, card.h)));
  return layout;
}

export function makeHooks(pins) {
  return [0, 1, 2].map(color => {
    const ctx = offscreen(252, 270);
    ctx.shadowColor = '#310e00bc';
    ctx.shadowOffsetX = 14;
    ctx.shadowOffsetY = 33;
    ctx.shadowBlur = 16;
    ctx.drawImage(pins, color * 180, 0, 180, 180, 36, 18, 180, 180);
    return ctx.canvas;
  });
}

export function hook(ctx, art, color, x, y, size) {
  ctx.drawImage(art.hooks[color], x - size * .6, y - size * .73, size * 1.4, size * 1.5);
}

function thread(ctx, a, b, scale, focus) {
  const margin = b.y - a.y > b.h;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  if (margin) {
    const x = a.x + a.w * .54;
    ctx.bezierCurveTo(x, a.y - 25 * scale, x, a.y, x, b.y - b.pin * .32);
    ctx.quadraticCurveTo(x, b.y, b.x, b.y);
  } else {
    ctx.quadraticCurveTo((a.x + b.x) / 2, a.y - a.pin * .71, b.x, b.y);
  }
  ctx.lineCap = 'round';
  ctx.shadowColor = '#4b1509aa';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 2;
  ctx.strokeStyle = '#781a0b';
  ctx.lineWidth = Math.max(2, scale * (focus ? 5 : 3.8));
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = focus ? '#ffbd62' : '#f45732';
  ctx.lineWidth *= .55;
  ctx.stroke();
}

export function pinWall(ctx, layout, art, game, focus, reduced) {
  const { pages } = layout;
  ctx.save();
  for (const { from, to, stamp } of game.plan.links) {
    if (!game.sheets[from].pins || !game.pending({ to, stamp }) || game.erased.includes(from)) continue;
    const a = pages[from], b = pages[to];
    thread(ctx, a, b, a.w / 150, focus === from || focus === to);
  }
  pages.forEach(({ x, y, w, pin }, day) => {
    const sheet = game.sheets[day];
    const count = sheet?.pins ?? 1;
    if (!count) return;
    const active = focus === day;
    const blocked = game.blocked(day) && day !== 6;
    const color = day === 6 || blocked ? 2 : game.risk(day) ? 0 : 1;
    if (blocked) {
      ctx.strokeStyle = '#684622';
      ctx.lineWidth = pin * .083;
      ctx.beginPath();
      ctx.arc(x, y, pin * .38, 0, 2 * Math.PI);
      ctx.stroke();
    }
    const lift = active && !reduced ? .38 : 0;
    for (const side of count === 2 ? [-1, 1] : [sheet?.side ?? 0]) {
      const px = x + side * w * .26;
      if (active || (day === 0 && !game.history.length)) {
        ctx.beginPath();
        ctx.arc(px + pin * .1, y - pin * .15, pin * (.51 + (reduced ? 0 : Math.sin(game.time * 4) * .047)), 0, 2 * Math.PI);
        ctx.strokeStyle = '#fff1a5';
        ctx.lineWidth = Math.max(1.5, w * .018);
        ctx.stroke();
      }
      hook(ctx, art, color, px, y - pin * lift * .2, pin * (1 + lift * .22));
    }
    if (blocked) {
      ctx.save();
      ctx.translate(x - pin * .23, y);
      ctx.scale(pin / 48, pin / 48);
      ctx.fillStyle = green;
      ctx.strokeStyle = green;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 6, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(-10, 0, 20, 15);
      ctx.fillStyle = '#ffefa8';
      ctx.fillRect(-1.5, 5, 3, 6);
      ctx.restore();
    }
  });
  ctx.restore();
}

export function erasure(game, day, reduced) {
  const i = game.erased.indexOf(day);
  if (i < 0) return 0;
  return reduced ? 1 : clamp((game.time - game.brokenAt - .18 * i) / .84, 0, 1);
}

export function cancellation(ctx, x, y, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.19);
  ctx.strokeStyle = red;
  ctx.lineWidth = w * .021;
  ctx.strokeRect(-w * .45, -w * .16, w * .9, w * .32);
  text(ctx, 'ERASED', 0, 0, w * .245, red, 900);
  ctx.restore();
}

export function page(ctx, { sheet, stock, ink }, w, h, fade) {
  if (!fade) {
    ctx.drawImage(sheet, -w * .6, -h / 14, w * 1.2, h * 594 / 504);
    return;
  }
  if (fade === 1) {
    ctx.drawImage(stock, -w / 2, 0, w, h);
    cancellation(ctx, 0, h * .72, w);
    return;
  }
  const strips = 36;
  for (let i = 0; i < strips; i++) {
    const d = i / strips - 1 + fade * 1.45;
    const wave = Math.exp(-d * d * 32) * Math.sin(21 * d);
    const x = w * (i / strips - .5);
    const slice = [i * stock.width / strips, 0, stock.width / strips, stock.height, x, wave * h * .08, w / strips + .8, h];
    ctx.drawImage(stock, ...slice);
    if (d < 0) ctx.drawImage(ink, ...slice);
    if (d > 0 && d < .42) {
      ctx.fillStyle = d < .06 ? '#d65020' : '#173d37';
      ctx.fillRect(x + d * w * .19, h * (.7 - d + Math.sin(i * 7) * .23), w * .025, h * .02);
    }
  }
  if (fade > .7) cancellation(ctx, 0, h * .72, w);
}
