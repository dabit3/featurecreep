import { DANCE, SUN_LIMIT, TOSS, clamp, danceCenter, ease, landing, mix } from './routine.js';

const TAU = Math.PI * 2;
const DEPTH = .61;
const noise = i => ((Math.sin(i * 745.4 + 58) * 7901.9) % 1 + 1) % 1;

// Keep the same circular collision plane in both orientations. Only the
// projection onto the sand changes; the keyboard and pointer invert it.
export function projection(w, h) {
  const portrait = h > w;
  const r = portrait ? Math.min(w / 3.78, h / 7.35) : Math.min(w / 6.45, h / 4.52);
  const cx = w / 2;
  const cy = h * (portrait ? .532 : .613);
  const axes = (x, y) => portrait ? { x: y, y: x } : { x, y };
  return {
    w, h, r, portrait, axes,
    point({ x, y }) {
      const p = axes(x, y);
      return { x: cx + p.x * r, y: cy + p.y * DEPTH * r };
    },
    inverse(x, y) { return axes((x - cx) / r, (y - cy) / (DEPTH * r)); },
  };
}

async function artwork(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  await image.decode();
  return image;
}

function layer(w, h) {
  const surface = document.createElement('canvas');
  surface.width = Math.ceil(w);
  surface.height = Math.ceil(h);
  return surface.getContext('2d');
}

function tinted(source, color) {
  const ctx = layer(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, source.width, source.height);
  return ctx.canvas;
}

function ellipse(c, x, y, w, h, color) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function glint(c, x, y, size, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - size);
  c.quadraticCurveTo(x, y, x + size * .7, y);
  c.quadraticCurveTo(x, y, x, y + size);
  c.quadraticCurveTo(x, y, x - size * .7, y);
  c.quadraticCurveTo(x, y, x, y - size);
  c.fill();
}

// A feathered strip lets the surf advance over the wet sand without
// displacing the garlands and palm leaves on the sides.
function surf(plate, portrait) {
  const w = plate.width;
  const h = Math.ceil(plate.height * (portrait ? .25 : .376));
  const ctx = layer(w, h);
  ctx.drawImage(plate, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  const ends = ctx.createLinearGradient(0, 0, w, 0);
  for (const [u, a] of [[.09, 0], [.21, 1], [.78, 1], [.92, 0]]) {
    ends.addColorStop(u, a ? '#000' : '#0000');
  }
  ctx.fillStyle = ends;
  ctx.fillRect(0, 0, w, h);
  const edge = ctx.createLinearGradient(0, h * .94, 0, h);
  edge.addColorStop(0, '#000');
  edge.addColorStop(1, '#0000');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  return ctx.canvas;
}

function shoreline(c, art, { w, h, portrait }, t) {
  const beach = portrait ? art.strand : art.beach;
  const water = portrait ? art.tide : art.breakers;
  c.drawImage(beach, 0, 0, w, h);
  const depth = h * water.height / beach.height;
  const slices = portrait ? 48 : 96;
  for (let i = 0; i < slices; i++) {
    const x = i / slices;
    const swell = .048 * Math.sin(t * 1.64 + x * 6) + .019 * Math.sin(t * 2.3 - x * 16);
    c.drawImage(water, x * water.width, 0, water.width / slices, water.height,
      x * w, 0, w / slices + .4, depth * (1 + swell));
  }
  for (let i = 0; i < 115; i++) {
    const k = Math.max(0, Math.cos(i + t * (2 + noise(i) * 4))) ** 6;
    if (k < .1) continue;
    const x = w * (.16 + .71 * noise(i + 200));
    const y = depth * (.63 * noise(i + 93) + .018 * Math.sin(i + t));
    glint(c, x, y, (2 + 6 * noise(i)) * k, '#fffeedec');
  }
}

function petals(c, w, h, t, count, burst = false) {
  for (let i = 0; i < count; i++) {
    const seed = noise(20 + i);
    const fall = t * (.06 + seed * .13);
    const x = burst ? w * (.5 + (seed - .5) * 1.75 * t)
      : w * ((noise(i) + fall * .55) % 1) + 14 * Math.sin(i + t * 2);
    const y = burst ? h * (.53 - (.3 + noise(i) * 1.4) * t + t * t) :
      h * (((noise(i + 54) + fall) % 1) * 1.1 - .05);
    const size = (burst ? 9 : Math.min(11, w / 95)) * (.38 + seed);
    c.save();
    c.translate(x, y);
    c.rotate(t * (2 + seed) + i);
    c.scale(1, .64 * Math.cos(i + t * 3));
    c.fillStyle = ['#a50830', '#ff6579', '#e70843', '#fff3c8'][i % 4];
    c.beginPath();
    c.moveTo(-size, 0);
    c.bezierCurveTo(-size, -size, size * 1.7, -size * 2, size, 0);
    c.bezierCurveTo(size, size * 1.5, 0, size, -size, 0);
    c.fill();
    c.restore();
  }
}

function saucer(c, art, x, y, width, bank, deployment, t) {
  c.save();
  c.translate(x, y);
  c.rotate(bank);
  c.scale(width, width * .84);
  if (deployment > 0) {
    const reach = mix(.96, Math.sqrt(3), deployment);
    c.drawImage(art.sails, -reach / 2, -reach * 5 / 12, reach, reach * 5 / 6);
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      glint(c, reach * Math.cos(a) * .463, reach * Math.sin(a) * .31,
        deployment * .048 * (1 + Math.sin(i + t * 7)), '#fffacd');
    }
  }
  c.drawImage(art.ship, -.5, -5 / 12, 1, 5 / 6);
  glint(c, -.086, -.18, .055 + .025 * Math.sin(4 * t), '#fffbf4');
  c.restore();
}

