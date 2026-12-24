import { WIDTH, HEIGHT, BOX, CLIP, BLEED_PAD, FLIP_TIME, mirror, distance } from './leaf.js';

const pine = '#244a2b', brown = '#715129', rose = '#b41048';
const tau = Math.PI * 2;
const artwork = ['worm', 'cheer', 'soft', 'bright', 'clip', 'botany', 'ocean', 'cosmos'];

export async function loadArt() {
  const images = {};
  await Promise.all(artwork.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    images[name] = img;
  }));
  await Promise.all(['500 18px Folio', '700 27px Folio', 'italic 600 18px Folio',
    '700 30px Fieldnote', '800 18px IndexTab'].map(font => document.fonts.load(font)));
  return images;
}

function line(ctx, x, y, x2, y2, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function label(ctx, text, x, y, font, color, maxWidth = WIDTH) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
}

// Engravings are set by hand in the gaps between type, facts and brass clips.
const plates = [
  [[148, 330, 198], [428, 109, 130], [700, 342, 173],
    [152, 134, 174], [417, 355, 176], [688, 365, 192]],
  [[150, 343, 189], [707, 384, 150], [446, 327, 175],
    [147, 341, 167], [409, 220, 190], [698, 375, 197]],
  [[677, 94, 104], [148, 211, 143], [436, 322, 184],
    [143, 340, 173], [424, 341, 184], [692, 201, 166]],
];
const callouts = [
  [['wing', 524, 124, 477, 94], ['gills', 771, 431, 723, 360]],
  [['arm', 237, 406, 196, 382], ['flukes', 340, 154, 468, 169]],
  [['rings', 61, 186, 101, 230], ['tail', 337, 298, 461, 313]],
];
const captions = [
  ['Fern frond', 'Honeybee', 'Oak fruit', 'Sunflower', 'Dandelion', 'Fly agaric'],
  ['Octopus', 'Jellyfish', 'Nautilus', 'Sea star', 'Humpback', 'Seahorse'],
  ['Lunar disk', 'Saturn', 'Solar disk', 'Mars', 'Comet', 'Earth'],
];

function specimen(ctx, art, game, fact, x, y, size) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(art[game.chapter.plate], (fact.id - 1) % 3 * 360, fact.side * 360,
    360, 360, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

function paragraph(ctx, text, x, rows) {
  ctx.font = '500 20px Folio';
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = (lines.at(-1) + ' ' + word).trim();
    if (ctx.measureText(next).width > 246) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  if (lines.length > rows.length) {
    const excerpt = lines.slice(0, rows.length).join(' ');
    const end = excerpt.lastIndexOf('.');
    if (end >= 0) return paragraph(ctx, excerpt.slice(0, end + 1), x, rows);
  }
  ctx.fillStyle = '#574526ac';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.slice(0, rows.length).forEach((text, i) => ctx.fillText(text, x, rows[i]));
}

function typeset(ctx, art, game, side) {
  const { chapter, index } = game;
  const page = chapter.pages[side];
  const facts = game.facts.filter(f => f.side === side);
  // Sort the plates into reading order, independent of their pickup numbers.
  facts.sort((a, b) => a.x - b.x).forEach((fact, column) => {
    const i = (fact.id - 1) % 3;
    const [x, y, size] = plates[index][fact.id - 1];
    const center = 140 + column * 280;
    if (column) line(ctx, center - 140, 15, center - 140, HEIGHT - 15, '#71512952', 1.3);
    label(ctx, page[i], center, 24, 'italic 600 25px Folio', '#664222');
    line(ctx, center - 55, 42, center + 55, 42, '#8b6a42a1', 1.3);
    specimen(ctx, art, game, fact, x, y, size);
    const rows = [];
    for (let row = 63; row < 594; row += 23) {
      if (Math.abs(row - y) < size / 2 + 6 || Math.abs(row - fact.y) < 66) continue;
      if (!side && !column && row < 167) continue;
      if (facts.some(other => Math.abs(center - other.x) < 228 && Math.abs(row - other.y) < 66)) continue;
      rows.push(row);
    }
    paragraph(ctx, page[3 + i], center - 123, rows);
    const caption = 'Fig. ' + fact.id + '  ·  ' + captions[index][fact.id - 1];
    label(ctx, caption, center, 615, 'italic 600 20px Folio', brown, 170);
    for (const sign of [-1, 1]) line(ctx, center + sign * 91, 615, center + sign * 119, 615, '#926d3c99');
  });
  const [part, x, y, targetX, targetY] = callouts[index][side];
  const start = x + Math.sign(targetX - x) * 21;
  line(ctx, start, y, targetX, targetY, brown, 1.2);
  ctx.fillStyle = brown;
  ctx.beginPath();
  ctx.arc(targetX, targetY, 2.6, 0, tau);
  ctx.fill();
  label(ctx, part, x, y, 'italic 600 19px Folio', brown);
  if (!side && game.phase === 'ready') {
    label(ctx, 'Pip', 206, 78, '700 37px Fieldnote', pine);
    ctx.beginPath();
    ctx.moveTo(213, 100);
    ctx.quadraticCurveTo(196, 131, 151, 116);
    ctx.lineTo(165, 109);
    ctx.moveTo(151, 116);
    ctx.lineTo(160, 131);
    ctx.lineWidth = 3;
    ctx.strokeStyle = pine;
    ctx.stroke();
  }
}

function factBox(ctx, f) {
  const { x, y, collected, soaked } = f;
  const color = soaked ? rose : collected ? '#357238' : pine;
  const left = x - BOX.w / 2, top = y - BOX.h / 2;
  ctx.fillStyle = collected ? '#e4efb9' : '#fff6d9';
  ctx.fillRect(left, top, BOX.w, BOX.h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(left, top, BOX.w, BOX.h);
  ctx.lineWidth = 1;
  ctx.strokeRect(left + 5, top + 5, BOX.w - 10, BOX.h - 10);
  if (!soaked) {
    f.lines.forEach((text, i) => label(ctx, text, x + 3, y - 13 + i * 29,
      '750 29px Folio', color, BOX.w - 23));
  } else {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.052);
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      line(ctx, -107 + Math.sin(i * 5) * 9, i * 14, 101 + Math.cos(i) * 14,
        i * 14 - 3, i % 2 ? '#ff2378d4' : '#ff5396e8', 25);
    }
    for (let i = 1; i <= 12; i++) {
      ctx.fillStyle = '#f3196caa';
      ctx.beginPath();
      ctx.arc(Math.cos(i * 2.3) * 125, Math.sin(i * 2.3) * 67, 2 + i % 5, 0, tau);
      ctx.fill();
    }
    label(ctx, 'Soaked!', 0, -11, '700 36px Folio', '#520528');
    label(ctx, 'BLOT  −5s', 0, 21, '800 21px IndexTab', '#520528');
    ctx.restore();
  }
  ctx.save();
  ctx.translate(left + 7, top + 6);
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#fff8db';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (collected) {
    line(ctx, -10, 0, -3, 8, '#fffbd6', 5);
    line(ctx, -4, 8, 12, -10, '#fffbd6', 5);
  } else label(ctx, f.id, 0, 1, '800 30px IndexTab', '#fff9d9');
  ctx.restore();
}

