import { berths, guardRange, limit, sight, throwRange, watching } from './round.js';
import { sunlight } from './water.js';

const tau = Math.PI * 2;
const paint = ['#d7341b', '#8136cd', '#08884a'];
const ink = '#122840';

export async function loadArt() {
  const names = ['coin', 'swell', 'cove', 'lagoon', 'board', 'shallows'];
  for (const { color } of berths) names.push(color, color + '-1', color + '-2', 'ship-' + color);
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

export function framing(w, h) {
  const tall = w / h <= 1.2;
  const width = Math.min(w, h * 2);
  const height = tall ? h * .74 : h;
  const ox = (w - width) / 2;
  const oy = tall ? h * .075 : 0;
  const sx = width / 1000;
  const sy = height / 640;
  const size = Math.min(width * .365, h * (tall ? .214 : .278));
  // Keep threat zones readable on narrow screens; draw and test the same radii.
  const stretch = Math.min(1.35, Math.max(1, Math.sqrt(sy / sx)));
  const reach = { x: stretch, y: 1 / stretch };
  // On phones let the home hull sit below the guard beacon so raiders stay visible.
  const drop = (stretch - 1) * size * .72;
  return {
    w, h, sx, sy, size, reach, rx: sx * reach.x, ry: sy * reach.y,
    unit: Math.max(13, Math.min(27, size / 10.5)),
    project: p => ({ x: ox + p.x * sx, y: oy + p.y * sy }),
    berth: p => ({ x: ox + p.x * sx, y: oy + p.y * sy + (p.color === 'red' ? drop : 0) }),
    unproject: (x, y) => ({ x: (x - ox) / sx, y: (y - oy) / sy }),
  };
}

export function courseAt(f, x, y) {
  for (const [team, ship] of berths.entries()) {
    const p = f.berth(ship);
    // Only rivals have a score plaque above the mast. The home plaque is below.
    const above = team ? 1.08 : .71;
    if (Math.abs(p.x - x) < f.size * .57 &&
        y > p.y - f.size * above && y < p.y + f.size * .27) {
      return { team, offset: (x - p.x) * 140 / f.size };
    }
  }
  return f.unproject(x, y);
}

function oval(c, x, y, rx, ry, color, width, start = 0, end = tau) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, start, end);
  if (width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

function text(c, str, x, y, size, color = 'white', border = ink) {
  c.font = '400 ' + size + 'px "Lilita One", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (border) {
    c.lineWidth = Math.max(2, size * .2);
    c.strokeStyle = border;
    c.strokeText(str, x, y);
  }
  c.fillStyle = color;
  c.fillText(str, x, y);
}

function caustics(c, f, texture, t) {
  const span = Math.min(f.h * .64, f.w * .97);
  const vertical = f.h > f.w;
  for (const side of [-1, 1]) {
    const wave = side * 2 + t * .63;
    const x = f.w * (vertical ? .5 : .5 + .128 * side) + span * .06 * Math.cos(wave);
    const y = f.h * (vertical ? .49 + .106 * side : .5) + span * .05 * Math.sin(wave);
    const w = span * (1 + .08 * Math.sin(wave));
    const h = span * (.93 + .07 * Math.cos(wave));
    c.globalAlpha = (vertical ? .17 : .43) * (1 + .38 * Math.cos(wave * 2));
    c.drawImage(texture, x - w / 2, y - h / 2, w, h);
  }
  c.globalAlpha = 1;
}

function glitter(c, f, t) {
  c.fillStyle = '#fffde2';
  for (let i = 0; i < 82; i++) {
    const v = Math.sin(i * 451 + t * (1.1 + i % 5) + Math.cos(i + t * .55));
    if (v < .83) continue;
    const x = (i * .6714 % .8 + .1) * f.w + 5 * Math.sin(t * .6 + i);
    const y = (i * .1072 % .76 + .19) * f.h;
    const s = (v - .83) * f.unit * (i % 7 === 0 ? 3 : 1.25);
    c.globalAlpha = (v - .83) * 4.8;
    c.fillRect(x - s, y, s * 2, 1.6);
    c.fillRect(x - .7, y - s * .7, 1.4, s * 1.4);
  }
  c.globalAlpha = 1;
}

