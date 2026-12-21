import { BAR, FLIGHT, clamp, lerp, smooth } from './match.js';
import { layout, stadium, flashes, frame, shadow, handles, line } from './stadium.js';
import { loadKeeper, drawKeeper } from './keeper.js';
import { loadStriker, drawStriker } from './striker.js';
import { loadInstrument, drawInstrument } from './instrument.js';

export async function loadArt() {
  const art = {};
  const files = {
    grandstand: 'grandstand.webp', north: 'north-end.webp', pitch: 'pitch.webp',
    shield: 'shield.svg', ball: 'football.webp',
  };
  await Promise.all([loadKeeper(), loadStriker(), loadInstrument(),
    ...Object.entries(files).map(async ([id, path]) => {
      const img = new Image();
      img.src = new URL('./art/' + path, import.meta.url).href;
      await img.decode();
      art[id] = img;
    })]);
  return art;
}

function pose(ctx, v, m, goal, reduced) {
  const signal = m.phase === 'signal';
  const home = !signal && m.defending;
  const waiting = m.phase === 'set' || signal;
  const result = m.phase === 'result' || m.finished;
  const flying = m.phase === 'flight' || result;
  const keeper = waiting ? { x: goal.center, lean: 0 } : m.phase === 'aim' ? m.aim.keeper : m.keeper;
  const t = reduced ? 0 : m.time;
  const height = v.goalHeight * (1.86 / BAR);
  const ready = home && !waiting && m.choice !== null;
  let lean = ready ? m.choice : keeper.lean;
  let side = 0, dive = 0, high = .5, land = 0;
  let x = v.x(keeper.x);
  if (flying) {
    const delta = m.target.x - keeper.x;
    const progress = result ? 1 : clamp(m.elapsed / FLIGHT);
    const blocked = home ? m.defence === 'save' : m.shot === 'blocked';
    const expected = Math.abs(delta) < .8 ? 0 : Math.sign(delta);
    side = home ? m.choice || 0 : expected;
    const distance = blocked ? Math.abs(delta) : home
      ? Math.min(goal.width * .4, .85 + Math.max(0, (m.committed || 0) - .065) * 6.1)
      : Math.min(1.48, Math.abs(delta));
    const duration = home && ready ? Math.min(FLIGHT, m.committed) : FLIGHT;
    dive = smooth(1 - (1 - progress) * FLIGHT / duration);
    high = clamp(((v.base + v.unit * .04 - v.y(m.target.y)) / height - .15) / 1.04);
    const travel = side ? side * (distance * v.unit - .65 * height) : blocked ? delta * v.unit : 0;
    x += dive * travel;
    if (result) land = smooth(m.elapsed / .52);
    lean = side * (1 - dive);
  }
  const listen = signal ? smooth(m.elapsed / .3) * smooth((1.55 - m.elapsed) / .38) : 0;
  const y = v.base + v.unit * .04;
  shadow(ctx, x, y, height * (.39 + dive * .4), height * .06, .69 - .43 * dive * (1 - land));
  shadow(ctx, x - height * .19, y + height * .053, height * .54, height * .047, .46, -.27);
  drawKeeper(ctx, { x, y, height, team: home ? 'home' : 'away', time: t, lean, listen, dive, side, high, land });
}

