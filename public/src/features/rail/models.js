import { clamp, distance, lerp, mix, smooth } from './route.js';

const circle = Math.PI * 2;
function disk(c, x, y, r, fill, edge, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, circle);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { c.lineWidth = width; c.strokeStyle = edge; c.stroke(); }
}

function glow(c, x, y, size, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, size);
  g.addColorStop(0, color);
  g.addColorStop(1, '#ffc75e00');
  c.fillStyle = g;
  c.fillRect(x - size, y - size, size * 2, size * 2);
}

// Buildings always stand upright even on a westbound or portrait map.
function upright(c, point) {
  const m = c.getTransform(), p = m.transformPoint(point);
  const scale = Math.hypot(m.a, m.b);
  c.setTransform(scale, 0, 0, scale, p.x, p.y);
}

function shadow(c, size) {
  c.shadowColor = '#160c08a6';
  c.shadowBlur = size * Math.hypot(c.getTransform().a, c.getTransform().b);
  c.shadowOffsetX = c.shadowBlur * .6;
  c.shadowOffsetY = c.shadowBlur * .95;
}

function brass(c, r) {
  const g = c.createLinearGradient(-r, -r, r * .7, r);
  for (const [t, color] of [[0, '#bc742e'], [.3, '#fff5af'], [.55, '#cb8439'], [.81, '#ffe6a0'], [1, '#ac5c20']]) {
    g.addColorStop(t, color);
  }
  return g;
}

// Bake the four fixed miniatures and their contact shadows into the front
// once per stop, counter-rotated so they stand upright when the map turns.
export function streets(c, art, stop, portrait) {
  const flip = stop.west ? -1 : 1;
  function miniature(index, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(flip, 1);
    if (portrait) c.rotate(-Math.PI / 2);
    shadow(c, 11);
    c.shadowOffsetX = c.shadowBlur * flip * (portrait ? .95 : .6);
    c.shadowOffsetY = c.shadowBlur * (portrait ? -.6 : .95);
    c.drawImage(art.streets, index % 3 * 256, Math.floor(index / 3) * 256, 256, 256,
      -size / 2, -size * .67, size, size);
    c.restore();
  }
  const i = stop.building - 1;
  miniature(i, 104, 113, 147);
  miniature(3, 270, 132, 100);
  miniature(3, 105, 585, 112);
  miniature(4 + i % 2, 252, 589, 140);
}

export function foldGuide(c, s, pulse, scale) {
  const a = s.stop.join, b = s.pin;
  const length = distance(a, b);
  const r = clamp(22 / scale, 37, 55);
  c.save();
  c.translate(a.x, a.y);
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  if (length > 2.7 * r) {
    c.save();
    c.lineCap = 'round';
    c.setLineDash([9, 14]);
    c.lineDashOffset = pulse * 23;
    c.beginPath();
    c.moveTo(r * 1.6, 0);
    c.lineTo(length - r, 0);
    c.strokeStyle = '#451d12ce';
    c.lineWidth = 8;
    c.stroke();
    c.strokeStyle = '#fff1c1';
    c.lineWidth = 4;
    c.stroke();
    c.restore();
    c.fillStyle = '#4b2315';
    c.beginPath();
    c.moveTo(r * 1.06, 0);
    c.lineTo(r * 1.7, -r * .42);
    c.lineTo(r * 1.7, r * .42);
    c.fill();
  }
  const metal = brass(c, r);
  disk(c, 0, 0, r, '#ffe29b4d', '#471911', 14);
  disk(c, 0, 0, r, null, s.aligned ? '#adffac' : metal, 8);
  disk(c, 0, 0, r * .65, null, '#733818', 2.5);
  disk(c, 0, 0, r * (1.2 + pulse * .3), null, '#fff7d0ba', 3);
  if (!s.aligned) {
    c.translate(length, 0);
    c.save();
    shadow(c, 9);
    disk(c, 0, 2, r, '#691c0f', '#4c210c', 4);
    c.restore();
    const red = c.createLinearGradient(0, -r, 0, r);
    red.addColorStop(0, '#fe7042');
    red.addColorStop(.42, '#da301c');
    red.addColorStop(1, '#99150c');
    disk(c, 0, -2, r - 1, red, brass(c, r), 5);
    disk(c, 0, -2, r - 8, null, '#ffc68d8c', 1.6);
    c.scale(r / 40, r / 40);
    c.lineWidth = 5;
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#fff6c3';
    c.beginPath();
    for (const dx of [-4, 11]) {
      c.moveTo(dx + 4, -16);
      c.lineTo(dx - 10, -2);
      c.lineTo(dx + 4, 12);
    }
    c.stroke();
  }
  c.restore();
}

