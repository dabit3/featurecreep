import { days, width, clamp, dropTime, needsHop, surface, stride, hopSpeed, gravity } from './timetable.js';
import { calendar, erasure, green, hook, makeHooks, offscreen, page, pinWall, red, text } from './paper.js';

const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

export async function loadArt() {
  const names = ['station', 'pins', 'pages', 'engravings', 'timber', 'bridge', 'trestle', 'crane', 'train', 'commuter'];
  const art = {};
  await Promise.all([
    document.fonts.load('800 30px "XP Besley"'),
    document.fonts.load('800 30px "XP Condensed"'),
    ...names.map(async name => {
      const img = new Image();
      img.src = new URL('./art/' + name + '.webp', import.meta.url);
      await img.decode();
      art[name] = img;
    }),
  ]);
  art.hooks = makeHooks(art.pins);
  return art;
}

function shadow(ctx, x, y, radius, strength = .6) {
  ctx.shadowOffsetX = x;
  ctx.shadowOffsetY = y;
  ctx.shadowBlur = radius;
  ctx.shadowColor = 'rgba(31, 13, 4,' + strength + ')';
}

function ellipse(ctx, x, y, w, h, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function backing(ctx, art, { w, h, board, bleed, pages, s, u, floor }, game) {
  const station = art.station;
  const split = 568;
  ctx.drawImage(station, 0, 0, station.width, split, -bleed, 0, w + 2 * bleed, board + .5);
  const visible = Math.min(station.width, (w + 2 * bleed) / (h - board) * (station.height - split) * 1.32);
  ctx.drawImage(station, (station.width - visible) / 2, split, visible, station.height - split,
    -bleed, board, w + 2 * bleed, h - board);
  const shade = ctx.createLinearGradient(0, board, 0, h);
  shade.addColorStop(0, '#21150633');
  shade.addColorStop(.5, '#9e531812');
  shade.addColorStop(1, '#190905df');
  ctx.fillStyle = shade;
  ctx.fillRect(0, board, w, h - board);
  for (const [day, card] of pages.entries()) {
    // A sun-bleached rectangle and a tack hole stay behind the falling sheet.
    ctx.save();
    ctx.translate(card.x, card.y);
    ctx.rotate(card.angle);
    ctx.globalAlpha = .14;
    ctx.drawImage(card.stock, -card.w / 2, 0, card.w, card.h);
    ctx.globalAlpha = .23;
    ctx.drawImage(card.ink, -card.w / 2, 0, card.w, card.h);
    ctx.globalAlpha = 1;
    ellipse(ctx, 0, 2, card.w * .028, card.w * .024, '#ffdf97');
    ellipse(ctx, 0, 1, card.w * .026, card.w * .022, '#522a0e');
    ctx.restore();
    if (day === 6) continue;
    const deck = game.plan.track[day];
    const gap = Math.max(3, s * 9);
    const x = deck.x * s + gap / 2, y = floor - deck.low * u;
    const right = deck.end * s - gap / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(right, floor - deck.high * u);
    ctx.lineWidth = Math.max(1.5, u * 2);
    ctx.setLineDash([6 * s + 2, 7 * s + 1]);
    ctx.strokeStyle = '#fff1ceba';
    ctx.stroke();
    const mid = (x + right) / 2;
    const size = Math.max(12, Math.min(16 * s, 22 * u));
    const top = floor - (deck.low + deck.high) * u / 2 + size;
    shadow(ctx, 0, 1, 3, .95);
    text(ctx, days[day].slice(0, 3).toUpperCase(), mid, top, size, '#fff0cf', 730, 'XP Condensed', right - x);
    ctx.restore();
  }
  // Use the top/front joint of the wood rather than the image bounds as the walking edge.
  for (const [start, end] of [[-69, 168], [1196, 1520]]) {
    const height = (h - floor) * 1.68;
    ctx.drawImage(art.timber, start * s, floor - height * .31, (end - start) * s, height);
  }
  const rail = w - 242 * s;
  ctx.fillStyle = '#322017';
  ctx.fillRect(rail, floor - 3 * u, w - rail, 6 * u);
  ctx.fillStyle = '#fbd794';
  ctx.fillRect(rail, floor - 4 * u, w - rail, 2 * u);
}

function printDay(ctx, day, w, depth) {
  const color = day === 1 ? red : green;
  const sides = ctx.createLinearGradient(0, 0, 0, depth);
  sides.addColorStop(0, '#fff7da');
  sides.addColorStop(.14, '#dcc399');
  sides.addColorStop(.22, '#fff3cd');
  sides.addColorStop(.82, '#f6dda6');
  sides.addColorStop(1, '#a57b4d');
  ctx.fillStyle = sides;
  ctx.fillRect(0, 0, w, depth);
  ctx.fillStyle = '#935f38';
  ctx.fillRect(0, depth * .92, w, depth * .035);
  ctx.fillStyle = '#fff2c7';
  ctx.fillRect(0, depth * .97, w, depth * .03);
  const label = w < 94 ? days[day].slice(0, 3) : days[day];
  text(ctx, label.toUpperCase(), w / 2, depth * .55, Math.max(11, depth * .58), color, 790, 'XP Condensed', w * .85);
}

function stamp(ctx, game, card, day, reduced) {
  const elapsed = game.time - game.stamped;
  const fresh = game.visited === day && !reduced && elapsed < .28;
  const scale = card.w / 100 * (fresh ? 1 + .65 * (1 - elapsed / .28) ** 4 : 1);
  ctx.save();
  ctx.translate(card.x, card.y + .6 * card.h);
  ctx.rotate([-.24, .16, -.12][day % 3]);
  ctx.scale(scale, scale);
  ctx.globalAlpha = .81;
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = '#8d2916';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 33, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-13, -10);
  ctx.lineTo(-2, 0);
  ctx.lineTo(15, -19);
  ctx.lineWidth = 5;
  ctx.stroke();
  text(ctx, 'PASSED', 0, 12, 15, '#8d2916', 890);
  ctx.restore();
}

