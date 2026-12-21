import { clamp, flightTime, halfField, mix, randomSource } from './crossing.js';
import { sow } from './wheat.js';

const tau = Math.PI * 2;

export async function loadArt() {
  const art = {};
  const names = ['grain', 'sheaf', 'foam', 'coast', 'haven', 'shoal', 'mother', 'calf', 'breach', 'breaker',
    'wall', 'barn', 'silo', 'fence', 'scarecrow', 'rocks', 'hedge'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function project(w, h, dpr, c) {
  const portrait = w < h;
  const unit = Math.min(h * .0165, w / (portrait ? 99 : 118));
  const level = portrait ? .47 : .54;
  const camera = c.mother + 21 * clamp(1 - c.remaining / 32, 0, 1) ** 2;
  const scale = z => clamp(1 - (z - camera) * .008, .36, 1.45);
  return {
    w, h, dpr, camera, unit, scale,
    x: (x, z) => w / 2 + x * unit * scale(z),
    y(z) {
      const dz = (z - camera) / 44;
      if (dz < 0) return h * (level - dz * (portrait ? .36 : .43));
      return h * (.205 + (level - .205) * Math.exp(-dz));
    },
  };
}

function oval(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, 0, 0, tau);
  ctx.fill();
}

function shadow(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const shade = ctx.createRadialGradient(0, 0, .1, 0, 0, 1);
  shade.addColorStop(0, '#271212cc');
  shade.addColorStop(.65, '#3a1a1155');
  shade.addColorStop(1, '#48240900');
  oval(ctx, 0, 0, 1, 1, shade);
  ctx.restore();
}

function shore(ctx, view, c, art, time) {
  const { w, h } = view;
  const { length, sea } = c.field;
  const y = view.y(length);
  const image = art[sea];
  const height = Math.max(y + h * .048, w * image.height / image.width);
  const width = height * image.width / image.height;
  const horizon = sea === 'shoal' ? .24 : sea === 'haven' ? .45 : .28;
  const top = clamp(y * .31 - horizon * height, y + h * .042 - height, 0);
  ctx.drawImage(image, (w - width) * .5, top, width, height);

  // Low sunlight catches the caps of the swells.
  const rng = randomSource(c.field.seed);
  ctx.fillStyle = '#fffad0';
  const sun = sea === 'shoal' ? .25 : sea === 'coast' ? .68 : .22;
  for (let i = 0; i < 460; i++) {
    const x = rng(), depth = rng();
    const glint = Math.max(0, Math.sin(3.4 * time + depth * 64 + x * 24));
    if (!glint) continue;
    const light = 1 - Math.min(1, Math.abs(x - sun) * 4.5);
    ctx.globalAlpha = glint ** 4 * (.23 + light * .73);
    ctx.fillRect(x * w, y * (.52 + depth * .5) + Math.sin(time + 47 * depth) * 2,
      (1 + depth * 6) * glint, 1 + depth * 1.3);
  }
  ctx.globalAlpha = 1;
  for (let n = 0; n < 5; n++) {
    const x = ((time * (6 + n) + w * .37 + n * 28) % (w + 100)) - 50;
    const py = y * (.41 - .08 * Math.sin(n)) + 4 * Math.sin(n * 3 + .7 * time);
    const span = clamp(w * .006, 3, 9) * (.5 + n * .15);
    const flap = Math.sin(4 * time + n) * span * .4;
    ctx.strokeStyle = '#342724aa';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x - span, py - flap);
    ctx.quadraticCurveTo(x - span * .45, py - 3, x, py);
    ctx.quadraticCurveTo(x + span * .45, py - 3, x + span, py - flap);
    ctx.stroke();
  }

  const edge = x => y + h * (.006 * Math.sin(x * .025 + c.field.seed) + .009 * Math.cos(x * .013));
  for (let i = 0; i < 3; i++) {
    const push = (time * .19 + i / 3) % 1;
    const depth = h * (.027 + push * .062);
    const x = -w * (.28 * i + .13 * push);
    ctx.globalAlpha = .72 * Math.sin(push * Math.PI) ** 2;
    ctx.drawImage(art.foam, x, y - (1 - push) * h * .081 - depth * .28, w * 1.75, depth);
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x < w + 10; x += 6) ctx.lineTo(x, edge(x));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.clip();
}

