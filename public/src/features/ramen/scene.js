import { bowls, duration, jellyRadius, setTime, strokeTime } from './bowl.js';

const tau = 2 * Math.PI;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a, b, f) => a + (b - a) * f;

export async function loadArt() {
  const art = {};
  const files = ['spoon', 'scallion', 'saucer', 'egg', 'shiitake', 'nori', 'fishcake',
    ...bowls.map(b => b.art), ...[0, 1, 2, 3].map(i => 'dumpling-' + i)];
  await Promise.all(files.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function sprite(ctx, image, x, y, width, height = width) {
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function arc(ctx, x, y, radius, from, to, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, radius, from, to);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function shadow(ctx, x, y, r) {
  const shade = ctx.createRadialGradient(x, y, 0, x, y, r);
  shade.addColorStop(0, '#361202ce');
  shade.addColorStop(0.66, '#49110085');
  shade.addColorStop(1, '#53100000');
  oval(ctx, x, y, r, r, shade);
}

function splash(ctx, x, y, age, size) {
  if (age < 0 || age >= 1) return;
  ctx.save();
  ctx.globalAlpha = (1 - age) ** 1.5;
  const r = size * (0.35 + age);
  arc(ctx, x, y, r + 4, 0, tau, '#6c2405ad', 7);
  arc(ctx, x, y, r, 0, tau, '#fff9bf', 3);
  arc(ctx, x, y, r * 0.78, 3, 5.1, '#fffce6', 4);
  for (let i = 0; i < 10; i++) {
    const range = size * (0.26 + 0.12 * (i % 4) + age * 0.82);
    const dx = Math.cos(i * 2.4) * range;
    const dy = Math.sin(i * 2.4) * range - Math.sin(age * Math.PI) * size * 0.55;
    const w = size * (0.024 + 0.02 * (i % 3));
    oval(ctx, x + dx, y + dy, w, w * 1.22, '#ffac27');
    oval(ctx, x + dx - 1, y + dy - w / 2, w * 0.56, w * 0.51, '#fffdeb');
  }
  ctx.restore();
}

function simmer(ctx, stock, t, moving) {
  if (moving) {
    // Refract the submerged noodles, leaving the painted ceramic still.
    ctx.save();
    ctx.beginPath();
    ctx.arc(500, 500, 392, 0, tau);
    ctx.arc(500, 500, 222, 0, tau, true);
    ctx.clip();
    ctx.translate(500, 500);
    ctx.rotate(0.007 * Math.sin(t * 0.72));
    const size = 1000 + Math.sin(t * 1.9) * 3;
    sprite(ctx, stock, 0, 0, size);
    ctx.restore();
  }
  for (let i = 1; i <= 42; i++) {
    const a = i * 2.4 + Math.sin(t * 0.39 + i) * 0.034;
    const r = 100 + (i * 109 % 294) + 5 * Math.cos(t * 0.8 + i);
    const x = 500 + r * Math.cos(a), y = 500 + r * Math.sin(a);
    const s = 3 + i * 29 % 10;
    oval(ctx, x, y, s, s * 0.93, '#c32d0555');
    arc(ctx, x, y, s, 0.3, 2.2, '#ffb42e99', 1.6);
    arc(ctx, x, y, s - 1, 3.3, 4.75, '#fff3bbaf', 1.5);
    const glint = Math.max(0, Math.sin(t * 2 + i * 8)) ** 8;
    if (glint > 0.05) oval(ctx, x - s / 2, y - s * 0.8, 4 * glint, 2 * glint, '#fff8df');
  }
}

function jelly(ctx, game, t, moving) {
  const { wake, bump, time } = game;
  if (!wake.length) return;
  const path = new Path2D();
  const bubbles = new Path2D(), glints = new Path2D();
  let linked = false;
  const age = bump ? time - bump.time : Infinity;
  const wobble = moving && bump?.kind === 'jelly' && age < 0.7;
  for (const [i, b] of wake.entries()) {
    const sinceSet = b.set ? time - b.set : 0;
    if (!b.set || (moving && sinceSet < 0.31)) {
      const f = b.set ? 1 - sinceSet / 0.31 : clamp((time - b.born) / setTime);
      const a = i * 2.34 + t * 1.8;
      const spread = 19 + 16 * f;
      if (!b.set) oval(ctx, b.x, b.y, 19, 19, '#fff1c349');
      for (const side of [1, -1]) {
        const x = b.x + Math.cos(a) * spread * side;
        const y = b.y + Math.sin(a) * spread * side;
        const radius = (4 + i % 5) * (b.set ? f : 1);
        oval(ctx, x, y, radius, radius * 0.9, '#fff1c479');
        arc(ctx, x, y, radius, 2.9, 5.6, '#fffadc', radius * 0.4);
      }
    }
    if (!b.set) {
      linked = false;
      continue;
    }
    let y = b.y + 1.7 * Math.sin(i * 0.65);
    if (wobble) {
      const d = Math.hypot(b.x - bump.x, b.y - bump.y);
      y += 13 * Math.sin(d / 22 - age * 27) * Math.exp(-age * 4 - d / 165);
    }
    if (linked) path.lineTo(b.x, y);
    else {
      path.moveTo(b.x, y);
      path.lineTo(b.x + 0.01, y);
    }
    linked = true;
    if (i % 3 === 0) {
      const x = b.x + Math.sin(i) * 6, cy = y + Math.cos(i * 17) * 7;
      const r = 1.6 + i % 4;
      bubbles.moveTo(x + r, cy);
      bubbles.arc(x, cy, r, 0, tau);
      glints.moveTo(x - r * 0.98, cy - r * 0.16);
      glints.arc(x, cy, r, 3.3, 5.1);
    }
  }
  ctx.save();
  ctx.lineJoin = 'round';
  const layers = [
    [0, 5, 37, '#52170185'], [0, 0, 34, '#731f0670'],
    [0, 0, jellyRadius * 2, '#ffb516cb'], [0, 1, 25, '#bc320392'], [-1, -2, 23, '#ffb31391'],
    [-1, -1, 16, '#fb670352'], [-3, -6, 5, '#ffd35696'], [-4, -8, 2, '#fff7c2ce'],
  ];
  for (const [i, [dx, dy, width, color]] of layers.entries()) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    if (i === layers.length - 1) ctx.setLineDash([26, 11, 8, 13, 46, 6]);
    ctx.stroke(path);
    ctx.restore();
  }
  ctx.fillStyle = '#ffe67869';
  ctx.fill(bubbles);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#fffbc8';
  ctx.stroke(glints);
  ctx.restore();
}

function toppings(ctx, art, game, t) {
  for (const { x, y, r, art: name } of game.toppings) {
    ctx.save();
    ctx.translate(x, y);
    shadow(ctx, 6, 10, r * 1.28);
    ctx.rotate(x * 0.08 + Math.sin(t + y) * 0.03);
    sprite(ctx, art[name], 0, 0, r * (name === 'egg' ? 1.8 : 2), r * 2.1);
    arc(ctx, 0, 0, r + 5, 0, tau, '#6c1b0cbf', 6);
    arc(ctx, 0, 0, r + 5, 0, tau, '#ffddb2', 2);
    ctx.restore();
  }
}

function dumpling(ctx, image, d, t, game) {
  const left = 1 - game.time / duration;
  const urgent = left < 0.25;
  const bob = Math.sin(t * 3.2 + d.id * 1.8);
  ctx.save();
  ctx.translate(d.x, d.y);
  shadow(ctx, 4, 10, 74);
  arc(ctx, 0, 0, 63, 0, tau, '#71250083', 6);
  arc(ctx, 0, 0, 63, -Math.PI / 2, tau * left - Math.PI / 2, urgent ? '#ff5041' : '#fff4badd', 5);
  for (let i = 0; i < (urgent ? 8 : 4); i++) {
    const f = (t * (urgent ? 1.6 : 0.69) + i * 0.31 + d.id * 0.7) % 1;
    const x = (i % 2 ? 1 : -1) * (51 + Math.sin(i + 6 * f) * 9);
    const y = 26 - 100 * f;
    const radius = 2 + 5 * Math.sin(Math.PI * f);
    oval(ctx, x, y, radius, radius, '#fff8b653');
    arc(ctx, x, y, radius, 3, 5.1, '#fff6e4', 2.5);
  }
  ctx.save();
  ctx.translate(0, bob * 4 - 7 + (1 - left) * 13);
  ctx.rotate(Math.sin(t * 2 + d.id) * 0.09);
  const width = 117 - 16 * (1 - left);
  sprite(ctx, image, 0, 0, width);
  ctx.restore();
  // Waterline rises independently of the bobbing and the remaining-time arc.
  const waterline = 38 - 23 * (1 - left);
  oval(ctx, 0, waterline + 6, 45, 10, '#dd6e1480');
  oval(ctx, 0, waterline, 43, 4, '#ffc9519a');
  oval(ctx, -19, waterline - 1, 15, 2.2, '#fff7c5');
  ctx.restore();
}

function spoon(ctx, art, game, t, moving, plated) {
  const p = game.boat;
  const phase = clamp((game.time - game.lastStroke) / strokeTime);
  const dip = moving ? Math.sin(phase * Math.PI) : 0;
  ctx.save();
  ctx.translate(p.x, p.y + 2.3 * Math.sin(t * 3));
  shadow(ctx, 3, 12, 73);
  ctx.save();
  ctx.rotate(p.angle + Math.PI / 2 + 0.04 * Math.sin(t * 2));
  shadow(ctx, 0, 91, 38);
  ctx.drawImage(art.spoon, -57, -57, 114, 203);
  if (!plated) {
    ctx.save();
    ctx.translate(0, dip * 28);
    ctx.rotate(-0.12 + dip * 0.34);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(92 - dip * 9, 0);
      if (dip > 0.5) oval(ctx, 0, 3, 31, 16, '#fff6ca90');
      ctx.beginPath();
      ctx.roundRect(-27, -11, 50, 22, 9);
      ctx.fillStyle = '#652608';
      ctx.fill();
      ctx.fillStyle = dip > 0.68 ? '#d8731b' : '#ffbd55';
      ctx.fillRect(-22, -8, 40, 14);
      ctx.fillStyle = '#d33e18';
      ctx.fillRect(4, -8, 7, 14);
      ctx.restore();
    }
    ctx.fillStyle = '#6c2b08';
    ctx.fillRect(-74, -6, 148, 12);
    ctx.fillStyle = '#ffc277';
    ctx.fillRect(-74, -5, 148, 6);
    ctx.restore();
  }
  ctx.restore();
  if (!plated) {
    ctx.rotate(0.09 * Math.sin(t * 2.5));
    sprite(ctx, art.scallion, 0, -8 + dip * 7, 101 + dip * 4, 101 - dip * 5);
  }
  ctx.restore();
}

function garnish(ctx, art, p, age) {
  const lift = smooth((age - 0.35) / 0.95);
  const plate = smooth((age - 0.42) / 0.7);
  const grab = smooth(age / 0.36) - smooth((age - 1.42) / 0.34);
  const x = mix(p.x, 500, lift), y = mix(p.y, 500, lift) - Math.sin(lift * Math.PI) * 120;
  const size = mix(101, 228, lift) + 50 * Math.sin(lift * Math.PI);
  ctx.save();
  ctx.globalAlpha = 0.65 * plate;
  oval(ctx, 500, 500, 500, 500, '#210a04');
  ctx.globalAlpha = plate;
  const cy = 500 + 270 * (1 - plate);
  shadow(ctx, 506, cy + 35, 365);
  sprite(ctx, art.saucer, 500, cy, 610);
  ctx.save();
  ctx.translate(449, cy - 24);
  ctx.rotate(-0.46);
  sprite(ctx, art.nori, 0, 0, 250, 214);
  ctx.restore();
  sprite(ctx, art.fishcake, 606, cy + 45, 152);
  ctx.globalAlpha = 1;
  shadow(ctx, x + 2, y + 18, size * 0.6);
  sprite(ctx, art.scallion, x, y, size);
  if (grab > 0) {
    ctx.translate(x, y);
    ctx.rotate(-0.82);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate((1 - grab) * 1100, side * size * (0.28 + 0.35 * (1 - grab)));
      ctx.rotate(side * -0.035);
      const lacquer = ctx.createLinearGradient(0, -15, 0, 15);
      for (const [stop, color] of [[0, '#591e10'], [0.35, '#ff9146'], [0.55, '#a82a0b'], [1, '#401207']]) {
        lacquer.addColorStop(stop, color);
      }
      ctx.beginPath();
      ctx.roundRect(-28, -15, 1120, 30, 14);
      ctx.fillStyle = lacquer;
      ctx.fill();
      ctx.fillStyle = '#ffca60';
      for (const dx of [102, 123, 131]) ctx.fillRect(dx, -15, 5, 30);
      ctx.restore();
    }
  }
  ctx.restore();
}

