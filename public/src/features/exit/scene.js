import { drawActor } from './actors.js';
import { arrow, glow, layout, paintPlate, ramp, rect, targetAt } from './fixtures.js';
import { clamp, door, impact, ladder, stand, waiting } from './evacuation.js';

const blend = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - t * 2);
const file = ['hall', 'atrium', 'wing'];

function glass(ctx, x, y, width, height, right = false) {
  const thickness = Math.max(1, height * .1);
  glow(ctx, x, y, width * .94, height * 1.75, '#06ff93', .49);
  rect(ctx, x - width / 2, y - height / 2 + thickness, width, height, thickness, '#084d37');
  rect(ctx, x - width / 2, y - height / 2, width, height, thickness,
    ramp(ctx, 0, y - height / 2, 0, height, '#adffd5', '#00e49a', '#00aa71', '#00ed93'));
  rect(ctx, x - width / 2, y - height / 2, width, height, thickness, '#caffdb', thickness * .42);
  arrow(ctx, x, y, width * (right ? .71 : -.71), height * .816, '#f4fff4');
}

function bracket(ctx, x, y, width, height, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, height * .027);
  ctx.beginPath();
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      const a = x + i * width * .5, b = y + j * height * .5;
      ctx.moveTo(a - i * height * .18, b);
      ctx.lineTo(a, b);
      ctx.lineTo(a, b - j * height * .18);
    }
  }
  ctx.stroke();
}

function marker(ctx, x, y, size, label, color, below = false) {
  ctx.save();
  ctx.font = '850 ' + size + 'px Atrium, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = Math.max(1.55 * size, ctx.measureText(label).width + size * .85);
  const top = y + (below ? .61 : -2.1) * size;
  ctx.shadowColor = '#0515129c';
  ctx.shadowBlur = .3 * size;
  ctx.shadowOffsetY = size * .14;
  rect(ctx, x - width / 2, top, width, size * 1.49, size * .17, color);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = color;
  ctx.beginPath();
  const edge = top + size * (below ? .09 : 1.4);
  ctx.moveTo(x - size * .39, edge);
  ctx.lineTo(x + size * .39, edge);
  ctx.lineTo(x, y + (below ? .22 : -.22) * size);
  ctx.fill();
  ctx.fillStyle = '#061616';
  ctx.fillText(label, x, top + size * .79);
  ctx.restore();
}

function snap(ctx, x, y, width, elapsed) {
  if (elapsed >= .3 || elapsed < 0) return;
  const t = elapsed / .3;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 1 - t;
  ctx.lineWidth = Math.max(1, width * .017);
  ctx.strokeStyle = '#ccffef';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const theta = i * 2.4;
    const r = width * (.53 + (1 - (1 - t) ** 2) * (.18 + i % 5 * .064));
    const dx = Math.cos(theta), dy = Math.sin(theta) * .7;
    ctx.moveTo(r * dx, r * dy);
    ctx.lineTo((r + width * .08) * dx, (r + width * .08) * dy);
  }
  ctx.stroke();
  ctx.restore();
}

