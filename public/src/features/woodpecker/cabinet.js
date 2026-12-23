import { HEIGHT, WIDTH, SHOOTER, canPeck, clamp, distance, forecast, nestOpen } from './physics.js';

const TAU = Math.PI * 2;
const assets = ['cabinet', 'rail', 'flipper', 'kicker', 'garland', 'nest', 'plunger',
  'bird', 'fly', 'peck', 'acorn', 'hole', 'bumper'];

export async function loadArt() {
  const art = {};
  await Promise.all(assets.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function sprite(ctx, image, x, y, w, h = w) {
  ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
}

function circle(ctx, x, y, r, fill, line, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function glow(ctx, x, y, r, color = '#ffdb56') {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color + '00');
  circle(ctx, x, y, r, gradient);
}

function shadow(ctx, radius = 6, depth = 6) {
  ctx.shadowColor = '#2b1004b8';
  ctx.shadowBlur = radius * ctx.getTransform().a;
  ctx.shadowOffsetY = depth * ctx.getTransform().a;
}

function arrow(ctx, x, y, a, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(-size * .73, -size);
  ctx.lineTo(size * .75, 0);
  ctx.lineTo(-size * .73, size);
  ctx.lineTo(-size * .25, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#5d240c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function rail(ctx, bar, art) {
  ctx.save();
  shadow(ctx);
  ctx.translate(bar.x, bar.y);
  if (bar.dx < 0) ctx.scale(-1, 1);
  ctx.rotate(Math.atan2(bar.dy, Math.abs(bar.dx)));
  const length = Math.hypot(bar.dx, bar.dy);
  const end = bar.flipper ? 11 : bar.r;
  ctx.drawImage(bar.flipper ? art.flipper : art.rail,
    -bar.r, -bar.r, length + bar.r + end, 2 * bar.r);
  ctx.restore();
}

function drain(ctx) {
  ctx.save();
  const rim = ctx.createLinearGradient(0, 732, 0, 791);
  for (const [k, color] of [[0, '#471702'], [.22, '#ffd471'], [.65, '#763512'], [1, '#fff396']]) {
    rim.addColorStop(k, color);
  }
  ctx.beginPath();
  ctx.roundRect(233, 737, 132, 46, 23);
  ctx.fillStyle = '#220e08';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(241, 741, 116, 31, 16);
  ctx.fillStyle = '#0e0805';
  ctx.fill();
  for (let i = 0; i < 2; i++) arrow(ctx, 299, 691 + i * 17, Math.PI / 2, 11, '#b53415');
  ctx.restore();
}

function sunburst(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  circle(ctx, 0, 0, s.r + 8, '#9434134a', '#943413bf', 2);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(TAU / 16);
    ctx.beginPath();
    ctx.moveTo(-3, s.r + 11);
    ctx.lineTo(0, s.r + (i % 2 ? 17 : 24));
    ctx.lineTo(3, s.r + 11);
    ctx.fillStyle = '#903715b5';
    ctx.fill();
  }
  ctx.restore();
}

function backdrop(ctx, table, art) {
  ctx.drawImage(art.cabinet, 0, 0, WIDTH, HEIGHT);
  ctx.save();
  const slot = ctx.createLinearGradient(527, 0, 628, 0);
  slot.addColorStop(0, '#5420049e');
  slot.addColorStop(.5, '#6e280f14');
  slot.addColorStop(1, '#59200499');
  ctx.fillStyle = slot;
  ctx.fillRect(526, 318, 103, 445);
  for (let i = 0; i < 3; i++) arrow(ctx, SHOOTER.x, 450 + 30 * i, -Math.PI / 2, 19, '#d45420');
  ctx.restore();
  drain(ctx);
  for (const s of table.stars) sunburst(ctx, s);
  for (const bar of table.rails) rail(ctx, bar, art);
  ctx.save();
  shadow(ctx, 10, 8);
  sprite(ctx, art.nest, table.nest.x, table.nest.y, 155);
  sprite(ctx, art.garland, 133, 764, 170, 99);
  ctx.scale(-1, 1);
  sprite(ctx, art.garland, -465, 763, 130, 76);
  ctx.restore();
}

function nestLabel(ctx, run) {
  const { table, banks } = run;
  const required = table.banks - banks;
  ctx.save();
  ctx.translate(table.nest.x, table.nest.y + 53);
  const w = required > 0 ? 120 : 90;
  const open = nestOpen(run);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -16, w, 32, 10);
  ctx.fillStyle = required > 0 ? '#61270e' : '#124735';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#481c05';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = open ? '#ffef86' : '#e5a243';
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#fff2bb';
  ctx.textAlign = 'center';
  ctx.font = '800 19px Solway, Georgia, serif';
  ctx.fillText(required > 0 ? required + (required === 1 ? ' BANK' : ' BANKS') : 'NEST', 0, 7);
  for (const x of [-w / 2 + 8, w / 2 - 8]) circle(ctx, x, 0, 3, open ? '#daff89' : '#ffc65a');
  ctx.restore();
}

function reticle(ctx, p, valid, pulse) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const color = valid ? '#fffce0' : '#ffc9ad';
  const radius = 28 + pulse * 3;
  circle(ctx, 0, 0, radius, valid ? '#263d2377' : '#7d1a07b0', '#481802', 6);
  circle(ctx, 0, 0, radius, null, color, 3);
  circle(ctx, 0, 0, 5, color, '#361001', 2);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#411b0a';
    ctx.fillRect(-3.5, radius - 10, 7, 20);
    ctx.fillStyle = color;
    ctx.fillRect(-1.5, radius - 8, 3, 16);
  }
  ctx.restore();
}

