const tau = Math.PI * 2;
const gold = '#ffcc38';
const green = '#075143';
const cream = '#fff8d0';

export function pill(ctx, x, y, w, h, radius, color) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

export function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

export function stamp(ctx, text, x, y, size, color, font = '700 @px WcLabel, sans-serif') {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font.replace('@', size);
  ctx.fillText(text, x, y);
}

export function shadow(ctx, x, y, rx, ry, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const gradient = ctx.createRadialGradient(0, 0, .15, 0, 0, 1);
  gradient.addColorStop(0, 'rgba(58, 26, 14, ' + opacity + ')');
  gradient.addColorStop(1, 'rgba(58, 26, 14, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function gleam(ctx, x, y, r, color = cream) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r * .8, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r * .8, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}

function linoleum(ctx, art, { width, height, top }) {
  const block = 416;
  for (let y = top - 33; y < height; y += block) {
    for (let x = width / 2 - 2 * block; x < width; x += block) {
      ctx.drawImage(art.tile, x, y, block + .5, block + .5);
    }
  }
  // Bands of fluorescent light reflected on the waxed tile.
  for (const x of [width * .19, width * .51, width * .83]) {
    const light = ctx.createLinearGradient(x - 120, 0, x + 120, 40);
    light.addColorStop(0, '#fffdea00');
    light.addColorStop(.46, '#fffff26b');
    light.addColorStop(.54, '#fffff28a');
    light.addColorStop(1, '#fffdea00');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
  }
  const depth = ctx.createLinearGradient(0, top, 0, height);
  depth.addColorStop(0, '#6038135c');
  depth.addColorStop(.1, '#e8882300');
  depth.addColorStop(.91, '#e8882300');
  depth.addColorStop(1, '#773c1870');
  ctx.fillStyle = depth;
  ctx.fillRect(0, top, width, height - top);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#1e796b';
  ctx.strokeRect(8, 5, width - 16, height - 13);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ad5136';
  ctx.strokeRect(21, 0, width - 42, height - 21);
  for (const x of [2, width - 14]) {
    for (let y = 0; y < height - 24; y += 24) {
      ctx.fillStyle = '#fff6ce';
      ctx.fillRect(x, y, 12, 12);
    }
  }
  for (let x = 14; x < width - 25; x += 24) {
    ctx.fillRect(x, height - 14, 12, 12);
  }
}

function counter(ctx, art, { width, top, exit, narrow }) {
  const x = exit.x;
  const wall = ctx.createLinearGradient(0, 0, 0, top);
  wall.addColorStop(0, '#25705b');
  wall.addColorStop(1, '#103c37');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, width, top);
  for (let i = 0; i < width; i += 19) {
    ctx.fillStyle = '#00251d47';
    ctx.fillRect(i, 0, 2, top);
    ctx.fillStyle = '#ffe9af29';
    ctx.fillRect(i + 2, 0, 1, top);
  }
  ctx.fillStyle = '#e6b371';
  ctx.fillRect(0, 18, width, 3);
  ctx.fillRect(0, 25, width, 2);
  ctx.fillRect(0, top - 8, width, 5);
  const shelfWidth = x - (narrow ? 120 : 140);
  const shelfHeight = narrow ? 94 : 118;
  ctx.save();
  ctx.shadowColor = '#43200794';
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 10;
  for (const [image, left] of [[art.produce, -4], [art.dairy, width - shelfWidth + 4]]) {
    ctx.drawImage(image, left, top - shelfHeight + 6, shelfWidth, shelfHeight);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x, top);
  const beam = ctx.createLinearGradient(0, -40, 0, 101);
  beam.addColorStop(0, '#08755e');
  beam.addColorStop(.68, '#42b77d94');
  beam.addColorStop(1, '#60d87700');
  ctx.fillStyle = beam;
  ctx.fillRect(-86, -45, 172, 143);
  ctx.fillStyle = '#ffdf72';
  for (const side of [-1, 1]) {
    ctx.fillRect(84 * side - 3, -19, 6, 101);
    ctx.fillRect(75 * side - 1, -19, 2, 101);
  }
  ctx.shadowColor = '#ffe89f';
  ctx.shadowBlur = 15;
  ctx.drawImage(art.checkout, -128, 6 - top, 256, 80);
  ctx.restore();
  shadow(ctx, x - 106, top + 19, 58, 21, .6);
  shadow(ctx, x + 105, top + 18, 43, 22, .6);
  ctx.drawImage(art.till, x - 154, top - 44, 83, 74);
  ctx.drawImage(art.belt, x + 72, top - 49, 75, 78);
}

export function drawFloor(ctx, art, floor) {
  linoleum(ctx, art, floor);
  counter(ctx, art, floor);
  for (const { x, y, half, art: id } of floor.racks) {
    const w = half * 2 + 26;
    shadow(ctx, x - 8, y + 38, half + 97, 38, .44);
    ctx.save();
    ctx.shadowColor = '#643111a3';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 9;
    ctx.shadowOffsetX = -4;
    ctx.drawImage(art[id], x - w / 2, y - 65, w, 107);
    ctx.restore();
  }
  for (const { x, y } of floor.displays) {
    shadow(ctx, x - 6, y + 38, 67, 21, .51);
    pill(ctx, x - 43, y + 8, 86, 33, 8, '#672713');
    pill(ctx, x - 43, y - 17, 86, 52, 9, '#ae2f19');
    pill(ctx, x - 41, y - 14, 82, 42, 6, '#f6af55');
    ctx.fillStyle = '#fae5a1';
    ctx.fillRect(x - 42, y + 28, 84, 3);
  }
  const shade = ctx.createRadialGradient(floor.width / 2, floor.height / 2, floor.height * .34,
    floor.width / 2, floor.height / 2, Math.hypot(floor.width, floor.height) / 2);
  shade.addColorStop(0, '#52230400');
  shade.addColorStop(1, '#52230426');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, floor.width, floor.height);
}