function socket(ctx, game, v, focus, t) {
  const { plate, wall, w, shaft, rail, rung, levels } = v;
  if (Number.isInteger(focus) && game.held === null && game.available(focus)) {
    const { x, steps } = game.floor.signs[focus];
    bracket(ctx, x * w, wall, plate * 1.25, plate * .81, '#e2fff7');
    for (const p of game.people.filter(waiting)) {
      const tile = p.tile - steps;
      const cx = shaft + tile * v.pitch;
      const danger = tile <= -game.floor.width;
      const y = v.lane + v.h * .038;
      const width = Math.min(v.pitch * .2, v.h * .024);
      rect(ctx, Math.max(0, cx - width / 2), y, width, Math.max(2, v.h * .005), 1, danger ? '#ff874e' : '#d5fff3');
    }
  }
  for (const i of game.rungs.keys()) {
    const latest = i === game.rungs.length - 1;
    const age = game.time - game.placedAt;
    const push = i === 0 && game.right;
    const slide = push ? clamp((game.time - game.pushedAt) / .17) : 1;
    const scale = latest && t ? 1 + .13 * Math.sin(clamp(age / .27) * Math.PI) : 1;
    glass(ctx, shaft + (1 - slide) * rail * .1, levels[i], rail * 1.13 * scale, rung, push);
    if (latest && age < .31) glow(ctx, shaft, levels[i], rail, rung * 2, '#a7ffda', .68 * (1 - age / .31));
    if (latest && t) snap(ctx, shaft, levels[i], rail, age);
  }
  if (t && game.held !== null) snap(ctx, game.floor.signs[game.held].x * w, wall, plate, game.time - game.pickedAt);
  const fit = game.held != null;
  if (!game.result && !game.directed && (fit || game.canPush || focus === 'ladder')) {
    const index = fit ? game.rungs.length : 0;
    const y = levels[index];
    const signal = fit ? '#8cffc5' : '#ffca6c';
    const pulse = Math.sin(t * 4) * .5 + .5;
    glow(ctx, shaft, y, rail, rung * 1.74, fit ? '#25ffab' : '#ffc04d', .18 + .16 * pulse);
    bracket(ctx, shaft, y, rail * 1.33, rung * 1.47, signal);
    const size = clamp(v.h * .017, 10, 23);
    const gap = levels[0] - levels[1] - rung * 1.36;
    if (!game.job && (fit || game.canPush)) {
      if (fit || game.rungs.length === 1 || gap > size * 2.1) {
        marker(ctx, shaft, y - rung * .73 - pulse * 1.5, size, fit ? 'FIT' : 'PUSH', signal);
      } else if (v.lane - v.person - (wall + plate * .32) > size * 2.2) {
        marker(ctx, shaft + rail * .7 + size * 1.6, v.lane - v.person, size, 'PUSH', signal);
      }
    }
  }
  if (game.directed || focus === 'door') {
    bracket(ctx, v.exit, (v.base + v.exitY) / 2, Math.min(.151 * w, .26 * v.h),
      v.base - v.exitY + v.h * .1, game.directed ? '#acffd8' : '#ffcf87');
  }
}