function lookout(c, f, ship, player, t) {
  const p = f.project(ship);
  const alarm = watching(ship, player, f.reach) && !player.returning;
  c.save();
  c.translate(p.x, p.y);
  c.scale(f.rx, f.ry);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, sight.range);
  light.addColorStop(0, alarm ? '#ff5d2aeb' : '#fff89bf7');
  light.addColorStop(.85, alarm ? '#ff522887' : '#ffbe377a');
  light.addColorStop(1, alarm ? '#ff5723a3' : '#ffdb4261');
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, sight.range, ship.angle - sight.halfAngle, ship.angle + sight.halfAngle);
  c.closePath();
  c.fillStyle = light;
  c.fill();
  c.lineWidth = 2.3 / Math.max(.65, f.rx);
  c.strokeStyle = alarm ? '#ff4016' : '#fff7aeeb';
  c.stroke();
  c.restore();
  // The outer dashed semicircle is the throw distance.
  c.setLineDash([f.unit * .5, f.unit * .4]);
  c.lineDashOffset = -t * 6;
  oval(c, p.x, p.y, throwRange * f.rx, throwRange * f.ry, '#fffdebcb', 2, .15, Math.PI - .15);
  c.setLineDash([]);
  const dx = Math.cos(ship.angle) * f.rx;
  const edge = (dx < 0 ? p.x : f.w - p.x) - f.unit;
  const reach = Math.min(193, edge / Math.abs(dx));
  const x = p.x + dx * reach;
  const y = p.y + Math.sin(ship.angle) * f.ry * reach;
  oval(c, x, y, f.unit * .76, f.unit * .47, '#fffce3');
  oval(c, x, y, f.unit * .76, f.unit * .47, alarm ? '#b92104' : '#9c560f', 2);
  oval(c, x, y, f.unit * .34, f.unit * .34, alarm ? '#dd2b0a' : '#753a09');
}

function mirror(c, image, w, visible, t, facing, strips) {
  c.save();
  c.scale(facing, -1);
  const scale = image.width / w;
  const depth = visible * .78 / strips;
  for (let i = 0; i < strips; i++) {
    const wobble = Math.sin(i * 1.6 + t * 3) * w * (.007 + .002 * i);
    c.globalAlpha = .48 * (1 - i / strips);
    c.drawImage(image, 0, (visible - (i + 1) * depth) * scale, image.width, depth * scale,
      -w / 2 + wobble, i * depth * .53, w, depth * .53 + .45);
  }
  c.restore();
}

function spray(c, w, phase, intensity) {
  c.save();
  c.fillStyle = '#f9ffff';
  for (let i = 0; i < 22; i++) {
    const k = (phase + .71 * i) % 1;
    const x = (i % 2 ? -1 : 1) * (.26 + k * (.08 + .035 * (i % 7)));
    const y = (.09 + .036 * (i % 5)) * k * (k - 1) * 4;
    const size = w * (.005 + i % 3 * .003) * (1 - k);
    c.globalAlpha = (1 - k) * intensity;
    c.beginPath();
    c.ellipse(x * w, y * w * intensity, size, size * 1.7, x * 1.3, 0, tau);
    c.fill();
  }
  c.restore();
}

