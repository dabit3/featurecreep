import { hasPlate, hopTime, key, shifts, span } from './service.js';
import { clamp, ease, furnish, glow, mix, patrol } from './room.js';

const glazes = ['cobalt', 'vermilion', 'celadon', 'ochre', 'stoneware', 'speckle'];
const names = [...glazes, 'booths', 'exit', 'outside', 'freedom', 'slate', 'rail', 'slats', 'nigiri',
  'waiter', 'leg', 'oxford', 'hand', 'salmon'];

export async function loadArt() {
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

const mod = (n, size) => (n % size + size) % size;
const glaze = (column, lane) => glazes[mod(column + (lane ? 0 : 3), 6)];

function track(ctx, art, room, offset) {
  const { width, height, rail, lip, pitch, laneHeight } = room;
  const tile = Math.ceil(pitch * .38);
  const y = rail + lip;
  const h = laneHeight * 2;
  const start = mod(offset * pitch, tile) - tile;
  for (let x = start; x < width; x += tile) {
    ctx.drawImage(art.slats, Math.round(x), y, tile, h + 1);
  }
  const reflection = ctx.createLinearGradient(0, y, 0, height);
  reflection.addColorStop(0, '#0d0104c9');
  reflection.addColorStop(.16, '#91715533');
  reflection.addColorStop(.48, '#16050056');
  reflection.addColorStop(.62, '#ffd6b12b');
  reflection.addColorStop(1, '#0a0411c4');
  ctx.fillStyle = reflection;
  ctx.fillRect(0, y, width, h);
  ctx.fillStyle = '#1a0c10cc';
  ctx.fillRect(0, y + laneHeight, width, 2);
  ctx.fillStyle = '#fcd39c88';
  ctx.fillRect(0, y + laneHeight + 2, width, 1);
  for (const pos of [.13, .52, .88]) {
    glow(ctx, pos * width, y + laneHeight, width * .15, h, '#ffac594f');
  }
  for (const top of [rail, height - lip]) {
    ctx.drawImage(art.rail, 0, top, width, lip + 1);
    ctx.fillStyle = '#ae180c8f';
    ctx.fillRect(0, top + .2 * lip, width, .57 * lip);
    ctx.fillStyle = '#ffd799b8';
    for (let x = start; x < width; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, top + .49 * lip);
      ctx.lineTo(x + lip * .66, top + .25 * lip);
      ctx.lineTo(x + lip * .48, top + .49 * lip);
      ctx.lineTo(x + lip * .66, top + .73 * lip);
      ctx.fill();
    }
  }
}

function water(ctx, x, y, w, h, clock, ready) {
  ctx.save();
  ctx.translate(x, y - h * .04);
  ctx.beginPath();
  ctx.ellipse(0, 0, w * .492, h * .447, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#00aeeb5c';
  ctx.fill();
  ctx.shadowBlur = ready ? 17 : 9;
  ctx.shadowColor = '#13e6ff';
  ctx.lineWidth = Math.max(4, w * .037);
  ctx.strokeStyle = '#049fdf';
  ctx.stroke();
  ctx.lineWidth *= .46;
  ctx.strokeStyle = '#c7ffff';
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, w * .008);
  ctx.strokeStyle = '#ffffffdd';
  for (let i = 0; i < 3; i++) {
    const angle = clock * 1.6 + i * 2.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * .425, h * .372, 0, angle, angle + .8);
    ctx.stroke();
  }
  const size = Math.max(12, h * .4);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -.57);
  ctx.bezierCurveTo(.13, -.25, .39, -.14, .39, .11);
  ctx.arc(0, .11, .39, 0, Math.PI);
  ctx.bezierCurveTo(-.39, -.14, -.13, -.25, 0, -.57);
  ctx.fillStyle = '#008dc3';
  ctx.fill();
  ctx.lineWidth = .055;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, .11, .23, 1.8, 3.2);
  ctx.stroke();
  ctx.restore();
}

