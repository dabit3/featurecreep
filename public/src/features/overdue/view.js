import { canLatch, chart, clamp, closest, distance, flankPoint, heading, polar, shelfPoint, volumes } from './orrery.js';

const tau = Math.PI * 2;
const gold = '#ffda87';

function circle(c, p, radius, fill, stroke, thickness = 1) {
  c.beginPath();
  c.arc(p.x, p.y, radius, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = thickness;
    c.stroke();
  }
}

function halo(c, p, r, color) {
  const light = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  circle(c, p, r, light);
}

function spark(c, x, y, r, color) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + .17 * r, y - .17 * r);
  c.lineTo(x + .75 * r, y);
  c.lineTo(x + .17 * r, y + .17 * r);
  c.lineTo(x, y + r);
  c.lineTo(x - .17 * r, y + .17 * r);
  c.lineTo(x - .75 * r, y);
  c.lineTo(x - .17 * r, y - .17 * r);
  c.fillStyle = color;
  c.fill();
}

function image(c, img, p, w, angle = 0) {
  const h = w * img.height / img.width;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(angle);
  c.drawImage(img, -w / 2, -h / 2, w, h);
  c.restore();
}

function brass(c, y, h) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  for (const [offset, color] of [[0, '#fff3c0'], [.22, '#e6ac5c'], [.52, '#744218'], [.8, '#ffc969'], [1, '#885126']]) {
    g.addColorStop(offset, color);
  }
  return g;
}

// The engraved tracks, planet shadow and architecture only change on resize.
function engrave(c, s, art) {
  const { library, planet, globe, rx, ry, tilt } = s.map;
  const { x, y } = library;
  halo(c, library, rx * 1.15, '#562c2460');
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const rails = c.createLinearGradient(-rx, -ry, rx, ry);
  for (const [offset, color] of [[0, '#af6c2d'], [.26, '#ffe399'], [.44, '#b6753b'], [.69, '#ffce75'], [1, '#875337']]) {
    rails.addColorStop(offset, color);
  }
  for (const { ring } of s.books) {
    c.beginPath();
    c.ellipse(0, 0, rx * ring, ry * ring, 0, 0, tau);
    c.strokeStyle = '#ffae381f';
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = '#b96b32aa';
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = rails;
    c.lineWidth = 1.55;
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, rx * ring + 6, ry * ring + 6, 0, 0, tau);
    c.strokeStyle = '#ffcf758c';
    c.lineWidth = 1;
    c.setLineDash([2, 6]);
    c.stroke();
    c.setLineDash([]);
  }
  c.beginPath();
  c.ellipse(0, 0, rx + 16, ry + 16, 0, 0, tau);
  c.strokeStyle = '#f5b5678a';
  c.stroke();
  for (let i = 0; i < 180; i++) {
    const a = i / 180 * tau;
    const u = Math.cos(a), v = Math.sin(a);
    const length = i % 5 ? 4 : 11;
    c.beginPath();
    c.moveTo((rx + 16) * u, (ry + 16) * v);
    c.lineTo((rx + 16 + length) * u, (ry + 16 + length) * v);
    c.strokeStyle = i % 5 ? '#f7d88987' : gold;
    c.stroke();
    if (i % 15 === 0) spark(c, (rx + 28) * u, (ry + 28) * v, 8, gold);
  }
  c.restore();
  halo(c, library, globe * 1.55, '#ffa92a75');
  image(c, art.library, library, globe * 2.05);
  c.save();
  c.translate(planet.x, planet.y);
  c.rotate(planet.angle);
  const shadow = c.createLinearGradient(0, 0, planet.r * 3, 0);
  shadow.addColorStop(0, '#050615fc');
  shadow.addColorStop(.55, '#08071ecf');
  shadow.addColorStop(1, '#13071d00');
  c.fillStyle = shadow;
  c.beginPath();
  c.moveTo(0, -planet.r);
  c.lineTo(planet.r * 3, -planet.r * 1.45);
  c.lineTo(planet.r * 3, planet.r * 1.45);
  c.lineTo(0, planet.r);
  c.fill();
  c.restore();
}