function trajectory(ctx, prediction, run, moving, time) {
  const { points, phase } = prediction;
  const color = phase === 'won' ? '#b6ff90' : '#fffacf';
  const end = moving ? 14 : run.phase === 'ready' ? 43 : 69;
  ctx.save();
  for (let i = 2; i < Math.min(points.length, end); i++) {
    const { x, y, vx, vy, type } = points[i];
    if (type === 'won' || type === 'catch') break;
    ctx.globalAlpha = Math.min(1, (end - i) / 7) * (moving ? .7 : 1);
    if (type) {
      circle(ctx, x, y, 7, '#ffb933', '#622d11', 2);
    } else if (i % 10 === 5 || (i === 2 && run.phase === 'caught')) {
      arrow(ctx, x, y, Math.atan2(vy, vx), i === 2 ? 12 : 8, color);
    } else {
      const pulse = .5 + .5 * Math.cos(i * .63 - time * 6);
      circle(ctx, x, y, 3.6 + pulse, color, '#522203ce', 2.5);
    }
  }
  ctx.restore();
}

function burst(ctx, event, age) {
  const wood = event.type === 'peck';
  const win = event.type === 'won';
  const t = (age - (wood ? .1 : 0)) / (win ? 1.35 : .43);
  if (t < 0 || t >= 1) return;
  ctx.save();
  ctx.translate(event.x, event.y);
  ctx.globalAlpha = 1 - t * t;
  if (!wood) circle(ctx, 0, 0, (28 + t * 50) * (win ? 1.4 : 1), null, '#fff69b', 4 * (1 - t));
  const count = win ? 54 : wood ? 26 : 13;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const radius = 13 + (1 - (1 - t) ** 2) * (35 + i * 13 % 57) * (win ? 2.8 : 1);
    ctx.save();
    ctx.translate(Math.sin(angle) * radius, Math.cos(angle) * radius + t * t * (win ? 235 : 46));
    ctx.rotate(angle + 6 * t);
    ctx.fillStyle = wood ? ['#fff0ab', '#a2531e', '#e59a48'][i % 3] : i % 2 ? '#ffda47' : '#fffbd5';
    ctx.fillRect(-2, -6, 4, 12);
    if (!wood && i % 3 === 0) ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }
  ctx.restore();
}