function ghost(ctx, f, danger, peek) {
  const { x, y } = mirror(f);
  const w = BOX.w + 2 * BLEED_PAD, h = BOX.h + 2 * BLEED_PAD;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = danger ? '#be093c' : '#cd235b';
  ctx.lineWidth = danger ? 5 : 3;
  ctx.setLineDash([10, 7]);
  ctx.fillStyle = danger ? '#ff138335' : '#f7197312';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#a81346';
  ctx.fillRect(-41, -h / 2 - 13, 82, 27);
  label(ctx, (f.side ? 'B' : 'A') + ' · ' + f.id, 0, -h / 2 + 1, '800 21px IndexTab', '#fff8cf');
  if (peek) {
    ctx.fillStyle = '#fff6cec9';
    ctx.fillRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h);
    const lines = f.soaked ? ['Soaked!', 'Blot −5s'] : f.lines;
    lines.forEach((text, i) => label(ctx, text, 0, i * 28 - 12, '750 28px Folio', '#86173b', BOX.w));
  }
  ctx.restore();
}

function highlight(ctx, stroke, reverse) {
  const { from, to, bright } = stroke;
  if (reverse && !bright) return;
  const a = reverse ? mirror(from) : from, b = reverse ? mirror(to) : to;
  // Opaque strokes on a separate plate keep dense pointer samples from darkening the joins.
  const width = reverse ? 52 : bright ? 44 : 34;
  const color = reverse ? '#ff4790' : bright ? '#ff2787' : '#f5ff20';
  line(ctx, a.x, a.y, b.x, b.y, color, width);
  if (reverse) return;
  for (const offset of [-11, -8, 5, 11]) {
    line(ctx, a.x + offset / 2, a.y + offset, b.x + offset / 2, b.y + offset,
      bright ? '#ff55a1' : '#faff5a', offset === -8 ? 3 : 1.5);
  }
}

function drawWorm(ctx, game, art, time, reduce) {
  const moving = game.route.length > 0;
  const wave = reduce ? 0 : Math.sin(time * (moving ? 17 : 3.6));
  const won = game.phase === 'won';
  let { x, y } = game.worm, facing = game.facing;
  let scale = 1;
  if (game.turn) {
    const progress = game.turn.elapsed / FLIP_TIME;
    const t = 1 - Math.abs(2 * progress - 1);
    const edge = game.side ? 0 : WIDTH;
    x += (edge - x) * Math.min(1, t * 1.45) ** 2;
    facing = game.turn.from ? -1 : 1;
    scale = Math.min(1, (1 - t) * 2.4);
    ctx.save();
    ctx.translate(edge, y);
    ctx.fillStyle = '#493019';
    ctx.shadowColor = '#94754e';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 43, 0, 0, tau);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#dec294';
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y + wave * (moving ? 5 : 2));
  ctx.scale(facing * scale * (1 + wave * (moving ? .12 : .01)), scale * (1 - wave * .035));
  ctx.rotate(wave * (moving ? .09 : .025));
  ctx.fillStyle = '#562b082b';
  ctx.beginPath();
  ctx.ellipse(-33, 42, 60, 7, 0, 0, tau);
  ctx.fill();
  ctx.drawImage(won ? art.cheer : art.worm, -101, -41, 131, 93);
  ctx.restore();
}

