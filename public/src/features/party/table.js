import { cakes, clamp, guests, incline, radians, rollDuration } from './cake.js';
import { plated, serveStart, strokeTime } from './party.js';

export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const mix = (a, b, t) => a + (b - a) * t;
const unit = x => clamp(x, 0, 1);
const ease = x => unit(x) ** 2 * (3 - 2 * unit(x));
const squash = .6, depth = .403;

export async function loadArt() {
  const names = ['stand', 'foot', 'plate', 'knife', 'rosette', 'blueberry', 'strawberry', 'raspberry', 'sponge',
    ...cakes.map(c => c.art), ...guests.flatMap(g => [0, 1, 2, 3].map(i => g.art + '-' + i))];
  const art = {};
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = artUrl(name);
    await img.decode();
    art[name] = img;
  }));
  return art;
}

function shadow(ctx, x, y, w, h, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const shade = ctx.createRadialGradient(0, 0, .25, 0, 0, 1);
  shade.addColorStop(0, 'rgba(77, 25, 2, ' + opacity + ')');
  shade.addColorStop(1, 'rgba(95, 34, 11, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function line(ctx, a, b, width, color) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function knife(ctx, img, x, y, angle, length) {
  const h = length * img.height / img.width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  shadow(ctx, length * .55, h * .25, length * .64, h * .7, .55);
  ctx.drawImage(img, 0, -h / 2, length, h);
  ctx.restore();
}

function bladeAngle(a, b) {
  const slope = Math.atan2(a.y - b.y, a.x - b.x);
  const across = slope + Math.PI / 2;
  return Math.sin(across) < -.1 ? across + Math.PI : across;
}

function topping(ctx, art, p) {
  const fruit = !!p.radius;
  const radius = p.radius || .121;
  const w = radius * (fruit ? 2.25 : 2.1);
  const img = art[p.kind], h = w * img.height / img.width;
  const lift = p.lift || 0;
  const y = p.y * squash;
  shadow(ctx, p.x + radius * .53 + lift, y + radius * .24, w, w * .52, .38);
  shadow(ctx, p.x, y + radius * .08, w * .59, w * .34, .62 / (1 + 10 * lift));
  ctx.save();
  ctx.translate(p.x, y - h * .22 - lift);
  ctx.rotate(p.spin ?? p.x * .15);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function toppings(ctx, art, icing, berries) {
  for (const p of [...icing, ...berries].sort((a, b) => a.y - b.y)) topping(ctx, art, p);
}

function seam(ctx, [a, b], progress) {
  const start = { x: a.x, y: a.y * squash };
  const end = { x: mix(a.x, b.x, progress), y: mix(a.y, b.y, progress) * squash };
  const normal = Math.atan2((b.y - a.y) * squash, b.x - a.x);
  const nudge = p => ({ x: p.x + .012 * Math.sin(normal), y: p.y - .012 * Math.cos(normal) });
  line(ctx, start, end, .037, '#ad595549');
  line(ctx, nudge(start), nudge(end), .011, '#fff8e4');
  line(ctx, start, end, .018, '#99453b');
  line(ctx, start, end, .009, '#53212f');
  for (const p of [a, b]) {
    if (p.y < 0 || Math.hypot(p.x, p.y) < .999 || (p === b && progress < 1)) continue;
    const top = { x: p.x, y: p.y * squash };
    const base = { x: p.x, y: top.y + depth };
    line(ctx, top, base, .032, '#6e1f2277');
    line(ctx, top, base, .013, '#59222c');
  }
}

function guide(ctx, p, art, radius) {
  const [a, b] = p.preview.seam.map(q => ({ x: q.x, y: q.y * squash }));
  const width = Math.max(.012, 2 / radius);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([width * 2.35, width * 1.9]);
  line(ctx, a, b, width * 2.15, '#6b232aca');
  line(ctx, a, b, width, '#fffbda');
  ctx.setLineDash([]);
  for (const point of [a, b]) {
    ctx.fillStyle = '#b91040';
    ctx.strokeStyle = '#fffae7';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.3 * width, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  if (p.adjusted) knife(ctx, art.knife, a.x, a.y, bladeAngle(a, b), 1.1);
  ctx.restore();
}

function tracks(ctx, path) {
  ctx.save();
  ctx.strokeStyle = '#802436ba';
  ctx.lineWidth = .014;
  ctx.lineCap = 'round';
  ctx.setLineDash([.003, .045]);
  for (let i = 0; i < path[0].length; i++) {
    const a = path[0][i], b = path.at(-1)[i];
    if (Math.hypot(a.x - b.x, a.y - b.y) < .05) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y * squash);
    for (let j = 5; j < path.length; j += 5) ctx.lineTo(path[j][i].x, path[j][i].y * squash);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y * squash, .029, 0, 2 * Math.PI);
    ctx.fillStyle = '#fffae9';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y * squash, .019, 0, 2 * Math.PI);
    ctx.fillStyle = '#982543';
    ctx.fill();
  }
  ctx.restore();
}

