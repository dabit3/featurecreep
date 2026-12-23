import { place } from './delivery.js';
import { circle, rng } from './print.js';

export function layout(mode, card, step) {
  const portrait = mode === 'portrait', close = mode === 'close';
  const width = close ? 10.5 : portrait ? 11.6 : 21;
  const height = close ? 5.6 : portrait ? 15.6 : 10.35;
  const pools = close ? Array(4).fill([5.38, 3.23]) : portrait ?
    [[3.45, 5.61], [7.98, 6.24], [8.05, 11.96], [3.73, 12.15]] :
    [[4.24, 6.42], [8.52, 7.19], [12.82, 6.61], [16.81, 7.24]];
  const islands = close ? Array(5).fill([1.32, 3.12]) : portrait ?
    [[1.36, 5.42], [5.72, 5.96], [10.24, 8.85], [5.81, 11.68], [1.46, 12.18]] :
    [[1.65, 6.16], [6.38, 6.66], [10.65, 6.81], [14.94, 6.75], [19.25, 7.24]];
  const rests = close ? Array(4).fill([2.89, 4.07]) : portrait ?
    [[1.67, 7.84], [5.7, 8.3], [10.21, 11.35], [5.81, 13.87]] :
    [[2.14, 8.47], [6.37, 8.62], [10.68, 8.65], [14.91, 8.6]];
  if (close) islands[step + 1] = [8.72, 3.62];
  const gaps = card.gaps.map(({ rows, left, right }, i) => {
    const [cx, cy] = pools[i], w = rows[0].length, h = rows.length;
    const x = cx - w / 2, y = cy - h / 2;
    const reverse = portrait && i >= 2;
    const a = [x - .095, y + left + .5], b = [x + w + .095, y + right + .5];
    return { x, y, cx, cy, w, h, reverse, start: reverse ? b : a, end: reverse ? a : b };
  });
  return { width, height, portrait, close, gaps, islands, rests };
}

export function itinerary(board, state, path) {
  const { step } = state;
  const g = board.gaps[step];
  const points = path.map(c => [g.x + c.x + .5, g.y + c.y + .5]);
  if (g.reverse) points.reverse();
  return [board.islands[step], g.start, ...points, g.end, board.islands[step + 1]];
}

export function center(g, pose, piece) {
  return [g.x + pose.x + piece.width / 2, g.y + pose.y + piece.height / 2];
}

export function cellAt(point, g, state) {
  return place(state.ids, state).find(c =>
    Math.abs(g.x + c.x + .5 - point[0]) <= .51 && Math.abs(g.y + c.y + .5 - point[1]) <= .51);
}

export function dropPosition(point, g, game, pose) {
  if (pose && pose.rotation === game.state.rotation && cellAt(point, g, { ...pose, ids: game.state.ids })) {
    return [pose.x, pose.y];
  }
  const { width, height } = game.piece;
  return [point[0] - g.x - width / 2, point[1] - g.y - height / 2];
}

export function onWater([x, y], g) {
  return Math.abs(x - g.cx) <= g.w / 2 + .43 && Math.abs(y - g.cy) <= Math.max(1.66, g.h / 2 + .38);
}

function postmark(ctx, [x, y], color, letters, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.19);
  ctx.scale(size, size);
  circle(ctx, 0, 0, 1, null, color, .049);
  circle(ctx, 0, 0, .92, null, color, .018);
  circle(ctx, 0, 0, .59, null, color, .03);
  ctx.fillStyle = color;
  ctx.font = 'bold .24px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < letters.length; i++) {
    ctx.save();
    ctx.rotate(.305 * (i - (letters.length - 1) / 2));
    ctx.fillText(letters[i], 0, -.755);
    ctx.restore();
  }
  ctx.fillText('✦   ✦   ✦', 0, .73);
  circle(ctx, -.75, .12, .05, color);
  circle(ctx, .75, .12, .05, color);
  ctx.lineWidth = .053;
  ctx.strokeRect(-.37, -.23, .74, .46);
  ctx.beginPath();
  ctx.moveTo(-.37, -.22);
  ctx.lineTo(0, .052);
  ctx.lineTo(.37, -.22);
  ctx.stroke();
  ctx.restore();
}