function socket(c, b, s, clock) {
  const { slot, color } = b;
  const active = b === s.tow;
  const r = 39 * s.map.size;
  const metal = brass(c, slot.y - r, 2 * r);
  if (active) {
    const phase = (clock * 1.4) % 1;
    c.globalAlpha = 1 - phase;
    circle(c, slot, r * (1.3 + phase * .45), null, color, 3);
    c.globalAlpha = 1;
  }
  halo(c, slot, r * (active ? 2.15 : 1.66), color + (active ? 'de' : '80'));
  circle(c, slot, r, '#17101c', metal, 4);
  circle(c, slot, r - 5, b.ink + '9c', color, active ? 4 : 2.5);
  if (!b.shelved) {
    c.save();
    c.translate(slot.x, slot.y - r * .12);
    c.scale(r / 39, r / 39);
    c.strokeStyle = color;
    c.lineWidth = 2.2;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, 13);
    c.quadraticCurveTo(-10, 6, -18, 8);
    c.lineTo(-18, -12);
    c.quadraticCurveTo(-9, -14, 0, -7);
    c.quadraticCurveTo(9, -14, 18, -12);
    c.lineTo(18, 8);
    c.quadraticCurveTo(10, 6, 0, 13);
    c.lineTo(0, -7);
    c.stroke();
    spark(c, 0, -17, 6, '#fff3c1');
    c.restore();
  }
}

function tagPosition(s, b, shelf = false) {
  const { map, tug } = s;
  const p = shelf ? b.slot : b;
  const font = Math.max(19, 12 / map.scale);
  const w = font * 3.42, h = font * 1.38;
  const x = clamp(p.x, w / 2 + 2, map.w - w / 2 - 2);
  const dy = (shelf ? 33 : 56) * map.size;
  const covered = Math.abs(tug.x - x) < w / 2 + 38 * map.size &&
    Math.abs(tug.y - p.y - dy) < h / 2 + 33 * map.size;
  const above = !shelf && p.y > dy + h / 2 && (covered || p.y + dy > map.h - h / 2);
  const y = clamp(p.y + (above ? -dy : dy), h / 2 + 1, map.h - h / 2 - 2);
  return { x, y, w, h, font };
}

function plaque(c, s, b, shelf = false) {
  const { x, y, w, h, font } = tagPosition(s, b, shelf);
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, shelf ? h * .16 : h / 2);
  c.lineWidth = 2;
  c.fillStyle = shelf ? b.ink : '#0a0b19f7';
  c.strokeStyle = shelf ? brass(c, -h/2, h) : b.color;
  c.fill();
  c.stroke();
  c.fillStyle = shelf ? '#fffbde' : b.color;
  c.font = '650 ' + font + 'px Index, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(b.number, 0, 0);
  c.restore();
}

function book(c, b, s, art, clock, reduced) {
  const stowed = b.shelved;
  const tethered = b === s.tow;
  const size = s.map.size;
  const w = (stowed ? 42 : 68) * size;
  if (!stowed) {
    const a = tethered ? Math.atan2(-b.vy, -b.vx) : .45 + b.id * 1.96;
    const flicker = reduced ? 0 : clock;
    for (let i = 0; i < 30; i++) {
      const t = (flicker * .47 + i / 30) % 1;
      const p = polar(b, a + t * .48 + Math.cos(i * 14) * .14, w * (.5 + 1.36 * t));
      c.globalAlpha = (1 - t) * .84;
      const r = (i % 3 ? 1.8 : 5) * size;
      spark(c, p.x, p.y, r, i % 2 ? gold : b.color);
    }
    c.globalAlpha = 1;
    halo(c, b, w * 1.02, b.color + '9f');
    if (tethered || canLatch(s, b) && !s.tow) {
      c.beginPath();
      c.setLineDash([23, 11]);
      c.lineDashOffset = clock * -28;
      c.arc(b.x, b.y, w * .82, 0, tau);
      c.strokeStyle = b.color;
      c.lineWidth = 2;
      c.stroke();
      c.setLineDash([]);
    }
  }
  const bank = tethered ? clamp(b.vx * .0007, -.3, .3) : 0;
  const bob = stowed || reduced ? 0 : .09 * Math.sin(clock * 1.6 + b.id);
  image(c, art[b.art], b, w, stowed ? .14 : bank + bob);
  if (!stowed) {
    c.beginPath();
    c.ellipse(b.x, b.y + 2, .91 * w, w * .216, -.33, -.38, Math.PI + .28);
    c.strokeStyle = b.color + 'd9';
    c.lineWidth = 1.6 * size;
    c.stroke();
    const a = clock * 2 + b.id;
    spark(c, b.x + w * (.858 * Math.cos(a) + .07 * Math.sin(a)),
      b.y + w * (.205 * Math.sin(a) - .295 * Math.cos(a)), 5.7 * size, '#fff1bc');
  }
}