function arrow(ctx, { aim, adjusted }, radius) {
  const angle = radians(aim.degrees);
  const length = .52 + .034 * aim.power;
  ctx.save();
  ctx.rotate(Math.atan2(Math.sin(angle) * squash, Math.cos(angle)));
  if (adjusted) {
    ctx.scale(.74, .74);
    ctx.globalAlpha = .85;
  }
  ctx.translate(-length * .4, 0);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -.044);
  ctx.lineTo(length - .21, -.044);
  ctx.lineTo(length - .21, -.14);
  ctx.lineTo(length, 0);
  ctx.lineTo(length - .21, .14);
  ctx.lineTo(length - .21, .044);
  ctx.lineTo(0, .044);
  ctx.closePath();
  ctx.strokeStyle = '#701530a8';
  ctx.lineWidth = Math.max(.065, 6 / radius);
  ctx.stroke();
  ctx.strokeStyle = '#fffbe8';
  ctx.lineWidth *= .62;
  ctx.stroke();
  ctx.fillStyle = '#c31646';
  ctx.fill();
  ctx.restore();
}

function cake(ctx, p, art, radius) {
  const stroke = ease(p.stroke / strokeTime);
  ctx.drawImage(art[p.cake.art], -1.06, -.63, 2.12, 1.68);
  p.cuts.forEach((c, i) => seam(ctx, c.seam, i === p.cuts.length - 1 ? stroke : 1));
  if (p.tilting && p.adjusted && p.time < 0) tracks(ctx, p.forecast());
  toppings(ctx, art, p.cake.icing, p.berries);
  if (stroke < 1) {
    const [a, b] = p.cuts.at(-1).seam;
    knife(ctx, art.knife, mix(a.x, b.x, stroke), mix(a.y, b.y, stroke) * squash,
      bladeAngle(a, b) + .16 * (stroke - .5), 1.19);
  } else if (p.time < 0) {
    if (p.tilting) arrow(ctx, p, radius);
    else if (p.preview) guide(ctx, p, art, radius);
  }
}

// Turn the longest cut towards the guest so the jam and sponge show
// on the plate. Rotate the fruit in the cake plane, not in screen space.
function turnSlice(portion, t) {
  if (!t) return portion;
  const { slice } = portion;
  let angle = 0, longest = 0;
  slice.points.forEach((a, i) => {
    const b = slice.points[(i + 1) % slice.points.length];
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (length <= longest) return;
    longest = length;
    angle = Math.atan2(a.y - b.y, a.x - b.x);
  });
  const spin = (-angle + Math.sign(angle) * .41) * ease(t);
  const c = Math.cos(spin), s = Math.sin(spin);
  const rotate = p => ({ ...p, x: c * p.x - s * p.y, y: s * p.x + c * p.y });
  return {
    slice: { ...rotate(slice), points: slice.points.map(rotate) },
    icing: portion.icing.map(rotate), berries: portion.berries.map(rotate),
  };
}

// Project just the front-facing edges down to the base. A long edge is
// a fresh cut; map the sponge layers along the sloping face.
function piece(ctx, portion, img, art) {
  const { points } = portion.slice;
  const top = new Path2D();
  top.moveTo(points[0].x, points[0].y * squash);
  points.forEach(p => top.lineTo(p.x, p.y * squash));
  top.closePath();
  const side = new Path2D(top);
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a.x <= b.x) continue;
    side.moveTo(a.x, a.y * squash);
    side.lineTo(a.x, a.y * squash + depth);
    side.lineTo(b.x, b.y * squash + depth);
    side.lineTo(b.x, b.y * squash);
    side.closePath();
  }
  ctx.save();
  ctx.clip(side);
  ctx.drawImage(img, -1.06, -.63, 2.12, 1.68);
  ctx.restore();
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a.x <= b.x || Math.hypot(a.x - b.x, a.y - b.y) < .036) continue;
    ctx.save();
    ctx.transform(a.x - b.x, (a.y - b.y) * squash, 0, depth, b.x, b.y * squash);
    ctx.drawImage(art.sponge, 0, 0, 1, 1);
    ctx.fillStyle = '#6c2c172e';
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = '#fff1de';
    ctx.fillRect(0, 0, 1, .05);
    ctx.restore();
  }
  ctx.strokeStyle = '#8141428a';
  ctx.lineWidth = .012;
  ctx.stroke(top);
  toppings(ctx, art, portion.icing, portion.berries);
}