export function drawLane(ctx, run, t) {
  const { x, y } = run.floor.exit;
  ctx.save();
  ctx.translate(x, y);
  if (run.full) {
    ctx.shadowColor = '#68ff99';
    ctx.shadowBlur = 17;
    pill(ctx, -75, -55, 150, 39, 8, '#016446');
    stamp(ctx, 'OPEN', 0, -35, 30, '#fcffcd');
    ctx.strokeStyle = '#0a6947';
  } else {
    pill(ctx, -69, -55, 138, 36, 8, '#164c42');
    stamp(ctx, run.load.length + ' / 5', 0, -36, 25, '#fff2bb');
    ctx.strokeStyle = '#1664489e';
  }
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const dy = 1 + i * 22 + (run.full ? 6 * Math.sin(t * 6) : 0);
    ctx.beginPath();
    ctx.moveTo(-24, dy + 13);
    ctx.lineTo(0, dy);
    ctx.lineTo(24, dy + 13);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStack(ctx, art, { x, y, broken }, width, height) {
  if (broken) {
    ctx.save();
    ctx.translate(x, y + 7);
    ctx.rotate(-.11);
    pill(ctx, -36, -13, 72, 26, 4, '#ffefbb');
    stamp(ctx, 'SOLD OUT', 0, 1, 14, '#b62b16');
    ctx.restore();
    return;
  }
  ctx.drawImage(art.stack, x - width / 2, y + 33 - height, width, height);
  ctx.save();
  ctx.translate(x + 27, y + 16);
  ctx.rotate(.12);
  pill(ctx, -22, -10, 44, 27, 4, '#8f2714');
  pill(ctx, -22, -13, 44, 26, 4, gold);
  stamp(ctx, '49¢', 0, 1, 20, '#8b2113');
  ctx.restore();
}

const groceryY = item => item.y < 240 ? item.y - 16 : item.y;

function labelBounds(ctx, item, size) {
  ctx.font = '700 ' + size + 'px WcLabel, sans-serif';
  const width = Math.ceil(ctx.measureText(item.name).width) + 26;
  const height = size + 9;
  return { left: item.x - width / 2, top: groceryY(item) + 45 - height, width, height };
}

export function groceryTarget(ctx, items, labelSize, point) {
  for (const item of items) {
    if (item.collected || Math.abs(point.y - item.y) > 60) continue;
    const { left, top, width, height } = labelBounds(ctx, item, labelSize);
    if (point.x >= left && point.x <= left + width && point.y >= top && point.y <= top + height) {
      return item;
    }
  }
  return point;
}

export function drawGrocery(ctx, art, item, t, labelSize) {
  const { x, id, name } = item;
  if (item.collected) return;
  const phase = t * 3 + x;
  const bounce = 4 * Math.sin(phase);
  const icon = art[id];
  const w = 75 * Math.min(1.14, icon.width / icon.height);
  const h = w * icon.height / icon.width;
  ctx.save();
  ctx.translate(x, groceryY(item));
  ctx.shadowColor = gold;
  ctx.shadowBlur = 19;
  oval(ctx, 0, 1, 55 + bounce / 2, 32, '#ffd64cac');
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#f5a10b';
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fffbd5';
  ctx.lineWidth = 3.6;
  oval(ctx, 0, -2, 52 + bounce / 2, 29, '#fff6c166');
  ctx.stroke();
  shadow(ctx, -2, 9, w * .8, 14, .45);
  ctx.shadowBlur = 3;
  ctx.shadowColor = '#5f301976';
  ctx.shadowOffsetY = 4;
  ctx.drawImage(icon, -w / 2, 12 - h + bounce - (labelSize - 22) * .72, w, h);
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  gleam(ctx, -w / 2 - 6, -31, 10 + bounce, '#fff');
  gleam(ctx, w / 2 + 7, -45, 10 - bounce, '#ffb411');
  ctx.restore();
  ctx.save();
  const { left, top, width, height } = labelBounds(ctx, item, labelSize);
  pill(ctx, left, top + 3, width, height, 12, '#61371c8c');
  pill(ctx, left, top, width, height, 12, green);
  ctx.lineWidth = 2;
  ctx.strokeStyle = cream;
  ctx.stroke();
  stamp(ctx, name, x, top + height / 2 + 1, labelSize, '#fffde1');
  ctx.restore();
}
