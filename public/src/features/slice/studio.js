import { ingredients, verdict } from './kitchen.js';
import { diameterAt } from './physics.js';
import { fondant } from './fondant.js';

const clamp = value => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

export async function loadArt() {
  const assets = ['blade', 'plate', 'mint', 'berries', 'avocado-empty',
    ...ingredients.flatMap(item => [item.id, item.id + '-cut'])];
  const images = {};
  await Promise.all(assets.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

// Bake a feathered silhouette once, not a full canvas shadow filter per frame.
function silhouette(image) {
  const shadow = document.createElement('canvas');
  const scale = 240 / Math.max(image.width, image.height);
  const w = Math.round(image.width * scale), h = Math.round(image.height * scale);
  shadow.width = w + 24;
  shadow.height = h + 24;
  const ctx = shadow.getContext('2d');
  ctx.shadowColor = '#210a01';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 300;
  ctx.drawImage(image, -288, 12, w, h);
  return shadow;
}

export function studio(canvas, art) {
  const ctx = canvas.getContext('2d');
  const shadows = new Map();
  const flecks = [];
  let w, h, scale, cx, cy, tall, dpr, plate, plateY;

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    tall = w / h <= .86;
    cx = w * (tall ? .5 : .52);
    cy = h * (tall ? .428 : .458);
    scale = tall ? Math.min(w * .74 / 205, h * .61 / 442)
      : Math.min(w * .85 / 465, h * .535 / 205);
    plate = Math.min(w * (tall ? .81 : .64), h * (h <= 425 ? .76 : .815));
    plateY = h * (tall ? .434 : h <= 425 ? .366 : .396);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.imageSmoothingQuality = 'medium';
  }

  function shade(image, x, y, width, height, opacity) {
    if (!shadows.has(image)) shadows.set(image, silhouette(image));
    const shadow = shadows.get(image);
    const dx = width * 12 / (shadow.width - 24), dy = height * 12 / (shadow.height - 24);
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.drawImage(shadow, x - dx, y - dy, width + dx * 2, height + dy * 2);
    ctx.restore();
  }

  function garnish(name, x, y, width, angle) {
    const image = art[name];
    const height = width * image.height / image.width;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    shade(image, -width * .47, -height * .45, width, height, .75);
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  function whole(item, front, eaten, roll) {
    const image = art[item.id];
    const { length, diameter } = item;
    const left = front - length + eaten;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 8, -diameter, length - eaten + (eaten ? 8 : 23), diameter * 2);
    ctx.clip();
    ctx.translate(left + length / 2, 0);
    if (item.id === 'orange') ctx.rotate(roll / (diameter / 2));
    if (item.id === 'kiwi' || item.id === 'avocado' || item.id === 'melon') {
      ctx.rotate(.055 * Math.sin(roll * 4 / diameter));
    }
    shade(image, -length / 2 + 3, -diameter / 2 + 6, length, diameter, .82);
    ctx.drawImage(image, -length / 2, -diameter / 2, length, diameter);
    ctx.restore();
    if (eaten > 0) {
      const face = art[item.id === 'avocado' ? 'avocado-empty' : item.id + '-cut'];
      const d = diameterAt(item, eaten / length);
      const edge = Math.min(d * .24, length - eaten);
      ctx.drawImage(face, front - edge * .5, -d / 2, edge, d);
    }
  }

  function feed(run, arrival) {
    const { item, position, last } = run;
    const offset = (1 - arrival) * (tall ? 56 : 96);
    const front = position - last - offset;
    const travel = position - item.target - offset;
    whole(item, front, last, travel);
    let back = position - item.length - offset - 28;
    const waiting = run.level.items.length > 1
      ? run.level.items.slice(run.previous.length + 1)
      : ingredients.slice(run.index + 1, 4);
    for (const next of waiting) {
      const margin = (back - next.length) * scale + (tall ? h * .25 : w * .448);
      if (margin <= 0) break;
      ctx.save();
      ctx.globalAlpha = ease(clamp(margin / (24 * scale)));
      whole(next, back, 0, travel);
      ctx.restore();
      back -= next.length + 15;
    }
  }

  function knife(run, time, reduced, departure) {
    const chop = reduced ? 0 : Math.max(0, 1 - Math.abs(run.sinceCut - .06) / (run.sinceCut < .06 ? .06 : .19));
    const lift = reduced ? 1 : 1 - ease(chop) + .035 * Math.sin(time * 2.5);
    const size = (tall ? w * .753 : Math.min(h * .655, w * .56)) / scale;
    const breadth = size * (.09 + lift * .047);
    const left = size * .012 * lift;
    const top = -size * (.595 + .032 * lift);
    ctx.save();
    ctx.globalAlpha = 1 - departure;
    ctx.translate(0, -departure * size * .37);
    ctx.rotate(.105 * lift);
    shade(art.blade, left + 1 + lift * size * .029, top + 1 + lift * size * .045, breadth, size, .72);
    shade(art.blade, left + 1, top + 2 + lift * 3, breadth, size, .48);
    ctx.drawImage(art.blade, left, top, breadth, size);
    ctx.restore();
  }

  function burst(item) {
    const wax = ['soap', 'candle'].includes(item.id);
    const ink = { kiwi: '#e1fb73', orange: '#ffbc37', avocado: '#e9fc8b', melon: '#ff4e36',
      soap: '#fce5db', candle: '#ffe3a9', rainbow: '#ffcc42', mystery: '#ff9d9d' }[item.id];
    for (let i = 0; i < 17; i++) {
      const side = Math.random() < .5 ? -1 : 1;
      flecks.push({ x: Math.random() * 39 - 10, y: side * item.diameter * .39,
        vx: Math.random() * 119 - 45, vy: side * (50 + Math.random() * 140),
        radius: .45 + Math.random() * 1.6, ink, wax, age: 0 });
    }
  }

  function droplets(dt) {
    for (let i = flecks.length - 1; i >= 0; i--) {
      const p = flecks[i];
      p.age += dt;
      if (p.age > .78) { flecks.splice(i, 1); continue; }
      const t = (1 - Math.exp(-6 * p.age)) / 6;
      ctx.save();
      ctx.translate(p.x + p.vx * t, p.y + p.vy * t);
      ctx.rotate(p.age * p.vx * .1);
      ctx.globalAlpha = 1 - (p.age / .78) ** 2;
      ctx.fillStyle = p.ink;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * (p.wax ? 3 : 1.5), p.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffadc';
      ctx.fillRect(-.5, -p.radius * .8, p.radius, p.radius * .75);
      ctx.restore();
    }
  }

  function piece(item, body, i, total, still, photo) {
    const { diameter, angle, offset, z, x, piece } = body;
    const image = art[item.id === 'avocado' && !piece.stone ? 'avocado-empty' : item.id + '-cut'];
    const face = still ? 1 : Math.abs(Math.cos(angle + offset));
    const width = diameter * Math.max(.18, face);
    const depth = Math.min(piece.width, diameter * .75) * (Math.sqrt(1 - face ** 2) + .14);
    const radius = (width + depth) / 2;
    const stagger = Math.sin(i * 2.5) * Math.min(diameter * .22, 18);
    const along = still ? (1 - i / Math.max(1, total - 1)) * 128 + 23 : x;
    const across = still ? stagger : stagger - Math.min(29, z * .24);
    const room = (tall ? h * .24 : w * .424) / scale;
    const dx = Math.min(room - radius, Math.max(-room + radius, along)) * scale;
    const dy = Math.max(-h * .19, across * scale);
    const u = (i / Math.max(1, total - 1) - .5) * 2;
    const target = plate * (item.id === 'soap' ? .31 : .36) * diameter / item.diameter;
    const fw = mix(width * scale, target, photo);
    const fh = mix(diameter * scale, target * image.height / image.width, photo);
    const edge = mix(depth * scale, target * .055, photo);
    const px = mix(cx + (tall ? -dy : dx), w * .5 + u * plate * .256, photo);
    const py = mix(cy + (tall ? dx : dy), plateY + plate * (.115 * u ** 2 - .049), photo);
    ctx.save();
    ctx.translate(px, py);
    const yaw = item.id === 'rainbow' || item.id === 'mystery' ? 0 : Math.sin(i * 14) * .21;
    const rotation = mix((tall ? Math.PI / 2 : 0) + yaw, u * .64 + yaw * .5, photo);
    ctx.rotate(rotation);
    const x0 = -(fw + edge) * .5;
    const y0 = -fh * .5;
    shade(image, x0 + fw * .04, y0 + 3 + fh * .04, fw + edge, fh, .79);
    const side = piece.width > diameter && photo < .5 ? art[item.id] : image;
    ctx.drawImage(side, x0, y0 + edge * .18, fw + edge, fh);
    shade(image, x0, y0 + edge * .18, fw + edge, fh, .55);
    ctx.drawImage(image, x0, y0, fw, fh);
    if (piece.surprise) {
      ctx.translate(-edge * .5, fh * .045);
      ctx.rotate(-rotation);
      fondant(ctx, piece.surprise, Math.min(fh * .37, fw * .78));
    }
    ctx.restore();
  }

  function paint(run, board, time, dt, reduced) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const done = run.phase === 'settling' || run.phase === 'result';
    const departure = done ? (reduced ? 1 : ease(clamp(run.finishTime * 2.4))) : 0;
    const photo = done && verdict(run).photo
      ? (reduced ? 1 : ease(clamp((run.finishTime - .58) / 1.17))) : 0;

    const sprig = Math.min(w, h);
    garnish('mint', w * .066, h * .792, sprig * .157, -.64);
    garnish('berries', w * .951, h * .687, sprig * .172, .6);
    garnish('mint', w * .964, h * .589, sprig * .137, .3);
    ctx.save();
    ctx.translate(cx, cy);
    if (tall) ctx.rotate(Math.PI / 2);
    ctx.scale(scale, scale);
    if (!done) feed(run, reduced ? 1 : ease(clamp(time / .4)));
    if (!reduced) droplets(dt);
    if (departure < 1) knife(run, time, reduced, departure);
    ctx.restore();

    if (photo) {
      ctx.save();
      ctx.globalAlpha = photo;
      garnish('plate', w * .5, plateY, plate * (.85 + .15 * photo), -.065);
      garnish('mint', w * .5 - plate * .246, plateY - plate * .153, plate * .18, -1.6);
      garnish('berries', w * .5 + plate * .147, plateY + plate * .189, plate * .126, .6);
      ctx.restore();
    }
    const special = board.bodies.find(body => body.piece.stone || body.piece.surprise);
    const ordered = [...board.bodies].sort((a, b) => photo ? a.piece.end - b.piece.end : a.z - b.z);
    for (const body of ordered) {
      if (body !== special) piece(run.item, body, board.bodies.indexOf(body), board.bodies.length, reduced, photo);
    }
    if (special) piece(run.item, special, board.bodies.indexOf(special), board.bodies.length, reduced, photo);
  }

  return { resize, paint, burst, reset() { flecks.length = 0; } };
}
