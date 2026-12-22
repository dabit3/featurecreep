import { arc, canClear, canClearWithStair, finished, floorAt, ledges, nextStep, sheltered, SONG_TIME } from './climb.js';
import { pose, drawCandle, drawDome, drawPour, glint, glow, oval, clamp } from './light.js';

const assets = ['ballroom', 'room', 'window', 'base', 'middle', 'top', 'sugar',
  'stand', 'cup', 'saucer', 'macaron', 'step', 'wick'];
const goal = ledges.at(-1);

async function loadArt() {
  const art = {};
  await Promise.all(assets.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function layer(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  paint(canvas.getContext('2d'));
  return canvas;
}

// Rasterize the stills at display resolution once. Panning then copies whole
// pixels instead of resampling every plate, frosting swirl and curtain.
function backdrop(img, w, h) {
  const height = Math.max(h, w * .46);
  const width = height * img.width / img.height;
  const widthPx = Math.ceil(width);
  const extra = widthPx - w;
  // On portrait screens the panorama can be several screens wide.
  const still = widthPx * h < 4300000 && layer(widthPx, h, c => {
    c.drawImage(img, 0, (h - height) * .55, widthPx, height);
    c.fillStyle = '#110e2944';
    c.fillRect(0, 0, widthPx, h);
  });
  return (c, progress) => {
    const x = -Math.round(extra * progress);
    if (still) c.drawImage(still, x, 0);
    else {
      c.drawImage(img, x, (h - height) * .55, widthPx, height);
      c.fillStyle = '#110e2944';
      c.fillRect(0, 0, w, h);
    }
  };
}

function dishes(c, art, floor) {
  const { left, right, kind, y } = floor;
  const width = right - left;
  const mid = (left + right) / 2;
  const plate = (top, radius) => c.drawImage(art.saucer, mid - radius, top, radius * 2, radius * .39);
  let base;
  if (kind === 'cup') base = width * 575 / 783;
  if (kind === 'sugar') base = width * 523 / 647;
  if (kind === 'stand') base = width * .56;
  if (kind === 'macaron') base = width * .81;
  if (kind === 'saucer') base = 0;
  const saucer = kind === 'saucer';
  const radius = width * (saucer ? .5 : kind === 'stand' ? .43 : .58);
  // Nest the plates so that even on taller phones the climb is supported.
  for (let i = 6; i >= 0; i--) {
    const offset = i * radius * .23;
    const top = -y + base + offset - radius * .045;
    plate(top, radius + (i % 3) * 2);
  }
  if (saucer) return;
  oval(c, mid, base - y, radius * .58, 7, '#2e152c88');
  const span = { cup: 783, sugar: 647, stand: 1020, macaron: 560 }[kind];
  const start = { cup: 3, sugar: 189, stand: 2, macaron: 136 }[kind];
  const top = { cup: 34, sugar: 11, stand: 33, macaron: 20 }[kind];
  const img = art[kind];
  const scale = width / span;
  c.drawImage(img, left - start * scale, -y - top * scale, img.width * scale, img.height * scale);
}

function casement(c, img, view) {
  const w = Math.max(980, view.width * 1.18, view.height * 1.68);
  const h = w * img.height / img.width;
  const x = goal.left - w * .3;
  const y = -goal.y - h * .795;
  c.save();
  c.globalAlpha = clamp((view.left + view.width - goal.left + 55) / (view.width * .5));
  c.drawImage(img, x, y, w, h);
  const fade = c.createLinearGradient(x, 0, x + .16 * w, 0);
  fade.addColorStop(0, '#120e20');
  fade.addColorStop(1, '#120e2000');
  c.fillStyle = fade;
  c.fillRect(x, y, w * .16, h);
  const below = c.createLinearGradient(0, -goal.y + h * .08, 0, y + h);
  below.addColorStop(0, '#1b142900');
  below.addColorStop(1, '#1b1429');
  c.fillStyle = below;
  c.fillRect(x, -goal.y, w, view.height);
  c.restore();
  const moon = c.createLinearGradient(goal.left, 0, goal.left + 275, 0);
  moon.addColorStop(0, '#fff9d6');
  moon.addColorStop(1, '#c5eaff00');
  c.strokeStyle = moon;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(goal.left, -goal.y);
  c.lineTo(goal.left + 275, -goal.y);
  c.stroke();
  glint(c, goal.left, -goal.y, 8, '#fff9d6');
}

function table(art, scale) {
  const tiers = layer(1420 * scale, 510 * scale, c => {
    c.scale(scale, scale);
    c.drawImage(art.base, 0, 239, 1420, 270);
    c.drawImage(art.middle, 585, 94, 750, 166);
    c.drawImage(art.top, 885, 11, 313, 113);
  });
  const stacks = ledges.slice(3, -1).map(floor => {
    const left = floor.left - 60;
    const top = -floor.y - 16;
    const sprite = layer((floor.right - left + 92) * scale, 440 * scale, c => {
      c.scale(scale, scale);
      c.translate(-left, -top);
      dishes(c, art, floor);
    });
    return { left, top, sprite };
  });
  return (c, view) => {
    if (view.left + view.width > goal.left - 55) casement(c, art.window, view);
    c.save();
    c.resetTransform();
    const copy = (sprite, x, y) => c.drawImage(sprite,
      Math.round((x - view.left) * scale), Math.round((y - view.top) * scale));
    if (view.left < 1012) copy(tiers, -408, -250);
    for (const { left, top, sprite } of stacks)
      if (left < view.left + view.width && left + sprite.width / scale > view.left) copy(sprite, left, top);
    c.restore();
  };
}

function shadow(c, p, x, y, h, spread) {
  const dx = x - p.x;
  const above = y - h - p.y;
  const length = Math.sign(dx) * Math.min(180, Math.abs(dx) * h / Math.max(1, above));
  const strength = clamp(1 - Math.abs(dx) / 420) * p.power;
  if (strength < .015 || Math.abs(length) < 2) return;
  c.save();
  c.globalAlpha = strength;
  const g = c.createLinearGradient(x, 0, x + length, 0);
  g.addColorStop(0, '#170c22c2');
  g.addColorStop(1, '#170c2200');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x, y - 1);
  c.lineTo(x + length, y - 6);
  c.lineTo(x + length, y + spread * 2);
  c.lineTo(x, y + spread);
  c.fill();
  c.restore();
}

function lamplight(scale) {
  const r = Math.ceil(scale * 500);
  const night = '#160f3475';
  const veil = layer(2 * r, 2 * r, c => {
    const shade = c.createRadialGradient(r, r, 0, r, r, r);
    shade.addColorStop(0, '#ff96285b');
    shade.addColorStop(.32, '#ee802530');
    shade.addColorStop(.55, '#59294142');
    shade.addColorStop(.76, '#21143760');
    shade.addColorStop(1, night);
    c.fillStyle = shade;
    c.fillRect(0, 0, 2 * r, 2 * r);
  });
  return (c, p, view) => {
    const x = Math.round((p.x - view.left) * scale) - r;
    const y = Math.round((p.y - 15 - view.top) * scale) - r;
    const { width, height } = c.canvas;
    c.save();
    c.resetTransform();
    c.drawImage(veil, x, y);
    c.fillStyle = night;
    c.beginPath();
    c.rect(0, 0, width, height);
    c.rect(x, y, 2 * r, 2 * r);
    c.fill('evenodd');
    if (p.power < 1) {
      c.fillStyle = 'rgba(15, 12, 46,' + (1 - p.power) * .63 + ')';
      c.fillRect(0, 0, width, height);
    }
    c.restore();
  };
}

function relight(c, s, p) {
  const y = p.y - 15;
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = clamp(p.power * p.shimmer);
  glow(c, p.x, y, 162 * p.shimmer, '#ff891c4f');
  for (const lip of [...ledges, ...s.stairs]) {
    const x = Math.max(lip.left, Math.min(lip.right, p.x));
    const distance = Math.hypot(x - p.x, -lip.y - y);
    if (distance > 280) continue;
    c.save();
    c.globalAlpha *= clamp(1 - distance / 280);
    c.translate(x, -lip.y);
    c.scale(1, .22);
    glow(c, 0, 0, 137, '#ffbb48eb');
    c.restore();
  }
  c.restore();
  for (const stair of s.stairs) {
    const edge = p.x < stair.left ? stair.right : stair.left;
    shadow(c, p, edge, -ledges[stair.index].y, stair.y - ledges[stair.index].y, 20);
  }
  for (const floor of ledges) {
    if (floor.dome) shadow(c, p, floor.dome, -floor.y, 124, 11);
  }
  if (s.grounded) {
    oval(c, s.x - 8 * p.lean, -s.y + 1, 25, 4, '#150a1e8c');
    shadow(c, p, s.x + p.lean * 3, -s.y, p.h, 5);
  }
}

function pathHints(c, s, time) {
  if (!s.grounded || s.pour || finished(s) || sheltered(s)) return;
  const floor = floorAt(s);
  const block = nextStep(s);
  const viable = canClear(s);
  if (block && !viable && canClearWithStair(s)) {
    c.save();
    c.setLineDash([5, 5]);
    c.lineDashOffset = -10 * time;
    c.lineWidth = 2;
    c.strokeStyle = '#ffdf93';
    c.fillStyle = '#ffaf4520';
    c.beginPath();
    c.roundRect(block.left + 1, -block.y, 84, block.y - floor.y, 8);
    c.fill();
    c.stroke();
    c.restore();
  }
  if (s.facing === 1 && (floor.right - s.x < 48 || s.onStep) && viable && (block || s.onStep)) {
    arc(s).forEach(({ x, y }, i) => {
      const r = 2 + Math.sin(time * 6 - i);
      glow(c, x, -y - 1, 7, '#ffaf3180');
      oval(c, x, -y - 1, r, r, '#fff5ad');
    });
  }
}

function wind(c, w, h, inhaling, end) {
  c.save();
  c.lineCap = 'round';
  const color = inhaling ? '#ffdb9e5e' : '#fff5dda6';
  for (let i = 0; i < 72; i++) {
    const t = (i * .731 + end * (inhaling ? .46 : 1.58)) % 1;
    const x = w * (inhaling ? t : 1 - t);
    const y = h * ((i * 13) % 73 / 73) + Math.sin(t * 7 + i) * 32;
    const length = w * (inhaling ? -.05 : .26);
    c.strokeStyle = color;
    c.globalAlpha = Math.sin(t * Math.PI) * (inhaling ? .45 : 1 - clamp(end - .38));
    c.lineWidth = 1 + i % 4;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + length * .4, y + 12, x + length, y - 11);
    c.stroke();
  }
  c.restore();
}

