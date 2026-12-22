import { door, ladder } from './evacuation.js';

export function layout(w, h, game) {
  const tall = w / h < 1.17;
  const short = h <= 520;
  const base = h * (short ? .623 : tall ? .641 : .656);
  const balcony = (tall ? [.408, .367, .393] : [.331, .325, .38])[game.index] * base / .659;
  const lane = base + h * (short ? .069 : .077);
  const pitch = w * game.floor.pitch;
  const count = game.floor.signs.length;
  const wall = base - h * (tall ? .113 : .155);
  const plate = Math.min(w * (count === 3 ? .161 : .116), h * (count === 3 ? .16 : .15));
  const rail = Math.min(w * .087, h * .124);
  const rung = Math.min(rail * .42, (base - balcony) * .72 / count);
  const levels = Array.from({ length: count }, (_, i) =>
    base - rung * .4 - i * (base - balcony - rung) / (count - 1));
  const person = Math.min(.118 * w, .118 * h, pitch * 1.96);
  const hero = Math.min(h * .157, w * (tall ? .158 : .114));
  const exitWidth = Math.min(w * (tall ? .14 : .1), h * .152);
  return {
    w, h, tall, base, balcony, lane, pitch, wall, plate, rail, rung, levels, person,
    hero, exitWidth,
    shaft: w * ladder, exit: w * door,
    stop: ladder * w - (game.floor.width - .5) * pitch,
    exitY: base - Math.max(h * (tall ? .222 : .311), h * .028 + hero * 1.095 + exitWidth * .213 + 6),
  };
}

export function targetAt(game, view, x, y) {
  const { w, h, plate, wall, shaft, rail, lane, balcony, exitY, stop, base } = view;
  const atLadder = y >= balcony - .08 * h && y <= lane + .05 * h &&
    (Math.abs(x - shaft) < Math.max(27, rail) ||
     (y > base - .06 * h && x > stop && x < shaft + view.pitch * .5 && (game.canPush || game.held != null)));
  if (atLadder && game.held != null) return 'ladder';
  if (Math.abs(y - wall) <= Math.max(23, plate * .436)) {
    let closest = null;
    let distance = Math.max(21, plate * .6);
    for (const [i, s] of game.floor.signs.entries()) {
      const dx = Math.abs(s.x * w - x);
      if (game.available(i) && dx <= distance) {
        closest = i;
        distance = dx;
      }
    }
    if (closest !== null) return closest;
  }
  if (x > .816 * w && y > exitY - .07 * h && y < lane + .04 * h) return 'door';
  return atLadder ? 'ladder' : null;
}