function guide(c, from, to, color, clock) {
  const a = heading(from, to);
  const d = distance(from, to);
  if (d < 92) return;
  c.save();
  c.translate(from.x, from.y);
  c.rotate(a);
  c.beginPath();
  c.setLineDash([3, 10]);
  c.lineDashOffset = -clock * 32;
  c.moveTo(24, 0);
  c.lineTo(d - 51, 0);
  c.lineWidth = 3;
  c.strokeStyle = color;
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(d - 70, -8);
  c.lineTo(d - 60, 0);
  c.lineTo(d - 70, 8);
  c.stroke();
  c.restore();
}

function tether(c, tug, b, clock) {
  const d = distance(tug, b);
  c.save();
  c.translate(tug.x, tug.y);
  c.rotate(heading(tug, b));
  const slack = clamp(147 - d, 0, 64) * .52;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(d * .5, slack, d, 0);
  for (const [width, color] of [[24, '#ffe78026'], [13, '#f6c14673'], [7, '#ffd253'], [3, '#ffffef']]) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const t = (clock * 1.5 + i / 5) % 1;
    spark(c, d * t, 2 * t * (1 - t) * slack, 6.5, '#fff9de');
  }
  c.restore();
}

function tug(c, s, art, clock) {
  const { tug, map } = s;
  const speed = Math.min(Math.hypot(tug.vx, tug.vy) / 450, 1);
  const w = 91 * map.size;
  c.save();
  c.translate(tug.x, tug.y);
  c.rotate(tug.angle);
  c.scale(w, w);
  const length = .23 + .51 * speed + .033 * Math.sin(39 * clock);
  const flame = c.createLinearGradient(-.42, 0, -.42 - length, 0);
  flame.addColorStop(0, '#fffad4');
  flame.addColorStop(.25, '#85fffd');
  flame.addColorStop(1, '#38bfff00');
  c.fillStyle = flame;
  c.beginPath();
  c.moveTo(-.37, -.088);
  c.lineTo(-.48 - length, 0);
  c.lineTo(-.37, .088);
  c.fill();
  halo(c, { x: -.48, y: 0 }, .31, '#27ebffad');
  c.restore();
  image(c, art.tug, tug, w, tug.angle);
}

function stamp(c, b, age, size, reduced) {
  if (age > .92) return;
  const p = b.slot;
  c.save();
  c.globalAlpha = clamp((.92 - age) * 2.7, 0, 1);
  if (!reduced) {
    halo(c, p, 138 * size, '#ffd160c7');
    for (let i = 0; i < 28; i++) {
      const { x, y } = polar(p, i * tau / 28, (30 + age * (64 + 18 * (i % 5))) * size);
      spark(c, x, y, 8 * size * (1 - age), gold);
    }
  }
  c.translate(p.x, p.y);
  c.rotate(-.16);
  const scale = size * (reduced ? 1 : 1 + Math.max(0, .15 - age) * 2);
  c.scale(scale, scale);
  c.fillStyle = '#49200c';
  c.fillRect(-62, -17, 124, 34);
  c.strokeStyle = gold;
  c.lineWidth = 2;
  c.strokeRect(-62, -17, 124, 34);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.font = '800 18px Observatory, serif';
  c.fillStyle = '#ffdfa2';
  c.fillText('Shelved', 0, 1);
  c.restore();
}

