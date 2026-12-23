import { nameAt, edible, neighbors } from './towns.js';
import { mix, pathPoint, smooth } from './projection.js';
import { paintTown, ellipse, glow, shadow, standing, gelato } from './miniatures.js';

const tau = 2 * Math.PI;

function stop(ctx, node, s, pulse, active, chosen, eat) {
  const { x, y } = node;
  const r = Math.max(active ? 8 : 5, s * (active ? .071 : .047));
  const color = eat ? '#c33832' : node.tunnel ? '#b64c16' : '#056763';
  shadow(ctx, x, y + .32 * r, 1.45 * r, r);
  if (active) {
    glow(ctx, x, y, r * (2.65 + pulse * .35), '#fffebd');
    ctx.strokeStyle = chosen ? '#fffbd0' : '#fffbd0bc';
    ctx.lineWidth = Math.max(1.6, r * .16);
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1.28 + pulse * .32), r * (1.03 + pulse * .24), 0, 0, tau);
    ctx.stroke();
  }
  ellipse(ctx, x, y + r * .17, r, .81 * r, '#774022');
  ellipse(ctx, x, y, r, .81 * r, active ? '#fff5c2' : '#e4b170');
  ellipse(ctx, x, y, .78 * r, .63 * r, active ? color : '#a36235');
  ellipse(ctx, x, y, r * .4, r * .33, chosen ? '#ffde69' : '#fff3ce');
}

function flag(ctx, view, node, text, red) {
  const size = Math.max(12, Math.min(18, view.scale * .056));
  ctx.font = '700 ' + size + 'px "Atlas Print", sans-serif';
  const w = ctx.measureText(text).width + 1.56 * size, h = size * 1.92;
  const x = Math.max(w * .5 + 3, Math.min(node.x, view.width - w * .5 - 3));
  const y = Math.max(h + 3, node.y - Math.max(19, view.scale * .12));
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = red ? '#ac3130' : '#084a4e';
  ctx.strokeStyle = '#fff2ca';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h, size * .54);
  ctx.stroke();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, -1);
  ctx.lineTo(0, 7);
  ctx.lineTo(6, -1);
  ctx.fill();
  ctx.fillStyle = '#fff9de';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -.52 * h);
  ctx.restore();
}

function courier(ctx, view, state, walk, tick) {
  const { nodes, models, scale: s } = view;
  const to = nodes[state.at], from = walk ? nodes[walk.from] : to;
  const t = walk ? walk.t : 1;
  const p = walk ? pathPoint(view, from, to, smooth(t)) : to;
  const step = Math.abs(Math.sin(t * Math.PI * 4));
  const hop = walk ? step * .027 : .003 * Math.sin(tick / 470);
  const height = Math.max(25, s * .296);
  shadow(ctx, p.x, p.y, height * .49, height * .15);
  ctx.save();
  ctx.translate(p.x, p.y - s * hop);
  if (walk ? from.x > to.x : to.x > view.cx) ctx.scale(-1, 1);
  ctx.rotate(walk ? -.05 * Math.sin(t * tau * 2) : 0);
  standing(ctx, step > .44 ? models.step : models.traveler, 0, 0, height);
  ctx.restore();
  if (walk || to.goal) return;
  const y = p.y - height - 7 + Math.sin(tick / 270) * 2;
  const r = Math.min(8, height * .17);
  ctx.beginPath();
  ctx.moveTo(p.x - r, y - r);
  ctx.lineTo(p.x, y);
  ctx.lineTo(p.x + r, y - r);
  ctx.lineWidth = r;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff8db';
  ctx.stroke();
  ctx.lineWidth = r * .5;
  ctx.strokeStyle = '#cb3831';
  ctx.stroke();
}

function spoon(ctx, view, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const h = size * view.scale, w = h * view.models.spoon.width / view.models.spoon.height;
  ctx.drawImage(view.models.spoon, -w * .5, -h * .15, w, h);
  ctx.restore();
}