export function destination(c, art, stop, fold, target, portrait) {
  const printed = target.reflect(stop.end);
  const up = smooth(clamp((fold.depth(printed) - 17) / 78, 0, 1));
  if (!up) return;
  const end = fold.reflect(printed);
  c.save();
  upright(c, end);
  const side = stop.west ? -1 : 1;
  if (portrait) c.translate(stop.end.y > stop.join.y ? -91 : 91, 44 * side * up);
  else c.translate(58 * side * up, -19);
  c.scale(1, up);
  c.globalAlpha *= up;
  glow(c, 0, -40, 135, '#ffc24e90');
  shadow(c, 14);
  const image = art['station' + stop.building];
  c.drawImage(image, -103, -143, 206, image.height * 206 / image.width);
  c.restore();
}

export function lamp(c, stop, ready, unload) {
  c.save();
  const side = stop.end.y > stop.join.y ? 1 : -1;
  upright(c, { x: stop.join.x + 27, y: stop.join.y - side * 78 });
  shadow(c, 7);
  const metal = brass(c, 20);
  disk(c, 0, 17, 20, '#251b12', metal, 3);
  c.fillStyle = metal;
  c.fillRect(-5, -28, 10, 50);
  disk(c, 0, -24, 27, '#182428', metal, 4);
  c.shadowColor = 'transparent';
  const color = ready ? '#36ff92' : unload ? '#fff2cb' : '#ffb129';
  glow(c, 0, -24, 95, color + 'bb');
  disk(c, 0, -24, 18, color, '#2b1c18', 2);
  disk(c, -3, -29, 9, '#ffffebba');
  c.restore();
}

export function icing(c, art, s, route, reduce) {
  const origin = { x: 420, y: s.stop.join.y > 340 ? 124 : 560 };
  const age = s.iced ? s.elapsed - s.spill : 0;
  const t = s.iced ? (reduce ? 1 : clamp(age * 2.2, 0, 1)) : 0;
  const d = route.seam - 51;
  const hit = route.at(d);
  const cake = lerp(origin, { x: hit.x - 37, y: hit.y + (origin.y < 340 ? -52 : 52) }, t);
  if (t === 1) {
    c.save();
    const flight = reduce ? 1 : clamp((age - .45) * 2.5, 0, 1);
    const cream = c.createRadialGradient(-.25, -.4, 0, 0, 0, 1);
    cream.addColorStop(0, '#fff4d7');
    cream.addColorStop(.45, '#ffa7ba');
    cream.addColorStop(.86, '#ee7395');
    cream.addColorStop(1, '#b13d56');
    for (let i = -7; i <= 15; i++) {
      const p = route.at(d + i * 7);
      const r = (14 + 6 * Math.sin(i * 18)) * clamp(1 + flight * 3 - Math.abs(i) / 5, 0, 1);
      if (!r) continue;
      c.save();
      c.translate(p.x + 9 * Math.sin(i * 8), p.y + 11 * Math.sin(i * 5));
      c.scale(r, r);
      disk(c, 0, .18, 1.03, '#60122c8f');
      disk(c, 0, 0, 1, cream);
      disk(c, -.35, -.49, .16, '#fff7d5bb');
      c.restore();
    }
    for (let i = 1; i <= 48; i++) {
      const a = i * 2.4, r = flight * (50 + (i * 41 % 93));
      const x = hit.x + Math.cos(a) * r;
      const y = hit.y + Math.sin(a) * r * .68 - 70 * Math.sin(flight * Math.PI);
      const radius = 2 + i % 6;
      disk(c, x, y + 1.7, radius + .8, '#5e0a22a3');
      disk(c, x, y, radius, ['#fff3c9', '#fa8876', '#fda6bd'][i % 3]);
      disk(c, x - radius * .3, y - radius * .42, radius * .28, '#fff6dfda');
    }
    c.restore();
  }
  c.save();
  upright(c, cake);
  c.translate(0, -106 * Math.sin(t * Math.PI));
  if (!reduce) c.rotate(t * Math.PI * 2);
  if (t === 0) glow(c, 0, -54, 77, '#fff3ae9d');
  shadow(c, 11 + Math.sin(t * Math.PI) * 34);
  c.drawImage(art.cake, t === 1 ? 320 : 0, 0, 320, 320, -62, -66, 124, 124);
  c.restore();
}