function shadow(c, x, y, radius, sails) {
  c.save();
  c.translate(x, y);
  c.scale(radius, radius * DEPTH);
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1.06);
  shade.addColorStop(0, '#22204bb0');
  shade.addColorStop(.89, '#2b204a9a');
  shade.addColorStop(.966, '#33214283');
  shade.addColorStop(1, '#47284300');
  c.fillStyle = shade;
  c.fillRect(-1.1, -1.1, 2.2, 2.2);
  if (sails) {
    c.lineWidth = .014;
    c.strokeStyle = '#ffe99e';
    c.beginPath();
    c.arc(0, 0, 1, 0, TAU);
    c.stroke();
  }
  c.restore();
}

function dance(c, art, view, game, t) {
  const { r, point } = view;
  const dancers = game.guests.map(g => {
    const couple = g.id < 2;
    const sheet = couple ? art.couple : art.guests;
    const frame = Math.floor(t * 16 + g.id * 2.37) % 16;
    const row = couple ? g.id : (g.id * 5 + Math.floor(g.id / 6)) % 6;
    const sw = sheet.width / 16;
    const sh = sheet.height / (couple ? 2 : 6);
    const src = [frame * sw, row * sh, sw, sh];
    const size = r * (couple ? .352 : .272);
    const { x, y } = point(g);
    const lit = !g.shaded && !game.tossing;
    if (lit) {
      const intensity = g.heat / SUN_LIMIT;
      ellipse(c, x, y, size * .49, size * .22, intensity > .6 ? '#ff322bc4' : '#ffa024cd');
    }
    ellipse(c, x, y, size * .29, size * .095, '#4b1c3444');
    c.save();
    c.translate(x, y);
    c.transform(1, 0, .46, -.36, 0, 0);
    c.globalAlpha = lit ? .36 : .16;
    c.drawImage(couple ? art.pairSilhouette : art.silhouette, ...src,
      -size * .444, -size * .861, size * .889, size);
    c.restore();
    return { x, y, size, src, g, lit, sheet };
  });
  dancers.sort((a, b) => a.y - b.y);
  for (const { x, y, size, src, g, lit, sheet } of dancers) {
    const dest = [x - size * .444, y - size * .861, size * .889, size];
    c.drawImage(sheet, ...src, ...dest);
    if (lit) {
      c.globalAlpha = .26 + .34 * g.heat / SUN_LIMIT;
      c.drawImage(g.id < 2 ? art.pairGlow : art.glow, ...src, ...dest);
      c.globalAlpha = 1;
      if (g.heat > 1) glint(c, x, y - size * .94, r * .057, '#ff4e13');
    }
  }
}