function carve(ctx, view, state, to, t) {
  const node = view.nodes[to], s = view.scale;
  const cut = smooth((t - .12) / .52), lift = smooth((t - .44) / .56);
  if (cut < 1) gelato(ctx, view, state, node, 1 - cut);
  const x = node.x + s * mix(-.33, .09, cut), y = node.y + s * (.14 - .94 * lift);
  ctx.save();
  ctx.globalAlpha = 1 - lift;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#fff8df', '#ffe3a4', '#fae0d6'][i];
    ctx.lineWidth = (1 - cut) * .032 * s;
    ctx.beginPath();
    const r = (.08 + i * .095) * s * (1 - cut);
    ctx.ellipse(node.x, node.y, r, r * .72, 0, cut * 9 + i, cut * 9 + i + 4.3);
    ctx.stroke();
  }
  spoon(ctx, view, x, y, -2 - .65 * cut, 1.05);
  const scoop = view.models[nameAt(state, to).toLowerCase()];
  const r = s * .153 * cut;
  if (r > 0) ctx.drawImage(scoop, x - r, y - r, r * 2, r * 2);
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.4;
    const radius = s * (.008 + (i % 4) * .005);
    ellipse(ctx, node.x + Math.cos(angle) * cut * s * .31,
      node.y + Math.sin(angle) * cut * s * .18 - s * Math.sin(t * Math.PI) * .21,
      radius, radius, i % 2 ? '#ffdfa6' : '#fff4ce');
  }
  ctx.restore();
}

function confetti(ctx, view, age) {
  const p = view.nodes.at(-1);
  const colors = ['#e94245', '#29a393', '#ffca44', '#fff4c2', '#ee78ad'];
  ctx.save();
  ctx.globalAlpha = 1 - smooth((age - .55) / .45);
  for (let i = 0; i < 64; i++) {
    const a = i * 2.4, size = view.scale * .025;
    const spread = (1 - (1 - age) ** 3) * view.scale * (.33 + (i % 6) * .12);
    const x = p.x + Math.cos(a) * spread;
    const y = p.y - Math.abs(Math.sin(a)) * spread + age ** 2 * view.scale * 1.7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + age * 12);
    ctx.fillStyle = colors[i % 5];
    ctx.fillRect(0, 0, size, size * .55);
    ctx.restore();
  }
  ctx.restore();
}

// Keep the town in its own layer: footsteps and candlelight need neither
// a second pass over the masonry nor a full-size bitmap copy each frame.
export function diorama(canvas, still, models) {
  const ctx = canvas.getContext('2d');
  const base = still.getContext('2d');
  let lastView;
  return function draw(view, state, { tick, motion, target, eat, hint, wonAt }) {
    const { width, height, nodes, scale: s } = view;
    if (lastView !== view) {
      lastView = view;
      const ratio = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = still.width = Math.round(width * ratio);
        canvas.height = still.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      base.setTransform(ratio, 0, 0, ratio, 0, 0);
      base.clearRect(0, 0, width, height);
      paintTown(base, { ...view, models }, state);
    }
    view = { ...view, models };
    ctx.clearRect(0, 0, width, height);
    const pulse = .5 + .5 * Math.sin(tick / 266);
    const next = neighbors(state), goal = nodes.at(-1);
    glow(ctx, goal.x, goal.y - s * .215, s * (.135 + pulse * .025), '#ffbd44a3');
    for (const node of nodes) {
      const active = eat ? edible(state, node.i) : next.includes(node.i);
      if (node.goal && !active) continue;
      stop(ctx, node, s, pulse, active && !nodes[state.at].goal, node.i === target, eat);
    }
    if (motion?.type === 'eat') carve(ctx, view, state, motion.to, motion.t);
    courier(ctx, view, state, motion?.type === 'walk' ? motion : null, tick);
    if (target !== null && !motion) {
      const node = nodes[target];
      if (eat && edible(state, target)) {
        spoon(ctx, view, node.x + .08 * s, node.y + .05 * s, node.x < view.cx ? .82 : -.82, .78);
      }
      const prefix = hint ? eat ? 'Eat ' : 'Walk to ' : '';
      flag(ctx, view, node, prefix + nameAt(state, target), eat);
    }
    if (wonAt !== null && tick - wonAt < 2100) confetti(ctx, view, (tick - wonAt) / 2100);
  };
}