function ceramic(ctx, art, game, column, lane, x, y, w, h, clock) {
  const id = key(column, lane);
  const touched = game.wet.has(id);
  glow(ctx, x, y + h * .28, w * .64, h * .42, '#050004');
  glow(ctx, x, y + h * .25, w * .48, h * .39, '#090309eb');
  ctx.drawImage(art[glaze(column, lane)], x - w * .5, y - h * .5, w, h);
  if (touched) {
    water(ctx, x, y, w, h, clock, game.shoes.table === 7);
  } else if (mod(id, 4) !== 0) {
    const sushi = mod(column + lane * 2, 6);
    const size = w * .65;
    glow(ctx, x, y + h * .06, w * .38, h * .29, '#431303d4');
    ctx.drawImage(art.nigiri, sushi % 3 * 240, Math.floor(sushi / 3) * 188, 240, 188,
      x - size * .5, y + h * .18 - size * .77, size, size * .77);
  }
}

function splash(ctx, x, y, width, age) {
  if (age < 0 || age > 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - age ** 2;
  for (let i = 0; i < 19; i++) {
    const dx = Math.sin(i * 22.4) * (.18 + age * .56);
    const dy = age * (age - 1.12) * (.66 + i % 7 * .23);
    const r = Math.max(1.3, width * (.005 + i % 4 * .003));
    ctx.beginPath();
    ctx.ellipse(x + width * dx, y + width * dy, r, 1.47 * r, dx, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 ? '#fff' : '#5ce3ff';
    ctx.fill();
  }
  ctx.restore();
}

function salmon(ctx, image, x, y, width, angle, clock) {
  const h = width * image.height / image.width;
  const flick = Math.sin(clock * 12);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + flick * .036);
  ctx.scale(width / image.width, h / image.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(-400, -134);
  ctx.drawImage(image, 160, 0, 640, 268, 160, 0, 640, 268);
  ctx.transform(1, flick * .19, 0, 1, 0, -160 * flick * .19);
  ctx.drawImage(image, 0, 0, 161, 268, 0, 0, 161, 268);
  ctx.restore();
}

function ride(ctx, art, game, room, tray, clock, reduced) {
  const { diameter, laneY, width, wall, pitch, booth } = room;
  const t = game.order.elapsed;
  const exit = game.shoes.table === 7;
  const lift = ease(t / .3);
  const pickup = ease((t - .24) / .53);
  const serve = exit ? 0 : ease((t - .84) / .41);
  const size = mix(diameter, tray.width, pickup);
  const x = mix(game.x * pitch, tray.x, pickup);
  const from = laneY[game.lane] - lift * diameter * .15;
  const y = mix(mix(from, tray.y, pickup), wall * .69, serve) - size * .2 * pickup;
  const leap = exit ? clamp((t - 1.64) / .77) : 0;
  if (t < .53) {
    ctx.save();
    const retreat = ease((t - .32) / .21);
    const reach = Math.max(size, (room.height - from) * .83);
    ctx.translate(x, mix(from + size * .14, room.height + reach * .5, Math.max(1 - lift, retreat)));
    ctx.rotate(-.94);
    ctx.drawImage(art.hand, -reach * 1.43, -reach * .28, reach * 1.92, reach * 1.1);
    ctx.restore();
  }
  ctx.drawImage(art[glaze(game.column, game.lane)], x - size / 2, y - size * .27, size, size * .54);
  water(ctx, x, y, size, size * .54, clock, exit);
  const river = (width + 7 * booth) / 2;
  const arc = Math.sin(leap * Math.PI);
  if (leap < 1) {
    const fish = mix(size * 1.06, booth * .09, leap ** 4) + arc * booth * .35;
    const rise = Math.min(wall * .34, y * .32);
    salmon(ctx, art.salmon, mix(x, river, leap), mix(y - size * .12, wall * .69, leap) -
      (reduced ? 0 : rise * arc), fish, reduced ? 0 : -.55 * Math.sin(leap * Math.PI * 2), clock);
  }
  if (!reduced && exit) splash(ctx, river, wall * .7, booth, (t - 2.37) * 1.7);
  if (exit && game.shift === shifts.length - 1 && t > 2.44) {
    const h = room.height;
    const w = Math.max(width, h * art.freedom.width / art.freedom.height);
    ctx.save();
    if (!reduced) {
      ctx.beginPath();
      ctx.arc(river, wall * .7, Math.hypot(width, h) * ease((t - 2.44) / .56), 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.drawImage(art.freedom, (width - w) / 2, 0, w, h);
    ctx.restore();
  }
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.backdrop = document.createElement('canvas');
  }

  resize(game) {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(2, devicePixelRatio);
    const pitch = width / span;
    const portrait = width < height * 1.55;
    const rail = Math.round(height * (portrait ? .53 : .49));
    const wall = Math.round(Math.min(width * .216, height * .31));
    const lip = Math.max(8, Math.round(height * .038));
    const laneHeight = (height - rail - 2 * lip) / 2;
    const booth = (width - Math.max(width * .085, Math.min(width * .158, wall * .59))) / 7;
    const brass = Math.max(18, Math.min(wall * .245, booth * .41));
    this.room = {
      width, height, pitch, rail, lip, booth, brass, wall, laneHeight,
      diameter: Math.min(pitch * (portrait ? .93 : .83), laneHeight * 1.97),
      laneY: [.55, 1.55].map(i => rail + lip + laneHeight * i),
    };
    for (const surface of [this.canvas, this.backdrop]) {
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      const ctx = surface.getContext('2d');
      ctx.setTransform(surface.width / width, 0, 0, surface.height / height, 0, 0);
      ctx.imageSmoothingQuality = 'high';
    }
    furnish(this.backdrop.getContext('2d'), this.art, this.room, game.course.tables);
    this.ctx.imageSmoothingQuality = 'medium';
  }

  pick(game, x, y) {
    const { laneY, laneHeight, pitch } = this.room;
    if (y < laneY[0] - laneHeight * .67) return null;
    const lane = y < laneY[0] + laneHeight * .45 ? 0 : 1;
    const column = Math.round(x / pitch - game.offset);
    return { column, lane };
  }

  draw(game, clock, reduced) {
    const { ctx, room, art } = this;
    const { width, height, diameter, pitch, laneHeight, laneY } = room;
    const tick = reduced ? 0 : clock;
    ctx.drawImage(this.backdrop, 0, 0, width, height);
    const tray = patrol(ctx, art, room, game, tick, reduced);
    const offset = game.offset - (game.order?.elapsed ?? 0) * game.course.speed;
    track(ctx, art, room, offset);
    const lifting = game.order && !game.hop;
    const h = Math.min(diameter * .68, laneHeight * .94);
    for (let lane = 0; lane < 2; lane++) {
      for (let col = Math.floor(-offset); col <= Math.ceil(span - offset); col++) {
        if (!hasPlate(game.shift, col, lane)) continue;
        if (lifting && col === game.column && lane === game.lane) continue;
        const x = (col + offset) * pitch;
        ceramic(ctx, art, game, col, lane, x, laneY[lane], diameter, h, tick);
      }
    }
    if (lifting) {
      ride(ctx, art, game, room, tray, tick, reduced);
    } else if (game.phase !== 'lost') {
      const hop = game.hop;
      const t = hop ? clamp((game.time - hop.start) / hopTime) : 0;
      const arc = reduced ? 0 : Math.sin(t * Math.PI);
      const x = (game.x + (hop ? hop.column - game.column : 0) * t) * pitch;
      const y = mix(laneY[game.lane], laneY[hop?.lane ?? game.lane], t);
      const bounce = reduced ? 0 : Math.max(0, Math.sin(tick * 5)) ** 4 * .065;
      glow(ctx, x, y, diameter * .55, h * .22, '#020c25d9');
      salmon(ctx, art.salmon, x, y - diameter * (.115 + bounce + arc * .47),
        diameter * (1.13 + arc * .15), -.36 * Math.sin(t * Math.PI * 2) - bounce, tick);
      if (!reduced) splash(ctx, x, y, diameter, (game.time - game.landedAt) * 2.55);
    }
    return tray.angle;
  }
}