function actor(ctx, specs, ground, reflection) {
  const { x, y, height, kind } = specs;
  const hero = kind === 'hero';
  if (ground != null) {
    if (hero) {
      glow(ctx, x, ground, height * 1.28, height * .32, '#00ee97', .43);
      glow(ctx, x, ground + height * .42, height * .69, height * 1.09, '#00ff99', .28);
    }
    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(height, height * .122);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, .6);
    shade.addColorStop(0, '#010909e0');
    shade.addColorStop(1, '#01090900');
    ctx.fillStyle = shade;
    ctx.fillRect(-.6, -.6, 1.2, 1.2);
    ctx.restore();
    if (reflection) {
      if (!hero) {
        ctx.save();
        ctx.translate(x, ground);
        ctx.transform(1, 0, .42, -.16, 0, 0);
        ctx.globalAlpha *= .27;
        ctx.fillStyle = '#041313';
        ctx.beginPath();
        ctx.ellipse(0, -height * .44, height * .145, height * .54, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha *= hero ? .285 : .19;
      ctx.translate(x, ground + (ground - y) * .69);
      ctx.transform(1, 0, -.055, -.69, 0, 0);
      drawActor(ctx, { ...specs, x: 0, y: 0 });
      ctx.restore();
    }
  }
  if (hero) {
    glow(ctx, x, y - height * .56, height * .88, height, '#00ff8e', .33);
    glow(ctx, x, y - height * .52, height * .42, height * .66, '#00ff99', .47);
  }
  drawActor(ctx, specs);
}

function visitor(ctx, p, game, v, t) {
  if (p.safe) return;
  const { shaft, lane, person, w, pitch, balcony, base } = v;
  const { time } = game;
  const upstairs = p === game.visitor;
  const landing = shaft + person * .53;
  let x = upstairs ? landing : shaft + p.tile * pitch;
  let y = lane;
  let height = person;
  let facing = -1;
  let pose = 'idle';
  let phase = t * .36 + (upstairs ? 0 : p.kind * .32);
  ctx.save();
  if (time >= p.leaveAt) {
    const progress = clamp((time - p.leaveAt) / (p.exitAt - p.leaveAt));
    const turn = ease(clamp((progress - .74) / .26));
    x = blend(x, v.exit, progress + Math.sin(progress * Math.PI) * .032);
    y = blend(lane, base - person * .11, turn);
    height *= 1 - turn * .24;
    ctx.globalAlpha = clamp((1 - progress) * 9);
    facing = 1;
    pose = 'hurry';
    phase = x / (person * 1.12);
  } else if (upstairs) {
    const start = w * .22;
    x = start;
    y = balcony;
    facing = 1;
    if (time >= p.climbAt) {
      const walk = clamp((time - p.climbAt) / (p.descentAt - p.climbAt));
      const climb = clamp((time - p.descentAt) / (p.landedAt - p.descentAt));
      const stepOff = clamp((time - p.landedAt) / (p.downAt - p.landedAt));
      const grip = shaft - person * .17;
      x = climb < 1 ? blend(start, grip, ease(walk)) : blend(grip, landing, ease(stepOff));
      y = blend(balcony, lane, climb);
      pose = walk < 1 ? 'walk' : climb < 1 ? 'climb' : stepOff < 1 ? 'walk' : 'idle';
      phase = pose === 'climb' ? (y - balcony) / (person * .38) : (x - start) / (person * .74);
    } else if (!game.complete) {
      const size = clamp(person * .196, 12, 24);
      marker(ctx, x - height * .38, y - height * .92 + Math.sin(t * 2) * 2, size, '!', '#ffd378');
    }
  } else if (time < p.shiftAt + p.shiftTime) {
    const shift = clamp((time - p.shiftAt) / p.shiftTime);
    x = shaft + blend(p.from, p.tile, ease(shift)) * pitch;
    pose = 'walk';
    phase = ease(shift) * (p.from - p.tile) * pitch / (person * .74);
  }
  const ground = pose === 'climb' ? null : y;
  actor(ctx, { x, y, kind: p.kind, height, facing, pose, phase: phase % 1 }, ground, y > base - height * .2);
  ctx.restore();
}

function signMan(ctx, game, v, t) {
  if (game.result === 'clear') return;
  const { w, h, hero, exit, base, shaft, rail, rung } = v;
  const { time, job, facing } = game;
  let x = game.x * w;
  const ground = base + h * .034;
  const action = job?.start != null;
  const progress = action ? clamp((time - job.start) / (impact[job.type] + .12)) : 0;
  const lift = action ? clamp((time - job.start) / impact[job.type]) : 0;
  const carry = game.held !== null;
  let enter = game.embarked ? 1 : 0;
  if (!game.embarked || (game.stride < .063 && job?.type !== 'exit')) enter = clamp(game.stride / .063);
  if (job?.type === 'exit') enter = 1 - lift;
  let y = blend(base - .028 * h, ground, enter);
  let pose = carry ? 'carry' : game.walking ? 'walk' : 'idle';
  if (pose === 'idle' && game.x === stand && game.rungs.length) pose = 'brace';
  if (action && job.type !== 'exit') pose = job.type === 'take' ? 'peel' : job.type;
  if (pose === 'push') {
    const reach = shaft - rail * .46 - hero * .66;
    x = blend(x, reach, Math.sin(progress * Math.PI));
  }
  if (pose === 'peel') y -= Math.sin(progress * Math.PI) * Math.max(.035 * h, y - v.wall - hero * 1.04);
  const phase = game.walking ? game.stride * w / (hero * 1.8) : carry ? 0 : t * .5;
  ctx.save();
  if (!game.embarked) {
    const panel = hero * .985;
    rect(ctx, exit - panel / 2, y - hero * 1.095, panel, hero * 1.19, hero * .026, '#008056bf');
    rect(ctx, exit - panel / 2, y - hero * 1.095, panel, hero * 1.19, hero * .026, '#9fffd2', Math.max(1.3, hero * .016));
    marker(ctx, exit, y + hero * .095, clamp(h * .017, 11, 23), 'YOU', '#94ffcb', true);
  }
  if (job?.type === 'exit') ctx.globalAlpha = 1 - lift;
  actor(ctx, { x, y, height: hero, kind: 'hero', pose, phase: phase % 1, progress, facing }, ground, true);
  if (carry) {
    const slide = pose === 'place' ? ease(lift) : 0;
    const pickup = ease(clamp((time - game.pickedAt) / .21));
    const sy = blend(v.wall, y - hero * 1.17 - rung * .49, pickup);
    const target = v.levels[game.rungs.length];
    glass(ctx, blend(x, shaft, slide), blend(sy, target, slide), blend(rail * .95, rail * 1.13, slide), rung);
  }
  ctx.restore();
}

function atmosphere(ctx, game, v, t) {
  const { w, h, base, lane, shaft } = v;
  const pulse = .5 + .5 * Math.sin(t * 2.7);
  if (game.index === 2) glow(ctx, w * .8, h * .25, w * .2, .21 * h, '#ff541b', .24 * pulse);
  if (!game.right) {
    const size = Math.min(h * .024, v.pitch * .42);
    for (let i = 1; i <= game.floor.people.at(-1); i++) {
      arrow(ctx, shaft + i * v.pitch, lane + h * .016, -size, size * .5, '#eaf6deaa');
    }
  }
  if (game.right) {
    const since = game.time - game.pushedAt;
    const reach = (door - ladder) * w;
    glow(ctx, v.exit, base, w * .105, h * .32, '#00ff97', .24 + .11 * pulse);
    for (let i = 0; i < 6; i++) {
      const amount = (i + .5) / 6;
      const size = Math.min(h * .021, w * .031);
      if (amount < since * 2) arrow(ctx, shaft + amount * reach, lane + .014 * h, size, size * .68, '#aeffce');
    }
    if (t && since < .62) glow(ctx, shaft + reach * since / .62, lane, .14 * w, .052 * h, '#60ffc7', .6);
  }
  if (game.result === 'blocked') glow(ctx, v.stop, lane, w * .252, h * .26, '#ff5400', .67);
  for (let i = 0; i < 65; i++) {
    const s = (i % 6 + 1) * .17;
    const x = w * ((i * .618034 + 1 + .009 * Math.sin(t * .28 + i * 3.45)) % 1);
    const y = h * ((i * .83894 + t * .007 * s) % .66);
    const radius = s * (1 + h * .001);
    ctx.fillStyle = i % 2 ? '#ffe1b879' : '#fff2cc59';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export class Atrium {
  constructor(canvas) {
    this.canvas = canvas;
    this.plate = document.createElement('canvas');
    this.plate.setAttribute('aria-hidden', 'true');
    this.canvas.before(this.plate);
    this.ctx = canvas.getContext('2d');
    this.back = this.plate.getContext('2d', { alpha: false });
    this.rooms = [];
  }

  async load(index) {
    if (this.rooms[index]) return;
    this.rooms[index] = await Promise.all(['', '-tall'].map(async suffix => {
      const image = new Image();
      image.src = new URL('./art/' + file[index] + suffix + '.webp', import.meta.url);
      await image.decode();
      return image;
    }));
  }

  resize(game) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const scale = Math.min(2.5, devicePixelRatio, Math.sqrt(3600000 / (w * h)));
    for (const ctx of [this.back, this.ctx]) {
      ctx.canvas.width = Math.round(w * scale);
      ctx.canvas.height = Math.round(h * scale);
      ctx.scale(ctx.canvas.width / w, ctx.canvas.height / h);
    }
    this.view = layout(w, h, game);
    this.stamp = null;
  }

  hit(game, x, y) {
    return targetAt(game, this.view, x, y);
  }

  draw(game, focus, reduce) {
    const { ctx, view: v } = this;
    if (!v) return;
    const stamp = game.floor.signs.map((_, i) => +game.available(i)).join('');
    if (stamp !== this.stamp) {
      paintPlate(this.back, this.rooms[game.index][Number(v.tall)], game, v);
      this.stamp = stamp;
    }
    const t = reduce ? 0 : game.time;
    ctx.clearRect(0, 0, v.w, v.h);
    atmosphere(ctx, game, v, t);
    socket(ctx, game, v, focus, t);
    signMan(ctx, game, v, t);
    for (const p of game.people) visitor(ctx, p, game, v, t);
    visitor(ctx, game.visitor, game, v, t);
  }
}