export class Cabinet {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.base = document.createElement('canvas');
    this.art = art;
    this.time = 0;
  }

  reset(game) {
    this.game = game;
    this.events = [];
    this.trail = [];
    this.pull = 0;
    this.hover = null;
    this.bird = { ...game.cursor };
    this.invalidate();
    this.resize();
  }

  resize() {
    const scale = clamp(this.canvas.clientWidth * devicePixelRatio / WIDTH, .85, 2);
    if (scale === this.scale && this.table === this.game.run.table) return;
    this.scale = scale;
    this.table = this.game.run.table;
    this.canvas.width = this.base.width = Math.round(WIDTH * scale);
    this.canvas.height = this.base.height = Math.round(HEIGHT * scale);
    const ctx = this.base.getContext('2d');
    for (const c of [ctx, this.ctx]) {
      c.scale(this.canvas.width / WIDTH, this.canvas.height / HEIGHT);
      c.imageSmoothingQuality = 'high';
    }
    backdrop(ctx, this.table, this.art);
  }

  effect(type, p) {
    this.events.push({ type, x: p.x, y: p.y, start: this.time });
    this.invalidate();
  }

  invalidate() { this.path = null; }

  drawBird(ctx, dt, reduced, target) {
    const { game, art, bird } = this;
    const hit = this.events.findLast(e => e.type === 'peck' && this.time - e.start < .43);
    const age = hit ? this.time - hit.start : 1;
    const perch = hit ?? target ?? { x: 224, y: 635 };
    const side = perch.x < 220 ? -1 : 1;
    const blend = reduced ? 1 : Math.min(1, dt * (hit ? 24 : 17));
    bird.x += (perch.x - bird.x) * blend;
    bird.y += (perch.y - bird.y) * blend;
    const flying = !reduced && distance(bird, perch) > 6;
    const striking = hit && !flying && (reduced || Math.cos((age - .13) * 60) > -.2);
    const pose = striking ? art.peck : flying ? art.fly : art.bird;
    const scale = .235;
    const foot = striking ? [169, 382] : flying ? [182, 424] : [200, 467];
    const x = bird.x - side * (striking ? 43 : 53);
    const y = Math.max(striking ? 85 : 115, bird.y - (flying ? 25 : striking ? 5 : 1));
    ctx.save();
    if (distance({ x, y: y - 42 }, game.run.ball) < 70 && !hit) ctx.globalAlpha = .46;
    ctx.translate(x, y);
    ctx.scale(side, 1);
    if (!reduced) {
      if (flying) ctx.rotate(Math.sin(this.time * 32) * .13);
      else if (!hit) ctx.scale(1, 1 + Math.sin(this.time * 3.4) * .014);
    }
    ctx.fillStyle = '#38190677';
    ctx.beginPath();
    ctx.ellipse(-3, 0, 33, 8, 0, 0, TAU);
    ctx.fill();
    ctx.shadowColor = '#240d03aa';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = flying ? 12 : 5;
    ctx.drawImage(pose, -foot[0] * scale, -foot[1] * scale, pose.width * scale, pose.height * scale);
    ctx.restore();
  }

  paint(dt, reduced) {
    this.time += dt;
    const { game, ctx, art, time } = this;
    const { run } = game;
    const { ball, holes, table, phase } = run;
    const clock = reduced ? 0 : time;
    this.events = this.events.filter(e => time - e.start < 1.45);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(this.base, 0, 0, WIDTH, HEIGHT);
    if (!reduced) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 13; i++) {
        ctx.globalAlpha = .15 + .36 * Math.max(0, Math.cos(clock * 3 - i * .7));
        for (const x of [47, 672]) glow(ctx, x, 102 + i * 50, 35, '#ff9b28');
      }
      ctx.restore();
    }
    if (nestOpen(run)) {
      const { x, y } = table.nest;
      circle(ctx, x, y, 34 + Math.sin(clock * 4) * 2, '#9adb3938', '#ffed7c', 3);
      if (phase === 'won') glow(ctx, x, y, 108);
    }
    const shot = this.events.findLast(e => e.type === 'launch');
    const spring = shot && !reduced ? Math.max(0, 1 - (time - shot.start) * 5) : 0;
    const offset = this.pull - spring * 22;
    ctx.drawImage(art.plunger, SHOOTER.x - 33, SHOOTER.y + 18 + offset, 66, 214 - offset * .6);

    const springSize = p => {
      if (reduced) return 1;
      const hit = this.events.findLast(e => e.x === p.x && e.y === p.y &&
        ['bank', 'bump', 'star'].includes(e.type));
      if (!hit) return 1;
      const age = time - hit.start;
      return 1 - .24 * Math.sin(age * 47) * Math.exp(-age * 11);
    };
    ctx.save();
    shadow(ctx, 9, 7);
    for (const s of table.stars) sprite(ctx, art.kicker, s.x, s.y, (s.r * 2 + 2) * springSize(s));
    ctx.restore();
    holes.forEach((h, i) => {
      const fresh = this.events.findLast(e => e.type === 'peck' && e.x === h.x && e.y === h.y);
      const cut = fresh && !reduced ? clamp((time - fresh.start - .07) * 8, .01, 1) : 1;
      const pop = this.events.findLast(e => e.type === 'eject' && e.x === h.x && e.y === h.y);
      const rising = pop && !reduced ? clamp((time - pop.start) * 5, 0, 1) : 1;
      const capped = h.caught && (i !== run.source || phase !== 'caught');
      if (!capped || rising < 1) sprite(ctx, art.hole, h.x, h.y, 81 * cut);
      if (capped) {
        if (h.lit) circle(ctx, h.x, h.y, 38, '#ffdb3a', '#fffde1', 3);
        const size = 70 * (rising + .35 * Math.sin(Math.PI * rising)) * springSize(h);
        ctx.save();
        shadow(ctx);
        sprite(ctx, art.bumper, h.x, h.y, size);
        ctx.restore();
      }
    });

    if (!game.done) {
      if (!this.path || game.moving) this.path = forecast(run, game.moving ? .84 : 3.2);
      trajectory(ctx, this.path, run, game.moving, clock);
    }
    nestLabel(ctx, run);
    const target = game.targeting ? game.cursor : null;
    if (target) reticle(ctx, target, canPeck(run, target), Math.cos(clock * 4));
    if (this.hover && !game.done && !game.aiming && game.remaining &&
        (!target || distance(target, this.hover) > 42) && canPeck(run, this.hover)) {
      circle(ctx, this.hover.x, this.hover.y, 30, '#ffd05a55', '#fff3cf', 2);
    }
    this.drawBird(ctx, dt, reduced, target);

    if (game.moving && !reduced) {
      this.trail.push({ x: ball.x, y: ball.y, start: time });
      this.trail = this.trail.filter(p => time - p.start < .15);
      for (const p of this.trail) circle(ctx, p.x, p.y, 14 * (1 - (time - p.start) / .15), '#ffe98835');
    } else this.trail = [];
    const size = phase === 'caught' ? 40 : phase === 'won' ? 44 : 49;
    const y = ball.y + (phase === 'ready' ? this.pull : 0);
    ctx.save();
    ctx.translate(ball.x, y);
    if (phase === 'lost') ctx.globalAlpha = .35;
    if (phase !== 'rolling') glow(ctx, 0, 0, 47);
    shadow(ctx, 5, 5);
    if (phase !== 'won') ctx.rotate(ball.spin);
    sprite(ctx, art.acorn, 0, 0, size);
    ctx.restore();
    if (!reduced) {
      for (const e of this.events) {
        if (['peck', 'catch', 'eject', 'star', 'bump', 'bank', 'won'].includes(e.type)) {
          burst(ctx, e, time - e.start);
        }
      }
    }
  }
}