function drawPen(ctx, game, art, point, drawing, risk) {
  const { x, y } = point, color = game.bright ? rose : pine;
  const { from, to, block } = game.preview(point);
  if (!drawing && distance(from, point) > 14) {
    ctx.setLineDash([5, 10]);
    line(ctx, from.x, from.y, to.x, to.y, risk || block ? rose : '#336033c9', 3);
    ctx.setLineDash([]);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, tau);
  ctx.fillStyle = game.bright ? '#ff379295' : '#f5ff40c9';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.scale(x > WIDTH * .74 ? -1 : 1, y < 135 ? -1 : 1);
  ctx.rotate(-.83);
  ctx.shadowColor = '#41250961';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 6;
  const width = drawing ? 242 : 170;
  ctx.drawImage(game.bright ? art.bright : art.soft, 2, -width * .086, width, width * .172);
  ctx.restore();
}

// Cache typesetting and the wet film separately. A long drag only rasterizes
// its new segments, never the entire stroke history at animation frequency.
export function makeIllustrator(canvas, art) {
  const ctx = canvas.getContext('2d');
  const page = document.createElement('canvas').getContext('2d');
  const marks = document.createElement('canvas').getContext('2d');
  let lastPage, lastStrokes, lastCount, stamp;

  function resize() {
    const scale = Math.min(2, Math.max(1, canvas.clientWidth * devicePixelRatio / WIDTH));
    for (const layer of [ctx, page, marks]) {
      layer.canvas.width = Math.round(WIDTH * scale);
      layer.canvas.height = Math.round(HEIGHT * scale);
      layer.scale(layer.canvas.width / WIDTH, layer.canvas.height / HEIGHT);
      layer.lineCap = 'round';
    }
    lastPage = lastStrokes = null;
  }
  resize();

  function paint(game, { point, drawing, peek, time, reduce }) {
    const strokes = game.ink[game.side];
    const key = [game.index, game.side, game.phase, peek,
      ...game.facts.map(f => f.collected ? 1 : f.soaked ? 2 : 0)].join(':');
    if (key !== lastPage) {
      page.clearRect(0, 0, WIDTH, HEIGHT);
      if (peek) {
        page.save();
        page.translate(WIDTH, 0);
        page.scale(-1, 1);
        typeset(page, art, game, 1 - game.side);
        page.restore();
      } else typeset(page, art, game, game.side);
      for (const fact of game.facts) if (fact.side === game.side) factBox(page, fact);
      for (const { x, y, angle } of game.clips[game.side]) {
        page.save();
        page.translate(x, y);
        page.rotate(angle);
        page.shadowColor = '#47240abb';
        page.shadowOffsetY = 4;
        page.shadowBlur = 4;
        page.drawImage(art.clip, -CLIP.w / 2, -CLIP.h / 2, CLIP.w, CLIP.h);
        page.restore();
      }
      lastPage = key;
    }
    if (lastStrokes !== strokes) {
      marks.clearRect(0, 0, WIDTH, HEIGHT);
      for (const s of game.ink[1 - game.side]) highlight(marks, s, true);
      lastStrokes = strokes;
      lastCount = 0;
    }
    while (lastCount < strokes.length) highlight(marks, strokes[lastCount++], false);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = peek ? .35 : 1;
    ctx.drawImage(page.canvas, 0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = peek ? .3 : .66;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(marks.canvas, 0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const risk = point && game.available && game.preview(point).risk;
    if ((game.bright || peek) && game.available) {
      for (const fact of game.facts) {
        if (fact.side !== game.side && !fact.collected && (!fact.soaked || peek)) {
          ghost(ctx, fact, risk === fact, peek);
        }
      }
    }
    if (game.route.length) {
      const { x, y } = game.tip;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, tau);
      ctx.fillStyle = game.route.at(-1).bright ? rose : pine;
      ctx.fill();
      ctx.strokeStyle = '#fffadc';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawWorm(ctx, game, art, time, reduce);
    if (stamp && stamp.side === game.side && !reduce) {
      const t = (time - stamp.time) / .8;
      if (t < 1) {
        ctx.globalAlpha = 1 - t;
        for (let i = 0; i < 14; i++) {
          const angle = i * tau / 14;
          const x = stamp.x + Math.cos(angle) * (66 + t * 92);
          const y = stamp.y + Math.sin(angle) * (48 + t * 72);
          line(ctx, x, y, x + Math.cos(angle) * 10, y + Math.sin(angle) * 10, i % 2 ? '#b57109' : pine, 5);
        }
        ctx.globalAlpha = 1;
      } else stamp = null;
    }
    if (point && game.available) drawPen(ctx, game, art, point, drawing, risk);
  }
  return {
    paint, resize,
    blot() { lastStrokes = null; },
    stamp(fact, time) { stamp = fact && { ...fact, time }; },
  };
}