function hull(c, f, art, ship, draft, t, sinceSink) {
  const { x, y } = f.berth(ship);
  const image = art['ship-' + ship.color];
  const w = f.size;
  const facing = ship.id === 1 ? -1 : 1;
  const wave = Math.sin(t * 2.5 + ship.id * 5);
  const h = w * image.height / image.width;
  const submerge = .135 + .278 * draft / limit + Math.min(1, sinceSink * .85);
  const visible = h * (1 - submerge) + w * .01 * wave;
  if (visible <= 1) return;
  c.save();
  c.translate(x, y);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, w * .56);
  shadow.addColorStop(0, '#08344379');
  shadow.addColorStop(1, '#07253a00');
  c.save();
  c.translate(w * .15, w * .034);
  c.scale(1, .34);
  oval(c, 0, 0, w * .56, w * .56, shadow);
  c.restore();
  oval(c, w * .05, 0, w * .48, w * .079, '#003b5052');
  oval(c, w * .02, 1, w * .39, w * .045, '#00293966');
  mirror(c, image, w, visible, t, facing, 14);
  c.save();
  c.beginPath();
  c.rect(-w, -h * 1.4, w * 2, h * 1.4);
  c.clip();
  c.scale(facing, 1);
  c.rotate(.019 * wave + Math.min(sinceSink * .5, .52) + (draft - ship.coins) * .025);
  c.drawImage(image, -w / 2, -visible, w, h);
  const coin = w * .051;
  for (let i = 0; i < ship.coins; i++) {
    const cx = w * .09 + (i % 3 - 1) * coin * .87;
    const cy = h * .54 - visible - Math.floor(i / 3) * coin * .31;
    c.drawImage(art.coin, cx - coin * .5, cy - coin * .68, coin, coin * .68);
  }
  c.restore();
  for (let k = 0; k < 3; k++) {
    const angle = k * 1.7 + t * .83;
    oval(c, 0, 0, w * (.46 + .02 * k), w * (.036 + .015 * k),
      '#f7ffefbe', 1 + f.unit * .042, angle, angle + 1.56);
  }
  if (t && (sinceSink || Math.abs(draft - ship.coins) > .1)) {
    spray(c, w, t * 1.9, sinceSink ? 1 : .61);
  }
  c.restore();
}

function plaque(c, f, art, ship, pulse) {
  const { x, y } = f.berth(ship);
  const u = f.unit;
  const top = ship.id ? y - f.size * .777 : y + u * 1.6;
  c.save();
  c.translate(x, top);
  c.scale(1 + pulse * .1, 1 + pulse * .1);
  const w = u * 6.75;
  c.drawImage(art.board, -w / 2, -u * 1.05, w, u * 2.1);
  const stripe = paint[ship.id];
  c.fillStyle = stripe;
  c.beginPath();
  c.roundRect(-w * .45, -u * .72, w * .48, u * 1.44, 5);
  c.fill();
  text(c, ship.name, -u * 1.45, 0, u * 1.02, '#fff9e7', '#140e2780');
  if (ship.sunk) text(c, 'Sunk', u * 1.56, 0, u, '#ffe098');
  else {
    c.drawImage(art.coin, u * .44, -u * .57, u * 1.12, u * 1.15);
    text(c, ship.coins, u * 2.21, 0, u * 1.24, ship.coins >= 10 ? '#ff8a60' : '#fff7d2', '#42210c');
  }
  c.restore();
}

function wake(c, a, f, w, t) {
  const speed = Math.hypot(a.vx, a.vy);
  if (speed < 10) return;
  const reach = Math.min(1, speed / 180) * w;
  c.save();
  c.rotate(Math.atan2(a.vy * f.sy, a.vx * f.sx));
  for (let i = 0; i < 9; i++) {
    const k = (i / 9 + t * 1.4) % 1;
    c.globalAlpha = (1 - k) * .8;
    const x = -w * .2 - k * reach * 1.2;
    const y = w * (.14 + k * .28 + Math.sin(i * 2.5) * .026);
    for (const side of [-1, 1]) {
      oval(c, x, y * side, w * .067, w * .018, '#ebfefa');
      oval(c, x - w * .065, (y + w * .038) * side, w * .021, w * .014, '#e3fff9');
    }
  }
  c.restore();
}