function platform(ctx, art, layout, game, day, reduced) {
  const sheet = game.sheets[day];
  const deck = game.plan.track[day];
  const { s, u, floor } = layout;
  const age = game.time - sheet.pulled - dropTime;
  const fade = erasure(game, day, reduced);
  const span = (deck.end - deck.x) * s;
  const dy = (deck.low - deck.high) * u;
  const w = Math.hypot(span, dy);
  const depth = clamp(39 * u, 15, Math.min(w * .43, 50));
  const bounce = reduced ? 0 : 6 * u * Math.exp(-12 * age) * Math.sin(36 * age);
  const rise = reduced ? 1 : 1 - (1 - clamp(age / .42, 0, 1)) ** 3;
  ctx.save();
  ctx.translate(deck.x * s, floor - deck.low * u + bounce);
  ctx.rotate(Math.atan2(dy, span));
  ctx.globalAlpha = 1 - fade;
  if (fade) {
    ctx.translate(0, fade ** 2 * 100 * u);
    ctx.rotate(fade * .5);
  }
  shadow(ctx, 2 * u, 5 * u, 6 * u);
  if (rise) {
    if (day === 2) ctx.drawImage(art.bridge, -w * .02, -68 * u * rise, w * 1.04, 81 * u * rise);
    if (day === 3) ctx.drawImage(art.crane, w * .04, -76 * u * rise, w * .94, 79 * u * rise);
    if (day === 4) ctx.drawImage(art.trestle, 0, depth * .85, w, 46 * u * rise);
  }
  ctx.fillStyle = '#6e452b';
  ctx.fillRect(.5, 0, w - 1, depth);
  ctx.shadowColor = 'transparent';
  printDay(ctx, day, w - .6, depth);
  if (!reduced && age < .36) {
    ctx.globalAlpha *= 1 - age / .36;
    for (let i = 0; i < 11; i++) {
      const x = w * (i / 10) + u * Math.sin(i * 6.8) * age * 70;
      const y = u * age * (age * 410 - 180 - Math.sin(i * 4) * 58);
      ctx.fillStyle = i % 2 ? '#ffecbd' : '#f5c572';
      ctx.fillRect(x, y, 5 * u, 3 * u);
    }
  }
  ctx.restore();
}