function stars(c, w, h, time, won) {
  for (let i = 0; i < (won ? 108 : 38); i++) {
    const x = ((i * .618 + .02) % 1) * w + 11 * Math.sin(time + i);
    const y = h * ((i * .351 + (won ? time * .24 : -time * .02) + 1000) % 1);
    const size = (won ? 6 : 2.6) * (1 + .5 * Math.sin(time * 2 + i));
    glint(c, x, y, size, i % 4 ? '#ffdc84ac' : '#fff4d8c2');
  }
}

export async function createScene(canvas, hint) {
  const art = await loadArt();
  const c = canvas.getContext('2d', { alpha: false });
  let w, h, ratio, zoom, origin, anchor, camX, camY;
  let ballroom, room, drawTable, shine;

  function resize() {
    if (canvas.clientWidth === w && canvas.clientHeight === h) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    ratio = Math.min(devicePixelRatio, 2.5, Math.sqrt(2400000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    zoom = Math.min(w / 450, h / 616);
    origin = Math.min(h * (w < h ? .64 : .71), hint.getBoundingClientRect().top - .09 * h);
    anchor = w * (w < h ? .19 : .205);
    ballroom = backdrop(art.ballroom, canvas.width, canvas.height);
    room = backdrop(art.room, canvas.width, canvas.height);
    drawTable = table(art, ratio * zoom);
    shine = lamplight(ratio * zoom);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  return function draw(s, time, dt, end, reduced, snap = false) {
    const won = s.phase === 'won';
    if (reduced) time = 0;
    const p = pose(s, time, end, reduced);
    const follow = reduced || snap || camX == null ? 1 : 1 - Math.exp(-dt * 10);
    const targetX = s.x - Math.max(0, Math.min(s.x * .45, w * .115 / zoom));
    const targetY = s.grounded ? s.y : floorAt(s).y + Math.max(-45, s.y - floorAt(s).y) * .28;
    camX = (camX ?? targetX) * (1 - follow) + follow * targetX;
    camY = (camY ?? targetY) * (1 - follow) + follow * targetY;
    const left = camX - anchor / zoom;
    const top = -camY - origin / zoom;
    const view = { left, top, width: w / zoom, height: h / zoom };
    c.resetTransform();
    const progress = clamp((camX + 140) / goal.left);
    const blend = clamp((progress - .3) * 5);
    if (blend < 1) ballroom(c, progress);
    if (blend > 0) {
      c.globalAlpha = blend;
      room(c, progress);
      c.globalAlpha = 1;
    }
    c.scale(ratio, ratio);
    if (!won) stars(c, w, h, time, false);
    c.save();
    c.scale(zoom, zoom);
    c.translate(-left, -top);
    drawTable(c, view);
    for (const step of s.stairs) c.drawImage(art.step, step.left - 3, -step.y - 1, 92, 62);
    shine(c, p, view);
    relight(c, s, p);
    pathHints(c, s, time);
    const inside = sheltered(s);
    for (const floor of ledges) {
      if (floor.dome && (!inside || ledges[s.index] !== floor) &&
        floor.dome > left - 110 && floor.dome < left + view.width + 110) drawDome(c, floor, s, p, time, zoom);
    }
    if (s.pour) drawPour(c, art.step, s, p);
    drawCandle(c, art.wick, s, p, time, end, reduced);
    if (inside) drawDome(c, ledges[s.index], s, p, time, zoom);
    c.restore();
    if (won) stars(c, w, h, time, true);
    if (!reduced && s.phase === 'blown') wind(c, w, h, false, end);
    if (!reduced && s.phase === 'playing' && s.time >= SONG_TIME - 3) wind(c, w, h, true, time);
  };
}
