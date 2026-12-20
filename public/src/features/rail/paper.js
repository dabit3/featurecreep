import { LONG, SHORT, crease, lerp } from './route.js';
import { streets } from './models.js';

export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas;
}

function gradient(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  return g;
}

function score(c, x, height, mountain) {
  const stops = mountain ? [
    [0, '#fff5cc00'], [0.44, '#fff6cf42'], [0.482, '#fffadc8c'], [0.50, '#fff4dabc'],
    [0.51, '#683d1461'], [0.535, '#59301441'], [1, '#603b1400'],
  ] : [
    [0, '#56341000'], [0.46, '#4b1b1549'], [0.486, '#36161172'], [0.5, '#50270f6b'],
    [0.52, '#fff1c779'], [0.58, '#fff3ce3b'], [1, '#fff8ea00'],
  ];
  c.fillStyle = gradient(c, x - 62, 0, x + 62, 0, stops);
  c.fillRect(x - 62, 0, 124, height);
  c.strokeStyle = '#fff6d178';
  c.lineWidth = 1.4;
  c.setLineDash([2, 5, 1, 3, 13, 4, 2, 10]);
  c.beginPath();
  c.moveTo(x, 0);
  c.lineTo(x - 0.8, height);
  c.stroke();
  c.setLineDash([]);
}

function ruledBorder(c, back) {
  c.strokeStyle = back ? '#e6bd69c4' : '#492a1cb0';
  for (const inset of [10, 14]) {
    c.lineWidth = inset === 10 ? 2 : 1;
    c.strokeRect(inset, inset, LONG - 2 * inset, SHORT - 2 * inset);
  }
  c.lineWidth = 0.8;
  c.beginPath();
  for (let i = 25; i < LONG - 20; i += 10) {
    const length = (i - 25) % 50 ? 3 : 7;
    c.moveTo(i, 14);
    c.lineTo(i, 14 + length);
    c.moveTo(i, SHORT - 14);
    c.lineTo(i, SHORT - 14 - length);
  }
  c.stroke();
}

function sleepers(c, route, start, end) {
  for (let d = start; d < end; d += 12) {
    const p = route.at(d);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    c.fillStyle = '#281810';
    c.fillRect(-3.5, -17, 7.5, 35);
    c.fillStyle = '#7b4725';
    c.fillRect(-3, -17, 6, 33);
    c.fillStyle = '#c89054';
    c.fillRect(-3, -17, 1, 32);
    c.fillRect(-3, -17, 6, 1.5);
    c.fillStyle = '#291815';
    c.fillRect(-1.5, -14, 3, 3);
    c.fillRect(-1.5, 11, 3, 3);
    c.restore();
  }
}

function line(c, rail, width, style) {
  c.strokeStyle = style;
  c.lineWidth = width;
  c.stroke(rail);
}

function rails(c, route, back) {
  const start = back ? route.seam - 1 : -192;
  const end = back ? route.length + 84 : route.seam;
  const path = offset => {
    const rail = new Path2D();
    for (let d = start; d < end + 3; d += 3) {
      const p = route.at(Math.min(end, d));
      rail.lineTo(p.x - Math.sin(p.angle) * offset, p.y + Math.cos(p.angle) * offset);
    }
    return rail;
  };
  const track = path(0);
  c.lineJoin = 'round';
  c.save();
  c.translate(3, 5);
  line(c, track, 40, '#2d140e28');
  line(c, track, 32, '#25100d40');
  c.restore();
  line(c, track, 39, back ? '#eb9a42' : '#a53316');
  line(c, track, 35, back ? '#72401c' : '#ffde97');
  line(c, track, 31, '#35231c');
  sleepers(c, route, start, end);
  const steel = gradient(c, 100, 100, 550, 478, [
    [0, '#daa666'], [.31, '#fff8d9'], [.62, '#d49c56'], [.82, '#fff6da'], [1, '#ffc872'],
  ]);
  for (const offset of [-8.4, 8.4]) {
    const edge = path(offset);
    line(c, edge, 6.6, '#110e0c');
    line(c, edge, 4.8, '#986034');
    c.save();
    c.translate(-0.45, -1.1);
    line(c, edge, 3.3, steel);
    c.restore();
  }
}