function taker(ctx, v, m, reduced) {
  const result = m.phase === 'result' || m.finished;
  const flying = m.phase === 'flight';
  const running = m.phase === 'run' || m.phase === 'read';
  const toStrike = running ? m.runTime - m.elapsed : result ? -1 : flying ? -m.elapsed : 2;
  const run = running ? clamp(m.elapsed / (m.runTime - .182)) : flying || result ? 1 : 0;
  const kick = clamp(.35 - toStrike / .52);
  const contact = v.person;
  const height = contact * lerp(1.085, 1, run);
  const approach = Math.min(v.w * .37, Math.max(v.span * .515, height * .98));
  const x = v.w / 2 - lerp(approach, height * .16, run ** 1.42) + height * .085 * smooth((kick - .35) / .65);
  const y = v.spot + lerp(height * .134, height * .045 - v.ball / 2, run);
  const scored = m.outcome === 'goal' || m.outcome === 'conceded' || m.outcome === 'late';
  const reaction = result ? (scored ? 1 : -1) * smooth(m.elapsed / .48) : 0;
  const side = toStrike < 2 ? Math.sign(m.target.x) : 0;
  shadow(ctx, x, y, height * .32, height * .054, .79);
  shadow(ctx, x - height * .33, y + height * .074, height * .66, height * .048, .52, -.22);
  shadow(ctx, x + height * .28, y + height * .047, height * .5, height * .036, .37, .18);
  drawStriker(ctx, { x, y, height, team: m.defending ? 'away' : 'home', time: reduced ? 0 : m.time,
    run, kick, side, reaction });
}

function ball(ctx, art, v, m, reduced) {
  const result = m.phase === 'result' || m.finished;
  const flying = m.phase === 'flight';
  const progress = result ? 1 : flying ? clamp(m.elapsed / FLIGHT) : 0;
  const perspective = progress / (2.05 - 1.05 * progress);
  const arc = 4 * perspective * (1 - perspective);
  let x = v.w / 2;
  let y = v.spot - v.ball / 2;
  let size = lerp(v.ball, v.unit * .227, perspective);
  let floor = lerp(v.spot, v.base, perspective);
  const time = result ? m.elapsed : 0;
  if (progress > 0) {
    x = lerp(x, v.x(m.target.x), perspective) + v.unit * arc * m.target.curve;
    y = lerp(y, v.y(m.target.y), perspective) - arc * v.unit * .55;
  }
  if (result) {
    const t = Math.min(time, 1.45);
    const back = ['goal', 'conceded', 'late'].includes(m.outcome);
    const bounce = !back && m.outcome !== 'wide';
    const side = Math.sign(m.target.x - m.posts.center) || 1;
    const drop = smooth(t / .63);
    floor += (bounce ? .43 : -.17) * (v.spot - v.base) * smooth(t / 1.3);
    size *= 1 + (bounce ? .46 : -.17) * drop;
    if (bounce) x += side * v.unit * t * (m.outcome === 'frame' ? 1.8 : 1.1);
    else if (back) x += (v.w / 2 - x) * .068 * drop;
    else x += side * v.unit * t * 1.35;
    y = lerp(y, floor - size / 2, drop) - v.unit * (
      bounce && t < .63 ? .46 * Math.sin(Math.PI * t / .63) :
        t > .63 ? .38 * Math.abs(Math.sin((t - .63) * 9.6)) * Math.exp(-3.1 * (t - .63)) : 0);
  }
  shadow(ctx, x, floor, size * .95, size * .21, lerp(.93, .31, clamp((floor - y) / v.unit)));
  const spin = reduced ? 0 : Math.floor(progress * 31 + time * 16) % 36;
  ctx.drawImage(art.ball, spin % 6 * 120, Math.floor(spin / 6) * 120, 120, 120,
    x - size / 2, y - size / 2, size, size);
  if (flying && !reduced && m.elapsed < .28) {
    const t = m.elapsed;
    for (let i = 0; i < 24; i++) {
      const dx = Math.sin(i * 3.54) * size * t * 4;
      const dy = size * (t * (1 + (i % 5)) - 17 * t ** 2);
      if (dy > 0) line(ctx, v.w / 2 + dx, v.spot - dy, v.w / 2 + dx + 2, v.spot - dy + 2, i % 2 ? '#c8de94' : '#092d0c', 2);
    }
  }
}