export function glow(ctx, x, y, rx, ry, color, strength = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha *= strength;
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(.4, color + '82');
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function rect(ctx, x, y, w, h, radius, color, stroke = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (stroke) {
    ctx.lineWidth = stroke;
    ctx.strokeStyle = color;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function ramp(ctx, x, y, dx, dy, ...colors) {
  const gradient = ctx.createLinearGradient(x, y, x + dx, y + dy);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

export function arrow(ctx, x, y, width, height, color) {
  const bar = height * .17;
  const head = Math.min(Math.abs(width) / 2, height * .56);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.sign(width), 1);
  const half = Math.abs(width) / 2;
  ctx.beginPath();
  ctx.moveTo(-half, -bar);
  ctx.lineTo(half - head - bar * .33, -bar);
  ctx.lineTo(half - head, -height * .5);
  ctx.lineTo(half, 0);
  ctx.lineTo(half - head, height * .5);
  ctx.lineTo(half - head - bar * .33, bar);
  ctx.lineTo(-half, bar);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function sign(ctx, x, y, width, height, steps) {
  const edge = height * .07;
  glow(ctx, x, y, width * 1.23, height * 1.76, '#00ec85', .39);
  ctx.save();
  ctx.translate(x - width / 2, y - height / 2);
  const box = (inset, color, stroke) => rect(ctx, inset, inset, width - inset * 2,
    height - inset * 2, edge * .55, color, stroke);
  ctx.shadowColor = '#000a';
  ctx.shadowBlur = edge * 1.6;
  ctx.shadowOffsetY = edge * 1.5;
  box(-edge, ramp(ctx, 0, -edge, 0, height + edge, '#afcbbb', '#2a3936', '#0a1719', '#131c1d'));
  ctx.shadowColor = 'transparent';
  box(0, ramp(ctx, 0, 0, 0, height, '#008d56', '#06cf7e', '#00ad68', '#018956'));
  box(edge * .59, '#bbffdc', Math.max(1, edge * .35));
  ctx.shadowColor = '#7bffab';
  ctx.shadowBlur = height * .16;
  ctx.fillStyle = '#f3fff7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (steps === 'EXIT') {
    ctx.font = '900 ' + height * .8 + 'px Atrium, sans-serif';
    ctx.fillText(steps, width * .5, height * .535, width * .79);
  } else {
    arrow(ctx, width * (steps ? .366 : .5), height / 2, -width * (steps ? .515 : .65), height * .67, '#f5fffb');
    if (steps) {
      ctx.font = '830 ' + height * .74 + 'px Atrium, sans-serif';
      ctx.fillText(steps, width * .789, height * .53, width * .235);
    }
  }
  ctx.restore();
}

function wall(ctx, g, v) {
  const { w, h, exitWidth: size, exit, exitY, base, plate } = v;
  const number = Math.min(.09 * w, .095 * h);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.font = '820 ' + number + 'px Atrium, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#343d3d9c';
  ctx.fillText('0' + (g.index + 1), .795 * w, exitY + number * .36);
  ctx.restore();
  sign(ctx, exit, exitY, size, size * .426, 'EXIT');
  glow(ctx, exit, base, size, h * .096, '#00ff97', .27);
  for (const [id, { x, steps }] of g.floor.signs.entries()) {
    const u = x * w;
    const height = plate * .56;
    if (g.available(id)) {
      glow(ctx, u, base, plate, h * .173, '#00f99a', .12);
      glow(ctx, u, base + (base - v.wall), plate * .8, h * .15, '#00ffc1', .27);
      glow(ctx, u, base + (base - v.wall), plate * .4, h * .05, '#7bffd4', .18);
      sign(ctx, u, v.wall, plate, height, g.index ? steps : 0);
    } else {
      rect(ctx, u - plate / 2, v.wall - height / 2, plate, height, 2, '#04181742');
      for (const dx of [-.42, .42]) {
        for (const dy of [-.33, .33]) {
          const r = Math.max(1, height * .034);
          rect(ctx, u + dx * plate - r, v.wall + dy * height, 2 * r, 2 * r, r, '#102020ae');
        }
      }
    }
  }
}

function platform(ctx, v) {
  const { w, h, rail, shaft, rung, levels, base, balcony } = v;
  const side = Math.max(3, rail * .074);
  const metal = ramp(ctx, 0, balcony, 0, h * .022, '#fbce8c', '#68675a', '#232522', '#101818');
  rect(ctx, .26 * w, balcony, shaft - .26 * w + side, h * .022, 1, metal);
  for (const direction of [-1, 1]) {
    const x = shaft + direction * rail * .5 - side * .5;
    const y = balcony - side * 3;
    const frame = ramp(ctx, x, 0, side, 0, '#1e2a29', '#8aa399', '#414f49', '#25312e', '#0b1515');
    rect(ctx, x + side, y + side, side, base - y + side * 2, side * .4, '#02151041');
    rect(ctx, x, y, side, base - y + side * 2, side * .4, frame);
    rect(ctx, x + side * .25, y + side, side * .14, base - y, 0, '#a9ffdbb0');
    for (const step of [...levels, y + side, base + side * 1.25]) {
      rect(ctx, x - side * .35, step - side * .69, side * 1.7, side * 1.38, side * .22, '#0d1714');
      rect(ctx, x, step - side * .44, side, side * .88, side * .2, '#93c6ae');
    }
  }
  ctx.save();
  ctx.setLineDash([rail * .07, rail * .07]);
  for (const y of levels) {
    rect(ctx, shaft - rail * .46, y - rung * .39, rail * .92, rung * .78, 2, '#d1ffea69', Math.max(1, rail * .015));
  }
  ctx.restore();
}

function tiles(ctx, g, v) {
  const { w, h, lane, shaft, pitch, stop } = v;
  const depth = h * .046;
  const top = lane - depth * .49;
  const end = shaft + pitch * .5;
  const width = end - stop;
  const limit = g.floor.people.at(-1);
  glow(ctx, stop + width / 2, lane, width, depth * 2.2, '#00ec96', .26);
  rect(ctx, stop, top, width, depth, 1, ramp(ctx, 0, top, 0, depth, '#05885d75', '#06946451', '#27ffa777'));
  rect(ctx, stop, top, width, depth, 1, '#6dffbd', Math.max(1.25, depth * .035));
  for (let i = 1 - g.floor.width; i <= limit; i++) {
    const x = shaft + i * pitch;
    const color = i <= 0 ? '#9affcd' : '#a4b9ad9e';
    rect(ctx, x - pitch * .46, top + depth * 1.09, pitch * .92, depth * .057, .5, color);
    rect(ctx, x + pitch * .49, top + depth * .7, Math.max(1, w * .001), depth * .46, 0, color);
    if (i > 0) {
      rect(ctx, x - pitch * .4, top, pitch * .8, depth * .02, 0, '#d7f8f378');
    }
  }
  const hazard = Math.min(pitch * .94, w * .113);
  const offset = stop - hazard - w * .012;
  glow(ctx, offset + hazard * .5, lane, hazard * .97, depth * 1.65, '#ff5a1e', .32);
  ctx.save();
  ctx.beginPath();
  ctx.rect(offset, top, hazard, depth);
  ctx.clip();
  ctx.fillStyle = '#161b1b99';
  ctx.fill();
  ctx.strokeStyle = '#ffad57c7';
  ctx.lineWidth = hazard * .077;
  for (let i = -2; i <= 6; i++) {
    const x = offset + i * hazard / 5;
    ctx.beginPath();
    ctx.moveTo(x, top + depth);
    ctx.lineTo(x + hazard * .24, top);
    ctx.stroke();
  }
  ctx.restore();
  rect(ctx, offset + hazard, top, Math.max(1.5, w * .0018), depth, 0, '#ffb151');
}

// The architecture, cast light and empty sockets stay in a separate layer.
// Only resize, a new location or peeling a sign invalidates this pass.
export function paintPlate(ctx, image, game, view) {
  const { w, h, base } = view;
  const horizon = Math.round(image.height * .659);
  ctx.drawImage(image, 0, 0, image.width, horizon, 0, 0, w, Math.ceil(base));
  ctx.drawImage(image, 0, horizon, image.width, image.height - horizon, 0, Math.floor(base), w, h - Math.floor(base));
  ctx.fillStyle = ramp(ctx, 0, 0, 0, h, '#0418162b', '#0717150a', '#091c1721', '#0215126f');
  ctx.fillRect(0, 0, w, h);
  wall(ctx, game, view);
  platform(ctx, view);
  tiles(ctx, game, view);
}