function guide(ctx, path, t) {
  if (!path.length) return;
  ctx.save();
  ctx.beginPath();
  for (const p of path) ctx.lineTo(p.x, p.y);
  ctx.lineWidth = 10;
  ctx.lineDashOffset = -t * 26;
  ctx.setLineDash([2, 23]);
  ctx.strokeStyle = '#16401b';
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d2ff83';
  ctx.stroke();
  ctx.restore();
}

export function createScene(canvas, art) {
  const ctx = canvas.getContext('2d');
  const resize = () => {
    const side = Math.min(1600, Math.round(canvas.clientWidth * Math.max(1.25, devicePixelRatio)));
    if (side && canvas.width !== side) {
      canvas.width = canvas.height = side;
      ctx.scale(side / 1000, side / 1000);
    }
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return function render({ game, t, motion, effects, route, finishAge }) {
    const time = motion ? t : 0;
    ctx.clearRect(0, 0, 1000, 1000);
    ctx.lineCap = 'round';
    simmer(ctx, art[game.bowl.art], time, motion);
    toppings(ctx, art, game, time);
    jelly(ctx, game, time, motion);
    guide(ctx, route, time);
    for (const d of game.dumplings) {
      if (!d.saved) dumpling(ctx, art['dumpling-' + d.id], d, time, game);
    }
    if (game.target && game.phase === 'playing') {
      const { x, y } = game.target;
      arc(ctx, x, y, 18 + 3 * Math.sin(time * 9), 0, tau, '#fff6cf', 4);
      oval(ctx, x, y, 5, 5, '#fff6cf');
    }
    if (motion) {
      for (const fx of effects) {
        const age = t - fx.start;
        if (fx.type === 'stroke') {
          for (const sign of [-1, 1]) {
            splash(ctx, fx.x - Math.sin(fx.angle) * sign * 91,
              fx.y + Math.cos(fx.angle) * sign * 91, (age - 0.08) / 0.65, 54);
          }
        } else if (fx.type === 'scoop') splash(ctx, fx.x, fx.y, age / 0.85, 126);
        else if (fx.type === 'bump') splash(ctx, fx.x, fx.y, age / 0.46, 72);
      }
    }
    const plated = game.phase === 'plated';
    spoon(ctx, art, game, time, motion, plated);
    if (plated) garnish(ctx, art, game.boat, motion ? finishAge : 2);
  };
}