function car(c, image, p, length, headlight) {
  c.save();
  const m = c.getTransform();
  const a = Math.atan2(m.b * Math.cos(p.angle) + m.d * Math.sin(p.angle),
    m.a * Math.cos(p.angle) + m.c * Math.sin(p.angle));
  upright(c, p);
  const nearest = Math.round(a * 64 / circle);
  const frame = (nearest + 64) % 64;
  const tile = image.width / 8;
  const size = length * 192 / 150;
  if (headlight) {
    c.save();
    c.translate(0, -size * .068);
    c.rotate(a);
    c.translate(size * (.375 - .03 * Math.abs(Math.sin(a))), 0);
    const beam = c.createLinearGradient(0, 0, 140, 0);
    beam.addColorStop(0, '#fffbc1bf');
    beam.addColorStop(1, '#ffd66700');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(140, -49);
    c.lineTo(140, 49);
    c.lineTo(0, 8);
    c.fill();
    glow(c, 8, 0, 67, '#fff6adb3');
    c.restore();
  }
  c.rotate(a - nearest * circle / 64);
  c.drawImage(image, frame % 8 * tile, Math.floor(frame / 8) * tile, tile, tile,
    -size / 2, -size / 2, size, size);
  c.restore();
}

export function train(c, art, route, s, reduced) {
  const dist = s.progress * route.length;
  // Set the body on its two bogies, not the tangent at its midpoint.
  function bogies(at) {
    const rear = route.at(at - 33), front = route.at(at + 33);
    return { ...lerp(rear, front, .5), angle: Math.atan2(front.y - rear.y, front.x - rear.x) };
  }
  const engine = bogies(dist);
  const coach = bogies(dist - 96);
  c.save();
  c.lineWidth = 9;
  c.strokeStyle = '#281507';
  c.beginPath();
  c.moveTo(engine.x, engine.y);
  c.lineTo(coach.x, coach.y);
  c.stroke();
  if (!reduced && s.speed > 0) c.translate(0, Math.sin(dist * .52) * .65);
  car(c, art.coach, coach, 95, false);
  car(c, art.engine, engine, 95, true);
  c.restore();
}

export function passengers(c, route, s, portrait, reduced) {
  const pos = route.at(route.length * s.progress);
  const direction = s.stop.end.y > s.stop.join.y ? -1 : 1;
  const side = s.stop.west ? -1 : 1;
  const m = c.getTransform();
  const gap = m.transformPoint({ x: s.stop.end.x - pos.x, y: s.stop.end.y - pos.y, w: 0 });
  const scale = Math.hypot(m.a, m.b);
  c.save();
  upright(c, pos);
  for (let i = 0; i < s.stop.passengers; i++) {
    const t = reduced ? 1 : smooth(clamp((s.age - i * .19) * 1.05, 0, 1));
    if (!t) continue;
    const x = mix(0, gap.x / scale + (portrait ? direction * 90 : side * (32 + i * 24)), t);
    const y = mix(0, gap.y / scale + (portrait ? side * (i * 23 + 18) : -34), t);
    c.save();
    c.translate(x, y);
    c.fillStyle = '#20150f64';
    c.beginPath();
    c.ellipse(4, 8, 10, 5, 0, 0, circle);
    c.fill();
    const step = Math.sin(t * Math.PI * 6);
    disk(c, -4, 6 + 3 * step, 4, '#41241e');
    disk(c, 4, 6 - 3 * step, 4, '#41241e');
    c.translate(0, -Math.abs(step) * 3);
    disk(c, 0, -3, 10, ['#d43e1a', '#e29a29', '#127166'][i], '#452013', 2);
    disk(c, -4, -5, 4, '#ffee926e');
    disk(c, 0, -13, 7, '#fcc17b', '#241816', 1.5);
    disk(c, 0, -17, 7.5, ['#502e1a', '#79330f', '#2e2429'][i]);
    disk(c, -2, -20, 3, '#ffd07f54');
    c.restore();
  }
  c.restore();
}