function beach(ctx, view, c, art, time) {
  const { length, inlet, opening } = c.field;
  const z = length, y = view.y(z), size = view.scale(z) * view.unit;
  const rng = randomSource(c.field.seed);
  for (const side of [-1, 1]) {
    const x = view.x(inlet + side * opening * .5, z);
    for (let i = 0; i < 93; i += 6) {
      const w = size * (9 + rng() * 11), h = w * (.25 + rng() * .26);
      const px = x + side * (i * size + w * .5);
      const py = y + size * (rng() * 2 + 1);
      shadow(ctx, px, py, w * .7, h * .4);
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(rng() > .5 ? -1 : 1, 1);
      ctx.drawImage(art.rocks, -w / 2, -h, w, h);
      ctx.restore();
    }
    const flag = Math.max(16, size * 7.8);
    const lift = flag * .08 * Math.sin(time * 5 + side);
    ctx.lineWidth = Math.max(1.5, flag * .04);
    ctx.strokeStyle = '#532e15';
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y - flag);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - flag);
    ctx.quadraticCurveTo(x + side * flag * .29, y - flag + lift, x + side * flag * .57, y - flag * .89 - lift);
    ctx.quadraticCurveTo(x + side * flag * .19, y - flag * .72 + lift, x, y - flag * .65);
    ctx.closePath();
    const silk = ctx.createLinearGradient(x, y, x + side * flag * .57, y);
    silk.addColorStop(0, '#b91c09');
    silk.addColorStop(.38, '#ff5332');
    silk.addColorStop(.71, '#c72512');
    silk.addColorStop(1, '#ff6744');
    ctx.fillStyle = silk;
    ctx.strokeStyle = '#fff8c5';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
  }
}

function margins(ctx, view, c) {
  const { h, unit } = view;
  const first = Math.min(c.field.length, Math.round(view.camera + 90));
  for (const side of [-1, 1]) {
    const x = z => view.x(side * halfField, z);
    ctx.beginPath();
    for (let z = first; z > view.camera - 84; z--) ctx.lineTo(x(z), view.y(z));
    ctx.lineWidth = Math.max(2, unit * .55);
    ctx.strokeStyle = '#9854207d';
    ctx.stroke();
    for (let z = Math.floor(first / 9) * 9; z > view.camera - 84; z -= 9) {
      const y = view.y(z);
      if (y > 1.1 * h) break;
      const k = unit * view.scale(z);
      ctx.fillStyle = '#694420';
      ctx.fillRect(x(z) - k * .3, y - 2 * k, .6 * k, k * 2.5);
      ctx.fillStyle = '#fff3ba';
      ctx.fillRect(x(z) - k * .3, y - 2.1 * k, .6 * k, k * .7);
    }
  }
}

function obstacles(ctx, view, c, art) {
  const { rows } = c.field;
  for (let i = rows.length - 1; i >= 0; i--) {
    const { z, items } = rows[i];
    const y = view.y(z);
    if (y > view.h * 1.34 || z - c.mother > 119) continue;
    ctx.globalAlpha = clamp((119 - z + c.mother) / 30, 0, 1);
    const unit = view.unit * view.scale(z);
    for (const { x, width, kind } of items) {
      const px = view.x(x, z);
      const image = art[kind];
      const w = width * unit;
      const h = w * image.height / image.width;
      shadow(ctx, px - w * .09, y + h * .06, w * .79, h * .33);
      ctx.save();
      ctx.translate(px, y + unit);
      ctx.transform(1, 0, .54, -.39, 0, 0);
      ctx.globalAlpha *= .28;
      ctx.drawImage(image, -w * .5, -h, w, h);
      ctx.restore();
      ctx.drawImage(image, px - w * .5, y - h + unit, w, h);
    }
  }
  ctx.globalAlpha = 1;
}