function serve(ctx, p, art, center, plates) {
  const flying = Math.floor(p.turn);
  const pieces = p.plan.turns.map(({ from, to, portion }, i) => {
    const t = unit((p.turn - i) / plated);
    const slice = portion.slice;
    const startX = center.x + slice.x * center.r, startY = center.y + (slice.y * squash + depth) * center.r;
    const giver = plates[from], target = plates[to];
    const pick = ease(t / .48), pass = ease((t - .4) / .6);
    const x = mix(mix(startX, giver.x, pick), target.x, pass);
    const y = mix(mix(startY, giver.y + giver.r * .75, pick), target.y + target.r * .14, pass);
    const r = mix(center.r, target.r * .79, pick);
    return { x, y, r, portion: turnSlice(portion, t), t, moving: i === flying && t < 1 };
  });
  pieces.sort((a, b) => a.moving - b.moving || a.y - b.y);
  for (const { x, y, r, portion, moving, t } of pieces) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    shadow(ctx, .05, .05, .95, .36, .47);
    const lift = Math.sin(Math.PI * t);
    ctx.translate(0, -.32 * lift);
    if (moving && lift > .05) {
      ctx.globalAlpha = Math.min(1, lift * 5);
      knife(ctx, art.knife, -.35, .02, .17, 1.82);
      ctx.globalAlpha = 1;
    }
    ctx.translate(-portion.slice.x, -portion.slice.y * squash - depth);
    piece(ctx, portion, art[p.cake.art], art);
    ctx.restore();
  }
}

function confetti(ctx, t, width, height) {
  const shades = ['#cb114e', '#ffa213', '#0b979a', '#ff699c', '#fff9c8'];
  for (let i = 1; i <= 90; i++) {
    const fall = (t * (.62 + (i % 7) * .065) - i % 3 * .08);
    const x = (i * .618 % 1 + Math.sin(t * 6 + i) * .04) * width;
    ctx.save();
    ctx.translate(x, fall * height);
    ctx.rotate(i + t * 8);
    ctx.fillStyle = shades[i % 5];
    ctx.fillRect(0, 0, Math.sin(t * 9 + i) * height * .009, height * .016);
    ctx.restore();
  }
}

export class Table {
  constructor(root, art) {
    this.art = art;
    this.root = root;
    this.canvas = root.querySelector('#pt-table');
    this.ctx = this.canvas.getContext('2d');
    this.field = root.querySelector('#pt-field');
  }

  resize() {
    const { width, height, left, top } = this.canvas.getBoundingClientRect();
    this.width = width;
    this.height = height;
    this.dpr = Math.min(2, window.devicePixelRatio, Math.sqrt(4800000 / (width * height)));
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    const rect = this.field.getBoundingClientRect();
    this.center = { x: rect.left - left + rect.width / 2, y: rect.top - top + rect.height / 2, r: rect.width / 2.24 };
    this.plates = [...this.root.querySelectorAll('.pt-guest')].map(el => {
      const box = el.getBoundingClientRect();
      const r = Math.min(box.width * .47, height * .13);
      return { x: box.left - left + box.width / 2, y: box.bottom - top + r * .56, r };
    });
    const mat = this.root.querySelector('#pt-setting').getBoundingClientRect();
    this.rest = { x: mat.left - left + mat.width * .39, y: mat.top - top + mat.height * .07, length: mat.height * .86 };
  }

  point(e) {
    const box = this.field.getBoundingClientRect();
    return { x: (e.clientX - box.left - box.width / 2) / this.center.r,
      y: (e.clientY - box.top - box.height / 2) / (squash * this.center.r) };
  }

  draw(p, celebration) {
    const { ctx, art, dpr, width, height, center, rest } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const reveal = ease((p.time - rollDuration) / (serveStart - rollDuration));
    const r = center.r * (1 - .25 * reveal);
    const x = center.x, y = center.y + center.r * .33 * reveal;
    if (rest.length && p.stroke >= strokeTime && (!p.adjusted || p.tilting) && (!p.dealing || p.done)) {
      knife(ctx, art.knife, rest.x, rest.y, 1.28, rest.length);
    }
    for (const plate of this.plates) {
      const u = plate.r * (.84 + .16 * reveal);
      shadow(ctx, plate.x + u * .09, plate.y + u * .12, u * 1.22, u * .72, .58);
      ctx.drawImage(art.plate, plate.x - u, plate.y - u * .55, u * 2, u * 1.1);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    shadow(ctx, .32, 1.17, 1.76, .43, .36);
    shadow(ctx, .07, 1.17, .68, .32, .7);
    ctx.drawImage(art.foot, -.51, .59, 1.02, .805);
    const tilt = incline(p.time) * radians(p.aim.power);
    const dx = Math.cos(radians(p.aim.degrees)), dy = Math.sin(radians(p.aim.degrees));
    ctx.translate(0, depth);
    ctx.transform(1, dx * tilt * .76, 0, 1 + dy * tilt, 0, 0);
    ctx.translate(0, -depth);
    ctx.drawImage(art.stand, -1.28, -.298, 2.56, 1.344);
    if (!p.dealing) {
      shadow(ctx, .045, .416, 1.15, .677, .81);
      cake(ctx, p, art, r);
    }
    ctx.restore();
    if (p.dealing) serve(ctx, p, art, { x, y, r }, this.plates);
    if (p.win && celebration < 2) confetti(ctx, celebration, width, height);
  }
}