function bouquet(c, art, view, game) {
  const { point, r, h } = view;
  const source = point(game.guests[0]);
  const end = point(landing);
  const age = game.time - DANCE;
  const u = clamp((age - .7) / (TOSS - .7), 0, 1);
  const size = r * (.36 + .34 * Math.sin(u * Math.PI));
  const x = mix(source.x, end.x, u);
  const ground = mix(source.y, end.y, u);
  const y = ground - (1 - u) * r * .35 - h * .31 * 4 * u * (1 - u);
  const gold = game.covers(landing) ? '#fefce0' : '#ffd03c';
  c.save();
  c.translate(end.x, end.y);
  c.scale(1, DEPTH);
  for (const ring of [.48, .58]) {
    c.beginPath();
    c.arc(0, 0, r * ring, 0, TAU);
    c.lineWidth = r * .065;
    c.strokeStyle = '#924627';
    c.stroke();
    c.lineWidth = r * .042;
    c.strokeStyle = gold;
    c.stroke();
  }
  c.restore();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + age;
    glint(c, end.x + Math.cos(a) * r * .54, end.y + Math.sin(a) * r * .54 * DEPTH, r * .12, '#fff5bf');
  }
  ellipse(c, x, ground, size * .38, size * .16, '#551b334d');
  c.save();
  c.translate(x, y);
  c.rotate(u * TAU * 1.8 - .5);
  c.drawImage(art.flowers, -size * .4, -size * .51, size * .8, size * 1.02);
  c.restore();
}

export async function scene(canvas, reduced) {
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas unavailable');
  const art = {};
  await Promise.all(['beach', 'strand', 'flowers', 'couple', 'guests', 'ship', 'sails'].map(async name => {
    art[name] = await artwork(name);
  }));
  art.tide = surf(art.strand, true);
  art.breakers = surf(art.beach, false);
  art.pairSilhouette = tinted(art.couple, '#290e2b');
  art.silhouette = tinted(art.guests, '#290e2b');
  art.pairGlow = tinted(art.couple, '#ff9a25');
  art.glow = tinted(art.guests, '#ff9a25');
  let view;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    view = projection(w, h);
  }
  resize();

  function draw(game, clock, celebration) {
    const { w, h, r, point, axes } = view;
    const t = reduced.matches ? 0 : clock;
    c.clearRect(0, 0, w, h);
    if (!game) {
      if (w > h * 1.2) {
        const size = Math.min(w * .132, h * .215);
        saucer(c, art, w * .5 + size * .15 * Math.sin(t * .8),
          h * .611 + size * .05 * Math.sin(t * 2.4), size, Math.cos(t) * .07, 0, t);
      }
      if (!reduced.matches) petals(c, w, h, t, w > 700 ? 26 : 13);
      return;
    }
    shoreline(c, art, view, t);
    const ship = point(game);
    const velocity = axes(game.vx, game.vy);
    const sails = game.sailsLeft > 0;
    shadow(c, ship.x, ship.y, r * game.radius, sails);
    if (!game.tossing) {
      for (let i = 1; i <= 8; i++) {
        const p = point(danceCenter(game.time + i * .14));
        ellipse(c, p.x, p.y, r * .026, r * .019, '#9e17387d');
      }
    }
    const lift = !sails ? 0 : reduced.matches ? 1 :
      ease((game.time - game.sailsAt) * 5) * ease(game.sailsLeft * 5);
    saucer(c, art, ship.x, ship.y - r * (1.43 + lift * .34 + .023 * Math.sin(t * 4)),
      r * 2.02, reduced.matches ? 0 : velocity.x * .033, lift, t);
    dance(c, art, view, game, t);
    if (game.tossing) bouquet(c, art, view, game);
    if (celebration > 0 && !reduced.matches) petals(c, w, h, celebration, 96, true);
  }
  return { resize, draw, get view() { return view; } };
}