function captain(c, f, art, game, a, t) {
  const { x, y } = f.project(a);
  const hero = !a.team;
  const w = Math.max(hero ? 47 : 37, f.size * (hero ? .413 : .345));
  const moving = Math.min(1, Math.hypot(a.vx, a.vy) / 150);
  const stroke = t && moving > .2 ? ['', '-1', '-2', '-1'][Math.floor(t * 8 + a.team) % 4] : '';
  const image = art[berths[a.team].color + stroke];
  const roll = Math.sin(t * (4 + moving * 4) + a.team);
  const h = w * image.height / image.width;
  const visible = h * .918 + w * (.017 + moving * .023) * roll;
  const danger = game.intruder(a);
  c.save();
  c.translate(x, y);
  wake(c, a, f, w, t);
  oval(c, 0, 0, w * .47, w * .158, '#02313c65');
  mirror(c, image, w, visible, t, -a.facing, 5);
  oval(c, 0, 0, w * .49, w * .168, hero ? '#fffbcb' : '#cefdfdba', hero ? 3 : 1.5);
  c.save();
  c.rotate(roll * (.022 + .047 * moving));
  c.scale(-a.facing, 1);
  c.drawImage(image, 0, 0, image.width, visible * image.width / w, -w / 2, -visible, w, visible);
  c.restore();
  oval(c, 0, 0, w * .38, w * .05, '#ffffffb3', 2, 0, Math.PI);
  if (t && moving > .13) spray(c, w, t * 2.1, moving);
  if (a.seen || a.progress) {
    const color = a.seen ? '#ff4f22' : danger ? '#ff8714' : '#ffef66';
    const r = w * .56;
    oval(c, 0, -w * .42, r, r, '#12293988', 5);
    oval(c, 0, -w * .42, r, r, color, 4, -tau / 4, tau * ((a.seen || a.progress) - .25));
  }
  if (hero) {
    const tip = -visible - w * .09;
    c.fillStyle = '#fff5a9';
    c.beginPath();
    c.moveTo(0, tip);
    c.lineTo(-w * .126, tip - w * .128);
    c.lineTo(w * .126, tip - w * .128);
    c.closePath();
    c.fill();
    c.strokeStyle = '#763200';
    c.lineWidth = 1.5;
    c.stroke();
    if (!a.returning) {
      const n = Math.min(a.load, game.ships[0].coins);
      for (let i = 0; i < n; i++) {
        const d = w * .23;
        c.drawImage(art.coin, (i - n * .5) * d, tip - d * 1.62, d, d);
      }
    }
  } else if (danger) {
    text(c, '!', 0, -visible - w * .17, w * .55, '#fff578', '#a32107');
  }
  c.restore();
}

function trail(c, f, game, t) {
  const a = game.player;
  if (a.returning || !game.point) return;
  const start = f.project(a);
  const end = f.project(game.point);
  c.setLineDash([4, 8]);
  c.lineDashOffset = -t * 45;
  c.strokeStyle = '#ffffffdb';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(start.x, start.y);
  c.lineTo(end.x, end.y);
  c.stroke();
  c.setLineDash([]);
  oval(c, end.x, end.y, f.unit * .75, f.unit * .51, 'white', 2);
}

function burst(c, f, art, fx, reduced) {
  const pos = fx.kind === 'sink' ? f.berth(fx.dest) : f.project(fx);
  const k = fx.age / fx.life;
  const u = f.unit;
  c.save();
  c.translate(pos.x, pos.y);
  c.globalAlpha = Math.min(1, 4 - k * 4);
  if (fx.kind === 'coin') {
    const end = f.berth(fx.dest);
    const a = Math.min(1, fx.age / .39);
    if (a < 1 && !reduced) {
      const x = (end.x - pos.x) * a;
      const y = (end.y - pos.y) * a - f.size * (.29 + .55 * Math.sin(Math.PI * a));
      const scale = .2 + .8 * Math.abs(Math.cos(a * tau * 1.55));
      c.drawImage(art.coin, x - scale * u * .95, y - u, scale * u * 1.9, u * 2);
    } else {
      const dy = (-.19 - (reduced ? 0 : .28 * k)) * f.size;
      text(c, '+1', end.x - pos.x + u * 2.6, end.y - pos.y + dy, u * 1.47, '#ffdf5a', '#652112');
      const start = f.berth(fx.from);
      text(c, '−1', start.x - pos.x - u * 2.6, start.y - pos.y + dy, u * 1.47, '#afff9a', '#124235');
    }
  } else if (fx.kind === 'bell') {
    const r = (reduced ? 1 : .3 + .95 * k) * guardRange;
    oval(c, 0, 0, r * f.rx, r * f.ry, '#ffce452c');
    oval(c, 0, 0, r * f.rx, r * f.ry, '#fffaca', 4);
    oval(c, 0, 0, r * f.rx * .95, r * f.ry * .95, '#ffe76abc', 2);
  } else {
    const str = { spotted: 'Spotted!', blocked: 'Blocked!', sink: 'Sunk!' }[fx.kind];
    text(c, str, 0, -u * (3 + (reduced ? 0 : k * 2)), u * 1.2,
      '#fff6bb', fx.kind === 'blocked' ? '#074939' : '#972610');
  }
  c.restore();
}