function trail(ctx, start, end, bend) {
  const [x, y] = start;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + end[0]) * .5 + bend * .23, (y + end[1]) * .5 + bend, ...end);
  ctx.strokeStyle = '#66482bb3';
  ctx.lineWidth = .052;
  ctx.lineCap = 'round';
  ctx.setLineDash([.084, .115]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function splashes(ctx, art, board) {
  const random = rng(91);
  const { width, height } = board;
  for (let i = 0; i < width * height * 1.06; i++) {
    const x = random() * width, y = random() * height;
    if (board.gaps.some(g => Math.abs(g.cx - x) < g.w / 2 && Math.abs(g.cy - y) < 1.85)) continue;
    const size = .06 + Math.pow(random(), 4) * .61;
    const k = Math.floor(random() * 9);
    ctx.drawImage(art.drops, k % 3 * 150, Math.floor(k / 3) * 150, 150, 150, x, y, size, size);
  }
}

function postcard(ctx, art, board, card) {
  const { width: w, height: h, portrait, close } = board;
  const picture = art[card.art];
  if (portrait) {
    const top = picture.height * .55, bottom = picture.height * .63;
    ctx.drawImage(picture, 0, 0, picture.width, top, 0, 0, w, 3.71);
    ctx.drawImage(picture, 0, top, picture.width, bottom - top, 0, 3.7, w, h - 5.78);
    ctx.drawImage(picture, 0, bottom, picture.width, picture.height - bottom, 0, h - 2.1, w, 2.1);
  } else {
    ctx.drawImage(picture, 0, 0, w, h);
  }
  ctx.strokeStyle = '#9456248f';
  ctx.lineWidth = .018;
  ctx.strokeRect(.22, .22, w - .44, h - .44);
  ctx.strokeStyle = '#8243025e';
  ctx.lineWidth = .047;
  ctx.strokeRect(.135, .135, w - .27, h - .27);

  const title = portrait ? 5.1 : close ? 3.94 : 7.33;
  const left = portrait ? .47 : close ? .43 : 1.05;
  const y = portrait ? .49 : close ? .35 : .6;
  ctx.drawImage(art.title, left, y, title, title * art.title.height / art.title.width);
  if (!close) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#183f45';
    ctx.font = portrait ? '700 .295px "Stamp Slab", serif' : '700 .4px "Stamp Slab", serif';
    ctx.fillText('Four crossings. No stamp left.', left + title / 2, portrait ? 2.68 : 3.7);
  }
  if (!portrait && !close) {
    ctx.save();
    ctx.globalAlpha = .68;
    ctx.translate(9.67, 1.82);
    ctx.rotate(-.14);
    ctx.strokeStyle = '#255666';
    ctx.lineWidth = .04;
    for (let i = 0; i < 4; i++) {
      const sy = i * .15 - .03;
      ctx.beginPath();
      ctx.moveTo(.9, sy);
      ctx.bezierCurveTo(1.54, sy + .21, 1.63, sy - .38, 2.32, sy - .24);
      ctx.stroke();
    }
    postmark(ctx, [0, 0], '#255666', 'AIR MAIL', .84);
    ctx.restore();
  }
}

export function paintPaper(ctx, art, board, card, step) {
  const { gaps, islands, close, portrait } = board;
  postcard(ctx, art, board, card);
  for (const [i, g] of gaps.entries()) {
    if (close && i !== step) continue;
    trail(ctx, islands[i], g.start, i % 2 ? .41 : -.38);
    trail(ctx, g.end, islands[i + 1], i % 2 ? .45 : -.46);
    const w = g.w === 2 ? 3.48 : (g.h === 3 ? 2.28 : 1.93);
    const h = close ? 5.42 : g.h === 1 ? 5.13 : portrait ? 6.21 : 6.8;
    ctx.save();
    if (card.art !== 'harbor') ctx.filter = card.art === 'night' ?
      'hue-rotate(35deg) brightness(74%) saturate(135%)' : 'hue-rotate(-22deg) saturate(120%)';
    ctx.drawImage(art['pool-' + i], g.cx - w / 2, g.cy - h / 2, w, h);
    ctx.restore();
  }
  if (!close || step === 3) {
    postmark(ctx, islands[4], '#b22f20', 'FINISH', close ? 1.04 : portrait ? .95 : 1.16);
  } else {
    postmark(ctx, islands[step + 1], '#81532e', 'BANK ' + (step + 2), .78);
  }
  splashes(ctx, art, board);
}