function swim(ctx, view, c, image, calf, t) {
  const z = calf ? c.calf : c.mother;
  const x = view.x(c.x(z), z), y = view.y(z);
  const scale = view.scale(z);
  const size = clamp(view.unit * 16, view.h * .126, view.h * .185) * scale * (calf ? .6 : 1);
  const wobble = t * (calf ? 4.8 : 3.3) + (calf ? 2 : 0);
  const rise = Math.cos(wobble);
  const h = size * (1 + rise * .024), w = h * image.width / image.height;
  const yaw = Math.atan((c.x(z + 3) - c.x(z - 3)) / 6) * 1.17;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(yaw + Math.sin(wobble) * .036);
  shadow(ctx, -w * .05, h * .05, w * .61, h * .62);
  if (calf && c.boost > 0) {
    ctx.strokeStyle = '#aefff5b0';
    ctx.lineWidth = Math.max(1, w * .065);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -h * .55);
      ctx.quadraticCurveTo(side * w * .62, 0, side * w * .51, h * .75);
      ctx.stroke();
    }
  }
  // Flex the flukes in horizontal slices, keeping the rostrum rigid.
  const count = 24;
  for (let i = 0; i < count; i++) {
    const f = i / count;
    const bend = Math.max(0, f - .48) ** 2 * .65 * Math.sin(wobble - f * 3);
    const span = w * (1 + Math.cos(wobble + f) * .052 * Math.sin(Math.PI * f));
    ctx.drawImage(image, 0, image.height * f, image.width, image.height / count,
      bend * w - span * .5, h * (f - .5), span, h / count + .7);
  }
  const rng = randomSource(28);
  for (let i = 0; i < 90; i++) {
    const age = (t * (.8 + rng() * .65) + rng()) % 1;
    const dx = (.07 + .35 * age + .09 * rng()) * (i % 2 ? 1 : -1);
    const dy = age * (.75 + .42 * rng()) - .43;
    ctx.globalAlpha = (1 - age ** 3) * (.45 + .46 * rng());
    ctx.fillStyle = i % 3 ? '#fff0ab' : '#ffb627';
    ctx.beginPath();
    ctx.ellipse(dx * w, dy * h - Math.sin(age * Math.PI) * h * .08,
      .7 + rng() * w * .012, .6 + rng() * h * .021, -dx * 2 + wobble * .03, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

function leap(ctx, view, c, art, calf, elapsed) {
  const { length } = c.field;
  const progress = clamp(elapsed / flightTime, 0, 1);
  const takeoff = view.x(c.x(length), length);
  const size = Math.min(view.w * .58, view.h * .44) * (calf ? .7 : 1);
  const dir = takeoff > view.w * .5 ? -1 : 1;
  const landing = view.w * (calf ? .41 : .59);
  const x = mix(takeoff, landing, progress);
  const y = mix(view.y(length), view.h * (calf ? .49 : .45), progress);
  const height = Math.sin(progress * Math.PI);
  const elapsedAfter = elapsed - flightTime;

  if (elapsedAfter < .26) {
    const angle = (progress - .5) * 1.84 + .44;
    shadow(ctx, x, y, size * .47, size * .064);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, view.w, y + size * .12);
    ctx.clip();
    ctx.translate(x, y - height * view.h * .18 + size * .66 * Math.max(0, elapsedAfter / .26));
    ctx.scale(-dir, 1);
    ctx.rotate(-angle);
    const w = size * (.4 + progress * .53 + height * .28);
    const h = w * art.breach.height / art.breach.width;
    ctx.drawImage(art.breach, -w * .5, -h * .5, w, h);
    ctx.restore();
  }
  if (elapsedAfter < -.045 || elapsedAfter > 3.9) return;
  const age = Math.max(0, elapsedAfter + .045);
  const fall = Math.max(0, 1 - age / 1.55);
  const splash = Math.sin(Math.min(1, age * 3.5) * Math.PI * .5);
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const r = (age + .05) * (i + 3) * size * .11;
    ctx.strokeStyle = '#fffbde';
    ctx.lineWidth = 2 + i * .35;
    ctx.globalAlpha = clamp(1 - age * .32, 0, .7) * .55;
    ctx.beginPath();
    ctx.ellipse(landing, y, r, r * .22, 0, 0, tau);
    ctx.stroke();
  }
  const h = size * .69 * splash * fall;
  const w = size * (splash * .95 + age * .48);
  ctx.globalAlpha = Math.sqrt(fall);
  ctx.drawImage(art.breaker, landing - w * .5, y - h * .85, w, h);
  const rng = randomSource(calf ? 33 : 29);
  for (let i = 0; i < 220; i++) {
    const dx = rng() - .5;
    const dy = age * (-.23 - rng() ** 2 * 1.23) + age * age * 1.3;
    if (dy > 0) continue;
    const r = .35 + rng() ** 2 * 1.8;
    oval(ctx, landing + dx * size * (.36 + 1.24 * age), y + dy * size, r, r * 1.4, '#fffae4');
  }
  ctx.restore();
}