export const guiding = s => !s.tow && s.books[3].hiding && !s.books[3].exposed &&
  (s.count === 3 || s.close);

function beacon(c, s, clock) {
  const p = flankPoint(s);
  const color = s.books[3].color;
  const r = 29 * s.map.size;
  halo(c, p, r * 2.1, color + 'cf');
  circle(c, p, r * (1.2 + .17 * Math.sin(clock * 4)), null, '#e19fffaf', 3);
  circle(c, p, r, '#380b61', color, 4);
  spark(c, p.x, p.y, r * .9, '#f6c9ff');
  spark(c, p.x, p.y, r * .67, '#fffbed');
}

export function hitBook(s, point) {
  const r = 56 * s.map.size;
  return closest(s, point, r) ?? s.books.find(b => {
    if (b.shelved) return false;
    const tag = tagPosition(s, b);
    return Math.abs(tag.x - point.x) <= tag.w / 2 && Math.abs(tag.y - point.y) <= tag.h / 2 + 8;
  });
}

export async function bindChart(canvas) {
  const art = {};
  const names = ['library', 'tug', 'umbra', ...volumes.map(v => v.art)];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    art[name] = img;
  }));
  const c = canvas.getContext('2d');
  const plate = document.createElement('canvas');
  let dx = 0, dy = 0;

  function measure() {
    const { width, height } = canvas.getBoundingClientRect();
    return chart(Math.max(1, width), Math.max(1, height));
  }

  function resize(s) {
    const { width, height } = canvas.getBoundingClientRect();
    const { w, h, scale } = s.map;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = plate.width = Math.round(width * ratio);
    canvas.height = plate.height = Math.round(height * ratio);
    dx = (width - w * scale) / 2;
    dy = (height - h * scale) / 2;
    const layer = plate.getContext('2d');
    for (const ctx of [c, layer]) {
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * dx, ratio * dy);
      ctx.imageSmoothingQuality = 'high';
    }
    engrave(layer, s, art);
  }

  function point(e, map) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left - dx) / map.scale, 0, map.w),
      y: clamp((e.clientY - rect.top - dy) / map.scale, 0, map.h),
    };
  }

  function paint(s, time, reduced, sinceFinish) {
    const clock = reduced ? 0 : time;
    const { map, books, tow, order } = s;
    c.save();
    c.resetTransform();
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(plate, 0, 0);
    c.restore();
    for (const b of books) {
      for (let i = 0; i < 3; i++) {
        const p = shelfPoint(map, b.ring, clock * (.09 + b.id * .018) + b.id * 4 + tau * i / 3);
        spark(c, p.x, p.y, 7, '#fff2c0');
      }
      socket(c, b, s, clock);
      if (b.shelved) book(c, b, s, art, clock, reduced);
      plaque(c, s, b, true);
    }
    if (tow) guide(c, s.tug, tow.slot, tow.color, clock);
    else if (order?.book) guide(c, s.tug, order.book, gold, clock);
    else if (order?.x != null) circle(c, order, 12, '#ffcf6033', gold, 2);
    const runaway = books[3];
    if (runaway.hiding && !runaway.exposed) book(c, runaway, s, art, clock, reduced);
    image(c, art.umbra, map.planet, map.planet.r * 3.78);
    if (tow) tether(c, s.tug, tow, clock);
    for (const b of books) {
      if (b.shelved) continue;
      if (!b.hiding || b.exposed) book(c, b, s, art, clock, reduced);
    }
    if (guiding(s)) beacon(c, s, clock);
    tug(c, s, art, clock);
    for (const b of books) {
      if (b.shelved) stamp(c, b, s.time + sinceFinish - b.stamp, map.size, reduced);
      else plaque(c, s, b);
    }
  }

  return { measure, resize, point, paint };
}