export class Cove {
  constructor(canvas, water, art) {
    this.c = canvas.getContext('2d');
    this.water = water;
    this.art = art;
    this.pixels = 2400000;
    this.slowFrames = 0;
    this.missed = 0;
    this.resize();
    this.reset();
  }

  reset() {
    this.drafts = berths.map(() => ({ depth: 6, velocity: 0, hit: 0, sink: 0 }));
    this.fx = [];
    this.elapsed = 0;
  }

  resize() {
    const { canvas } = this.c;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    this.f = framing(w, h);
    const dpr = Math.min(2.5, devicePixelRatio, Math.sqrt(this.pixels / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    this.c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  }

  event(kind, actor, dest) {
    if (kind === 'coin') {
      this.drafts[actor.team].hit = this.drafts[dest.id].hit = 1;
      this.drafts[dest.id].velocity += 9;
      this.drafts[actor.team].velocity -= 7;
    }
    if (!['coin', 'bell', 'spotted', 'blocked', 'sink'].includes(kind)) return;
    const pos = kind === 'bell' ? berths[0] : kind === 'sink' ? dest : actor;
    this.fx.push({ kind, age: 0, x: pos.x, y: pos.y, from: berths[actor?.team], dest,
      life: kind === 'bell' ? .8 : 1.04 });
  }

  render(game, dt, reduced) {
    const { c, f, art } = this;
    if (!f) return;
    this.elapsed += dt;
    const t = reduced ? 0 : this.elapsed;
    if (!reduced && this.surface === undefined) this.surface = sunlight(this.water, art) || null;
    if (this.surface && !reduced) {
      // A sustained slow frame rate matters more than the extra refraction pass.
      this.slowFrames = Math.max(0, this.slowFrames + (dt > .035 ? 1 : -1));
      if (this.slowFrames >= 6 || !this.surface(f.w, f.h, t)) this.surface = null;
    }
    const hideWater = reduced || !this.surface;
    if (this.water.hidden !== hideWater) this.water.hidden = hideWater;
    if (hideWater && this.pixels > 1200000 && c.canvas.width * c.canvas.height > 1200000) {
      this.missed = Math.max(0, this.missed + (dt > .029 ? 1 : -1));
      if (this.missed >= 24) {
        this.pixels = 1200000;
        this.resize();
      }
    }
    c.clearRect(0, 0, f.w, f.h);
    c.lineCap = 'round';
    if (hideWater && !reduced) caustics(c, f, art.shallows, t);
    glitter(c, f, t);
    for (const ship of game.ships) {
      if (ship.id && !ship.sunk) lookout(c, f, ship, game.player, t);
    }
    if (game.crew.some(a => game.intruder(a))) {
      const p = f.project(berths[0]);
      c.setLineDash([7, 7]);
      oval(c, p.x, p.y, f.rx * guardRange, f.ry * guardRange, '#ffede1de', 3);
      c.setLineDash([]);
    }
    trail(c, f, game, t);
    for (const ship of game.ships) {
      const d = this.drafts[ship.id];
      d.hit = Math.max(0, d.hit - dt * 2.2);
      if (ship.sunk) d.sink += dt;
      // Semi-implicit spring for the short downward heave and buoyant rebound.
      for (let left = dt; left > 0; left -= 1 / 60) {
        const delta = Math.min(left, 1 / 60);
        d.velocity += ((ship.coins - d.depth) * 85 - 8 * d.velocity) * delta;
        d.depth += d.velocity * delta;
      }
      hull(c, f, art, ship, reduced ? ship.coins : d.depth, t, reduced && ship.sunk ? 2 : d.sink);
    }
    for (const a of [...game.crew].reverse()) {
      if (!game.ships[a.team].sunk) captain(c, f, art, game, a, t);
    }
    for (const ship of game.ships) plaque(c, f, art, ship, reduced ? 0 : this.drafts[ship.id].hit);
    this.fx = this.fx.filter(fx => (fx.age += dt) < fx.life);
    for (const fx of this.fx) burst(c, f, art, fx, reduced);
  }
}