function mirror(c, fold) {
  const { nx, ny, x, y } = fold;
  const shift = 2 * (nx * x + ny * y);
  c.transform(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny,
    shift * nx, shift * ny);
}

function print(c, art, route, stop, back, portrait) {
  c.fillStyle = back ? '#102c31' : '#f6d69f';
  c.fillRect(0, 0, LONG, SHORT);
  c.save();
  c.translate(LONG / 2, SHORT / 2);
  c.scale(stop.west !== back ? -1 : 1, 1);
  if (portrait) c.rotate(-Math.PI / 2);
  const w = portrait ? SHORT : LONG, h = portrait ? LONG : SHORT;
  const plate = back ? art.blue : art.city;
  const sw = plate.width * (portrait ? SHORT / LONG * 0.8 : 1);
  const sx = (plate.width - sw) * (stop.building - 1) / 2;
  c.drawImage(plate, sx, 0, sw, plate.height, 0.5 - w / 2 + 15, 0.5 - h / 2 + 15, w - 31, h - 31);
  c.restore();
  ruledBorder(c, back);
  c.fillStyle = gradient(c, 0, 0, LONG, SHORT, [
    [0, '#ffdf9c3b'], [0.4, '#ffb24a0d'], [0.77, '#300b090c'], [1, '#1e100641'],
  ]);
  c.fillRect(0, 0, LONG, SHORT);
  for (let i = 1; i <= 4; i++) score(c, i * LONG / 5, SHORT, (i % 2 === 0) === back);
  c.save();
  c.translate(LONG, 0);
  c.rotate(Math.PI / 2);
  score(c, SHORT / 2, LONG, !back);
  c.restore();

  // Print in material space with the inverse of the intended fold. Moving
  // the sheet subsequently moves the rails, rather than painting over it.
  if (back) mirror(c, crease(stop.tab, stop.join));
  rails(c, route, back);
  if (!back) streets(c, art, stop, portrait);
}

const corners = [{ x: 0, y: 0 }, { x: LONG, y: 0 }, { x: LONG, y: SHORT }, { x: 0, y: SHORT }];
function outline() {
  const points = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    for (let j = 0; j < 80; j++) {
      const p = lerp(a, b, j / 80);
      const scallop = (i % 2 ? 2.5 : 4) * Math.sin(j * Math.PI / (i % 2 ? 40 : 16));
      p[i % 2 ? 'x' : 'y'] += scallop + 0.5 * Math.sin(19 * j);
      points.push(p);
    }
  }
  return points;
}
const edge = outline();
// Reflection swaps winding. Keep both paths positive so their overlap is
// still part of the sheet when clipping the braking pleat.
const reverseEdge = [...edge].reverse();

function part(fold, back) {
  const path = new Path2D();
  const points = back ? reverseEdge : edge;
  let a = points.at(-1), da = fold.depth(a);
  for (const b of points) {
    const db = fold.depth(b);
    if ((da < 0) !== (db < 0)) {
      const p = lerp(a, b, da / (da - db));
      path.lineTo(p.x, p.y);
    }
    if ((db > 0) === back) {
      const p = back ? fold.reflect(b) : b;
      path.lineTo(p.x, p.y);
    }
    a = b;
    da = db;
  }
  path.closePath();
  return path;
}

function cast(c, path, radius, scale, outward) {
  c.save();
  c.fillStyle = '#39220f';
  c.shadowColor = '#120806ad';
  c.shadowBlur = (6 + radius * 0.85) * scale;
  c.shadowOffsetX = (4 + radius * 0.31) * scale;
  c.shadowOffsetY = (7 + radius * 0.52) * scale;
  c.fill(path);
  c.restore();
  c.save();
  c.translate(0, outward ? 3 : 2);
  line(c, path, 3.8, '#624126');
  line(c, path, 1.8, '#e5ba7d');
  c.restore();
}

function strip(c, fold, x, width) {
  c.translate(fold.x, fold.y);
  c.rotate(fold.angle);
  c.beginPath();
  c.rect(x, -1800, width, 3600);
  c.clip();
}

function flat(c, page, fold) {
  c.rotate(-fold.angle);
  c.translate(-fold.x, -fold.y);
  mirror(c, fold);
  c.drawImage(page, 0, 0, LONG, SHORT);
}