function reeds(ctx, v, m, reduced) {
  const signal = m.phase === 'signal';
  const pulse = signal ? Math.sin(Math.PI * clamp(m.elapsed / 1.53)) : 0;
  const height = signal ? Math.min(v.goalHeight * .63, v.w * .28, v.h * .153) :
    Math.min(v.h * .16, v.w * .188);
  const x = signal ? v.w / 2 : Math.min(v.w - height * 1.19, v.w * .827);
  const y = v.spot + height * (signal ? .4 : .29);
  const t = reduced ? 0 : m.time;
  const open = reduced ? m.posts.open : lerp(m.posts.open, m.posts.open < .5 ? 1 : 0, pulse * .36);
  shadow(ctx, x, y, height * 1.35, height * .18, .83);
  if (signal) {
    const count = reduced ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const u = reduced ? .5 : (m.elapsed * 1.38 + i / 3) % 1;
      ctx.strokeStyle = 'rgba(255, 218, 118, ' + (.82 * (1 - u)) + ')';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(x, y - height * .47, height * (1.1 + u), height * (.61 + .49 * u), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  drawInstrument(ctx, { x, y, height, open, pulse, time: t });
}

export function sight(v, target) {
  return { x: v.x(target.x), y: v.y(target.y), radius: clamp(v.goalHeight * .089, 13, 32) };
}

function reticle(ctx, v, m) {
  const aiming = m.phase === 'aim';
  const reading = m.phase === 'read';
  if (!aiming && !reading && m.phase !== 'run') return;
  const { target, verdict } = aiming ? m.aim : m;
  const { x, y, radius: r } = sight(v, target);
  const clear = (aiming ? verdict : m.phase === 'run' && m.shot) === 'goal';
  const color = reading ? '#ff6036' : clear ? '#ddff34' : 'white';
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = reading ? '#e23a0ab5' : '#0615269c';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  for (const [paint, thickness] of [['#06101e', 5], [color, 3]]) {
    ctx.strokeStyle = paint;
    ctx.lineWidth = thickness;
    ctx.stroke();
  }
  if (clear) {
    line(ctx, -r * .44, 0, -r * .12, r * .32, color, 3);
    line(ctx, -r * .16, r * .32, r * .44, -r * .31, color, 3);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r * .25, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    line(ctx, r * .7, 0, r * 1.37, 0, '#05182b', 5);
    line(ctx, r * .7, 0, r * 1.37, 0, color, 3);
    ctx.rotate(Math.PI / 2);
  }
  if (reading) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(1 - m.elapsed / m.runTime));
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2.3;
    ctx.stroke();
  }
  ctx.restore();
}

export class Pitch {
  constructor(canvas, art) {
    this.art = art;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.layer = document.createElement('canvas');
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.v = layout(w, h);
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3100000 / (w * h)));
    this.canvas.width = this.layer.width = Math.round(w * ratio);
    this.canvas.height = this.layer.height = Math.round(h * ratio);
    this.ratio = ratio;
    this.home = null;
  }

  draw(m, active, moved) {
    const { ctx, layer, v, ratio, art } = this;
    const reduced = this.motion.matches;
    const signal = m.phase === 'signal';
    const home = !signal && m.defending;
    if (home !== this.home) {
      const background = layer.getContext('2d', { alpha: false });
      background.setTransform(ratio, 0, 0, ratio, 0, 0);
      stadium(background, v, art, home);
      this.home = home;
    }
    ctx.resetTransform();
    ctx.drawImage(layer, 0, 0);
    ctx.scale(ratio, ratio);
    if (!reduced) flashes(ctx, v, m.time);
    const goal = signal ? m.echo : m.posts;
    const age = signal ? Math.max(0, m.elapsed - 1.17) : m.time - moved;
    const wave = reduced ? 0 : Math.cos(age * 20) * Math.exp(-age * 5);
    const hit = !reduced && m.phase === 'result' && ['goal', 'conceded', 'late'].includes(m.outcome)
      ? { x: v.x(m.target.x), y: v.y(m.target.y), time: m.elapsed } : null;
    frame(ctx, v, goal, wave, hit);
    pose(ctx, v, m, goal, reduced);
    if (!signal) {
      taker(ctx, v, m, reduced);
      ball(ctx, art, v, m, reduced);
      if (m.phase === 'set') handles(ctx, v, goal, active);
      reticle(ctx, v, m);
    }
    reeds(ctx, v, m, reduced);
  }
}