function hanging(ctx, game, layout, day, focus, reduced) {
  const card = layout.pages[day], sheet = game.sheets[day];
  const { w, h, angle } = card;
  const dropping = sheet?.pins === 0;
  const active = day === focus && !dropping;
  const deck = game.plan.track[day];
  const time = sheet?.pulled == null ? 0 : game.time - sheet.pulled;
  const t = dropping && !reduced ? clamp(time / dropTime, 0, 1) : 0;
  const distance = t * t, roll = Math.sin(t * Math.PI);
  const pivot = (sheet?.side || 0) * w * .26;
  let x = card.x, y = card.y, tilt = angle;
  if (dropping) {
    x = mix(x, (deck.x + deck.end) / 2 * layout.s, ease(t));
    y = mix(y, layout.floor - (deck.high + deck.low) / 2 * layout.u, distance);
    tilt += (day % 2 ? .16 : -.22) * roll;
  } else if (pivot && !reduced) {
    tilt += pivot / w * (Math.cos(time * 13) * Math.exp(-time * 4) - 1) * .49;
  }
  ctx.save();
  ctx.translate(x + pivot, y);
  ctx.rotate(tilt);
  ctx.translate(-pivot, 0);
  const pull = active && !reduced ? .028 : 0;
  ctx.scale(1 + pull, 1 + pull);
  const paperW = dropping ? mix(w, (deck.end - deck.x) * layout.s, distance) : w;
  const paperH = mix(h, layout.u * 39, t ** 3);
  page(ctx, card, paperW, paperH, erasure(game, day, reduced));
  ctx.restore();
}

function engine(layout, game, reduced) {
  const { s, u, floor } = layout;
  const elapsed = game.boarded === undefined ? 0 : game.time - game.boarded;
  const away = reduced ? 0 : clamp((elapsed - .5) / 1.25, 0, 1) ** 2;
  const trainW = Math.max(246 * s, Math.min(100, 316 * s));
  const trainH = Math.min(153 * u, trainW * 504 / 984);
  return {
    x: layout.w - trainW * (1 - away), y: floor - 4 * u, trainW, trainH,
    enter: ease(clamp(elapsed / .5, 0, 1)),
  };
}