// Across the curved spine an arc of length r*theta projects to r*sin(theta).
// Compress narrow strips towards the silhouette; keep the rest of the map rigid.
function curl(c, page, fold, radius, scale) {
  const tangent = -radius * Math.PI / 2;
  const count = Math.max(2, Math.ceil(radius * Math.min(scale / 3, 0.46)));
  c.save();
  strip(c, fold, -1800, 1800 + tangent + 0.6);
  flat(c, page, fold);
  c.restore();
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI / (2 * count);
    const b = (i + 1) * Math.PI / (2 * count);
    const x = tangent + radius * Math.sin(a);
    const w = radius * (Math.sin(b) - Math.sin(a));
    c.save();
    strip(c, fold, x - 0.45, w + 0.9);
    c.translate(x, 0);
    c.scale(w / (radius * (b - a)), 1);
    c.translate(-tangent - radius * a, 0);
    flat(c, page, fold);
    c.restore();
  }
  c.save();
  c.translate(fold.x, fold.y);
  c.rotate(fold.angle);
  c.fillStyle = gradient(c, -radius * 3, 0, 0, 0, [
    [0, '#ffefb400'], [0.35, '#fff7c726'], [0.55, '#ffebb634'],
    [0.64, '#77491715'], [0.75, '#180e0b86'], [0.8, '#170b09c7'], [0.82, '#170d0b80'], [1, '#170d0b00'],
  ]);
  c.fillRect(-radius * 3, -1700, radius * 3, 3400);
  c.restore();
}

export class Paper {
  constructor(art, route, stop, scale, portrait) {
    this.pages = [false, true].map(back => {
      const page = surface(LONG * scale, SHORT * scale);
      const c = page.getContext('2d');
      c.scale(page.width / LONG, page.height / SHORT);
      print(c, art, route, stop, back, portrait);
      return page;
    });
  }

  draw(c, fold, radius, scale) {
    const front = part(fold, false), back = part(fold, true);
    cast(c, front, 6, scale, false);
    c.save();
    c.clip(front);
    c.drawImage(this.pages[0], 0, 0, LONG, SHORT);
    c.restore();
    cast(c, back, radius, scale, true);
    c.save();
    c.clip(back);
    curl(c, this.pages[1], fold, radius, scale);
    c.restore();
    line(c, back, 1.25, '#fff5d2ac');
    this.sheet = new Path2D(front);
    this.sheet.addPath(back);
  }

  brake(c, base, camera, p, pressure, reduced) {
    c.save();
    c.clip(this.sheet);
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    const width = 12 + pressure * 38;
    const span = 146 + pressure * 50;
    // Lift the joined apex of four triangles in screen space. Each outside
    // edge stays on the original sheet; sample the actual print underneath.
    const local = camera.translate(p.x, p.y).rotate(p.angle * 180 / Math.PI);
    const inv = local.inverse();
    const height = reduced ? 0 : 12 * pressure * Math.hypot(local.a, local.b);
    const { x, y } = inv.transformPoint({ x: 0, y: -height, w: 0 });
    for (const sign of [-1, 1]) {
      const side = sign * width;
      const lit = sign * (local.a + local.b) < 0;
      const tint = lit ? '#fff3bf' : '#2c0d04';
      for (const end of [-span, span]) {
        const face = new Path2D();
        face.moveTo(side, 0);
        face.lineTo(0, end);
        face.lineTo(x, y);
        face.closePath();
        c.save();
        c.clip(face);
        if (height) {
          c.transform(1 - x / side, -y / side, -x / end, 1 - y / end, x, y);
          c.transform(inv.a, inv.b, inv.c, inv.d, inv.e, inv.f);
          c.drawImage(base, 0, 0);
        }
        c.restore();
        // Light falls off perpendicular to the ridge on this face.
        const dy = end - y;
        const t = ((side - x) * dy - x * y) / (dy * dy + x * x);
        c.fillStyle = gradient(c, x, y, x + dy * t, y + x * t, [
          [0, lit ? '#fff8d7' : '#341202'], [.045, tint + '92'], [.5, tint + '3a'], [1, tint + '00'],
        ]);
        c.fill(face);
      }
    }
    c.restore();
  }
}