function gusts(ctx, view, c, t) {
  if (c.tip >= c.field.length) return;
  const rng = randomSource(95);
  const origin = c.x(c.tip);
  const y = view.y(c.tip);
  const scale = view.scale(c.tip) * view.unit;
  const danger = c.threat;
  const color = danger ? '#ffe2bb' : '#fffcdb';
  const x = view.x(origin, c.tip);
  const target = Math.min(c.field.length, c.tip + 21);
  const aim = view.x(c.aim, target), py = view.y(target);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = c.bend > 0 ? '#cefffd' : color;
  for (let i = 0; i < 32; i++) {
    const u = (rng() + t * (.75 + rng() * .45)) % 1;
    const dx = (rng() - .5) * scale * 14;
    ctx.globalAlpha = c.power * (.15 + rng() * .79) * Math.sin(u * Math.PI);
    ctx.lineWidth = rng() * 2 + .5;
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const d = clamp(u + j * .038, 0, 1);
      const f = d * d * (3 - 2 * d);
      const sway = Math.sin(d * 6 + i + t * 2) * scale * .75;
      ctx.lineTo(mix(x, aim, f) + dx * (1 - d * .75) + sway,
        mix(y + scale * 2, py, d) - Math.sin(d * Math.PI) * 9);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = .9 * c.power;
  ctx.translate(aim, py);
  ctx.rotate(Math.atan2(aim - x, y - py) * .42);
  const s = Math.max(7, scale * 1.1);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * .85, s * .78);
  ctx.lineTo(0, s * .4);
  ctx.lineTo(-s * .85, s * .78);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.fillStyle = danger ? '#c03313' : '#00636b';
  ctx.strokeStyle = color;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function landscape(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const wheat = sow(art);
  let w, h, dpr;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2200000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return {
    resize,
    draw(c, time) {
      const view = project(w, h, dpr, c);
      ctx.save();
      shore(ctx, view, c, art, time);
      wheat(ctx, view, c, time);
      margins(ctx, view, c);
      ctx.restore();
      beach(ctx, view, c, art, time);
      obstacles(ctx, view, c, art);
      gusts(ctx, view, c, time);
      for (const i of [0, 1]) {
        const when = c.leaps[i];
        if (when === null || c.time < when) swim(ctx, view, c, i ? art.calf : art.mother, i, time);
        else leap(ctx, view, c, art, i, c.time - when);
      }
    },
  };
}