function express(ctx, art, { u }, { x, y, trainW, trainH }, game, reduced) {
  ctx.save();
  ctx.translate(x, y);
  if (!reduced) {
    for (let i = 0; i < 7; i++) {
      const t = (i / 7 + game.time * .56) % 1;
      const r = trainH * (.045 + t * .13);
      const x = trainW * (.836 - t * .21) + Math.sin(i * 4 + game.time) * r * .41;
      const y = -trainH * (1 + t * .5);
      const steam = ctx.createRadialGradient(x, y, 0, x, y, r);
      steam.addColorStop(0, 'rgba(255,249,225,' + (1 - t) * .68 + ')');
      steam.addColorStop(1, 'rgba(255,249,225,0)');
      ctx.fillStyle = steam;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  shadow(ctx, 3 * u, 4 * u, 5 * u);
  ctx.drawImage(art.train, 0, -trainH, trainW, trainH);
  const lamp = trainW * .919, top = -trainH * .724;
  const glow = ctx.createRadialGradient(lamp, top, 0, lamp, top, trainH * .27);
  glow.addColorStop(0, '#fff6bfca');
  glow.addColorStop(1, '#ffb33500');
  ctx.fillStyle = glow;
  ctx.fillRect(lamp - trainH * .3, top - trainH * .3, trainH * .6, trainH * .6);
  ctx.restore();
}

function passenger(ctx, art, layout, train, game, reduced) {
  const p = game.player;
  const { u, s, floor } = layout;
  const { enter } = train;
  const air = p.day === null;
  const box = art.commuter.height;
  const size = mix(Math.min(128 * u, s * 236), train.trainH * .56, enter);
  const frame = air ? 9 : !enter && Math.abs(p.speed) > 5 && !reduced ? 1 + Math.floor(p.walk * s / (size * .085)) % 8 : 0;
  ctx.save();
  ctx.translate(mix(p.x * s, train.x + train.trainW * .204, enter),
    mix(floor - p.y * u, train.y - train.trainH * .343, enter));
  if (!air) ellipse(ctx, 0, 0, size * .29, 5 * u, '#20100088');
  ctx.scale(p.facing, 1);
  shadow(ctx, 1.8 * u, 2 * u, 2.6 * u);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art.commuter, frame * box, 0, box, box, -size / 2, -size * 318 / 320, size, size);
  ctx.restore();
}

function hopGuide(ctx, game, layout, reduced) {
  const { player } = game;
  const here = game.deck(player.day);
  const next = game.deck(player.day + 1);
  if (game.phase !== 'play' || !here || !next || here.end - player.x >= 44 || !needsHop(here, next)) return;
  const { s, u, floor } = layout;
  const start = surface(here, player.x);
  for (let i = 1; i <= 8; i++) {
    const t = i * .065;
    const x = (player.x + stride * t) * s;
    const y = floor - (start + hopSpeed * t - gravity / 2 * t * t) * u;
    const r = (reduced ? 3.8 : 3.8 + Math.sin(i - game.time * 7)) * u;
    ellipse(ctx, x, y, r + 1, r + 1, '#854520');
    ellipse(ctx, x, y, r, r, '#ffed92');
  }
}

// Keep every pin in view. Once all six sheets are down, follow the crossing
// more closely on phones, without moving the calendar or its hit targets.
function crossing(ctx, layout, game, reduced) {
  const { w, h, s, u, floor, board, backdrop } = layout;
  const x = game.player.x;
  if (reduced || w >= 600 || x <= 100 || game.sheets.some(sheet => !sheet.landed)) return layout;
  const sinceLanding = game.time - Math.max(...game.sheets.map(sheet => sheet.pulled)) - dropTime;
  const zoom = 1 + ease(clamp(sinceLanding / .88, 0, 1)) * (
    .7 * ease(clamp((x - 100) / 445, 0, 1)) + .52 * ease(clamp((x - 1060) / 195, 0, 1)));
  const scaleY = Math.min(zoom, (floor - board) / (u * 168));
  const pan = clamp(x * s * zoom - w * .4, 0, w * (zoom - 1));
  const top = floor - (floor - board) / scaleY;
  ctx.drawImage(backdrop, pan / zoom * backdrop.width / w, top * backdrop.height / h,
    backdrop.width / zoom, (h - board) / scaleY * backdrop.height / h, 0, board, w, h - board);
  return { w: w * zoom, s: s * zoom, u: u * scaleY, floor, pan };
}

export function station(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let layout;

  function resize(game) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const resolution = Math.min(devicePixelRatio, 2, 2560 / w);
    canvas.width = Math.round(w * resolution);
    canvas.height = Math.round(h * resolution);
    const layer = offscreen(canvas.width, canvas.height);
    const cards = calendar(art, game.week, w, h);
    const s = w / width;
    const u = Math.min((h - cards.board) / 232, Math.max(1.18 * s, .59));
    layout = { ...cards, w, h, s, u, pan: 0, floor: h - 64 * u, backdrop: layer.canvas };
    for (const target of [layer, ctx]) target.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    backing(layer, art, layout, game);
    return layout.pages;
  }

  function paint(game, focus, reduced) {
    const { w, h, pages } = layout;
    ctx.drawImage(layout.backdrop, 0, 0, w, h);
    if (!reduced) {
      for (let i = 1; i < 30; i++) {
        const x = (.09 + (i * 7.37 % .56)) * w + Math.sin(game.time * .6 + i) * 13;
        const y = (i * 23.53 + game.time * (2 + i % 4)) % h;
        const r = layout.u * (1 + .54 * Math.sin(i * 2 + game.time));
        ellipse(ctx, x, y, r, r, '#ffe9bc91');
      }
    }
    ctx.save();
    const view = crossing(ctx, layout, game, reduced);
    ctx.translate(-view.pan, 0);
    for (const [day, sheet] of game.sheets.entries()) {
      if (sheet.landed) platform(ctx, art, view, game, day, reduced);
    }
    const train = engine(view, game, reduced);
    express(ctx, art, view, train, game, reduced);
    ctx.restore();
    for (const [day, card] of pages.entries()) {
      const sheet = game.sheets[day];
      if (!sheet?.landed) hanging(ctx, game, layout, day, focus, reduced);
      else if (game.visited >= day) stamp(ctx, game, card, day, reduced);
      if (reduced || sheet?.pulled == null) continue;
      const t = (game.time - sheet.pulled) / .39;
      if (t < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - t;
        const px = card.x + sheet.unhooked * card.w * .26 - t * .45 * card.w;
        const py = card.y + (2 * t * t - 1.4 * t) * card.h;
        hook(ctx, art, game.erased.length && sheet.pulled === game.brokenAt ? 0 : 1, px, py, card.pin * (1 + t));
        ctx.restore();
      }
    }
    pinWall(ctx, layout, art, game, focus, reduced);
    ctx.save();
    ctx.translate(-view.pan, 0);
    hopGuide(ctx, game, view, reduced);
    passenger(ctx, art, view, train, game, reduced);
    ctx.restore();
  }
  return { resize, paint };
}
