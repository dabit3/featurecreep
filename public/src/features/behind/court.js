import { DELAY, HZ, WARNING, distance, poseAt } from './chase.js';
import { projection } from './projection.js';
import { lighting, pool, reflect } from './light.js';

const TAU = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));
const fract = n => n - Math.floor(n);
const paw = new Path2D('M-5 2Q0-8 5 2Q10 10 0 7Q-10 10-5 2M-2-6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M6-6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M-6-2a2 2.6 0 1 1-4 0a2 2.6 0 1 1 4 0M10-2a2 2.6 0 1 1-4 0a2 2.6 0 1 1 4 0');

export async function loadArt() {
  const art = {};
  const names = ['cat', 'shadow', 'coin', 'daruma', 'daruma-left', 'daruma-right', 'court', 'portrait'];
  await Promise.all(names.map(async key => {
    const img = new Image();
    img.src = new URL(`./art/${key}.webp`, import.meta.url);
    await img.decode();
    art[key] = img;
  }));
  return art;
}

function ring(ctx, x, y, r, color, alpha, width = 0.035, start = 0, arc = TAU) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, r, 0.85 * r, 0, start, start + arc);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function gleam(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r * 0.65, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r * 0.65, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

function weather(ctx, view, light, time) {
  const { wide, deep } = view;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? wide + 0.44 : -0.44;
    const y = deep * (0.15 + Math.floor(i / 2) * 0.35);
    const flame = 0.17 + 0.06 * Math.sin(time * 3 + i) + 0.03 * Math.sin(time * 8 + i);
    pool(ctx, light.lamp, x, y, 3.8, 3.8, flame);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 24; i++) {
    const t = time * 0.84 + i * 0.54;
    const f = fract(t);
    const n = Math.floor(t) + 43 * i;
    const x = fract(0.61803 * n) * wide;
    const y = fract(0.39173 * n) * deep;
    ring(ctx, x, y, 0.028 + f * 0.39, '#b4eaff', 0.3 * (1 - f) ** 2, 0.018);
    if (f < 0.2) ring(ctx, x, y, 0.15 * f, '#fffaf2', 0.4 * (1 - 5 * f), 0.04);
  }
}

function tracks(ctx, run, view, reduced) {
  for (const mark of run.marks) {
    const { x, y } = view.point(mark);
    const age = (run.tick - mark.tick) / HZ;
    ctx.save();
    ctx.translate(x, y);
    if (!reduced && age < 0.45) {
      ring(ctx, 0, 0, 0.23 + age * 0.9, '#c5efff', 0.52 * (1 - age / 0.45), 0.021);
    }
    ctx.rotate(view.direction(mark.angle) + Math.PI / 2);
    ctx.translate(mark.side * 0.116, 0);
    const scale = age > 3.8 ? 0.015 : 0.013;
    ctx.scale(scale, scale);
    ctx.globalAlpha = age > 3.8 ? 0.84 : 0.55;
    ctx.fillStyle = age > 3.8 ? '#d699ff' : '#afdaea';
    ctx.fill(paw);
    ctx.restore();
  }
  if (!run.shadow && run.tick) {
    const start = view.point(poseAt(run, 0));
    const f = run.tick / DELAY;
    ring(ctx, start.x, start.y, 0.54, '#341f50', 0.7, 0.075);
    ring(ctx, start.x, start.y, 0.54, '#ce92ff', 0.95, 0.064, -Math.PI / 2, f * TAU);
    if (f > 0.65) {
      const t = fract(f * 10);
      ring(ctx, start.x, start.y, 0.55 + t * 0.55, '#c383fc', 1 - t);
    }
  }
}

function doll(ctx, art, light, d, tick, reduced) {
  const since = (tick - d.lands) / HZ;
  const hit = (tick - d.hit) / HZ;
  const r = d.r;
  if (!d.solid) {
    const f = 1 + (tick - d.lands) / WARNING;
    pool(ctx, light.lamp, 0, 0, 3 * r, 3 * r, 0.45);
    ring(ctx, 0, 0, r, '#ff452e', 1, 0.06);
    ring(ctx, 0, 0, r * (2 - f), '#ffc5a0', 0.7, 0.036);
    const fall = reduced ? 0 : clamp((f - 0.68) / 0.32);
    const size = r * (1.2 + 1.08 * fall);
    const rise = 0.7 * Math.sin(fall * Math.PI);
    ctx.globalAlpha = 0.35 + 0.32 * f + 0.33 * fall;
    ctx.drawImage(art.daruma, -size / 2, -size * (0.5 + 0.183 * fall) - rise, size, size);
    ctx.globalAlpha = 1;
    return;
  }
  const bounce = reduced ? 0 : Math.sin(since * 24) * Math.exp(-since * 8);
  const tilt = reduced ? 0 : Math.sin(hit * 29) * Math.exp(-hit * 6);
  const turn = Math.sin(d.x * 2.71);
  const face = turn > 0.5 ? art['daruma-left'] : turn < -0.5 ? art['daruma-right'] : art.daruma;
  const size = 2.28 * r;
  pool(ctx, light.shade, 0.24, 0.14, size * 1.65, size, 0.72);
  reflect(ctx, face, 0, 0, face.width, size, -size * 0.98, tick / HZ + d.x);
  pool(ctx, light.shade, 0, 0.13, size, size * 0.67, 0.85);
  ctx.translate(0, -size * 0.183 - bounce * 0.18);
  ctx.rotate(tilt * 0.41 + 0.07 * Math.sin(d.x * 11));
  ctx.scale(1 - 0.12 * bounce, 1 + 0.18 * bounce);
  ctx.drawImage(face, -size / 2, -size / 2, size, size);
}

function coin(ctx, art, light, time, reduced) {
  const cell = art.coin.width / 8;
  const frame = Math.floor(time * 21) % 32;
  const sx = (frame % 8) * cell;
  const sy = Math.floor(frame / 8) * cell;
  const lift = 0.2 + 0.065 * Math.sin(time * 4);
  ctx.globalCompositeOperation = 'lighter';
  pool(ctx, light.gold, 0, 0.12, 3.5, 3, 0.96);
  pool(ctx, light.lamp, 0, -lift, 2.1, 2.1, 0.49);
  ctx.globalCompositeOperation = 'source-over';
  reflect(ctx, art.coin, sx, sy, cell, 0.96, -1 - lift, time);
  const pulse = reduced ? 0.5 : fract(time * 0.83);
  ring(ctx, 0, 0.1, 0.5 + pulse * 0.54, '#ffd15b', 0.95 * (1 - pulse));
  ctx.drawImage(art.coin, sx, sy, cell, cell, -0.48, -0.48 - lift, 0.96, 0.96);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + time;
    const f = 0.5 + 0.5 * Math.sin(time * 5 + i * 7);
    gleam(ctx, 0.56 * Math.cos(a), 0.56 * Math.sin(a) - lift, 0.16 * f, '#ffefac');
  }
}

function cat(ctx, img, light, actor, angle, shadow, time) {
  const cell = 160;
  const row = (Math.round(angle / TAU * 16) % 16 + 16) % 16;
  const column = actor.moving ? 1 + Math.floor(fract(actor.stride / 1.92) * 10) : 0;
  const size = 2.5;
  ctx.globalCompositeOperation = 'lighter';
  if (shadow) {
    pool(ctx, light.purple, 0, 0.05, 3.8, 3.5, 1);
    pool(ctx, light.halo, 0, -0.18, 1.9, 1.9, 0.48 + 0.13 * Math.sin(time * 8));
  }
  ctx.globalCompositeOperation = 'source-over';
  pool(ctx, light.shade, 0.16, 0.13, 1.8, 1.07, 0.78);
  reflect(ctx, img, column * cell, row * cell, cell, size, -1.76, time);
  ctx.rotate(angle);
  pool(ctx, light.shade, 0, 0, 1.52, 0.78, 0.92);
  ctx.rotate(-angle);
  ctx.drawImage(img, column * cell, row * cell, cell, cell, -size / 2, -size / 2, size, size);
}

function smoke(ctx, light, trail, tick, view) {
  if (trail.length < 2) return;
  const points = trail.map(p => view.point(p));
  ctx.lineCap = 'round';
  for (let strand = 0; strand < 3; strand++) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const { x, y } = points[i];
      const f = (tick - trail[i].tick) / (HZ * 0.46);
      const curl = Math.sin(0.06 * tick + i * 0.64 + 2 * strand) * f * 0.22;
      ctx.lineTo(x + curl, y - f * 0.42 + curl);
    }
    const fade = 1 - (tick - trail.at(-1).tick) / (HZ * 0.46);
    ctx.lineWidth = 0.07 - strand * 0.02;
    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = strand === 2 ? '#9b54eb' : '#100b1e';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < trail.length; i++) {
    const point = trail[i];
    const f = (tick - point.tick) / HZ / 0.46;
    const { x, y } = points[i];
    const size = (1 - f) * 1.15;
    pool(ctx, light.halo, x, y - f * 0.4, size * 1.4, size * 1.4, 0.42 * (1 - f));
    pool(ctx, light.shade, x + 0.12 * Math.sin(f * 9), y - f * 0.4, size, size, 0.91 * (1 - f));
  }
}

function burst(ctx, event, tick, view, reduced) {
  const { x, y } = view.point(event);
  const f = (tick - event.tick) / HZ / 0.65;
  const gold = event.kind === 'coin';
  const color = gold ? '#ffe079' : event.kind === 'awaken' ? '#d999ff' : '#ffac87';
  if (!reduced) {
    ring(ctx, x, y, 0.4 + Math.sqrt(f), color, (1 - f) ** 2, 0.065);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = (0.25 + 1.6 * f) * (0.54 + fract(i * 0.718));
      gleam(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r - 1.4 * f * (1 - f), (1 - f) * 0.16, color);
    }
  }
  if (gold) {
    ctx.globalAlpha = clamp(3 * (1 - f));
    ctx.font = '0.53px Knewave, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 0.09;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#311127';
    const high = Math.max(0.5, y - 0.65 - f * 0.85);
    ctx.strokeText('+1', x, high);
    ctx.fillText('+1', x, high);
    ctx.globalAlpha = 1;
  }
}

export function makeCourt(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const light = lighting();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let view, scale;
  const effects = [];
  const trail = [];

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    scale = Math.min(devicePixelRatio, 2, Math.sqrt(2200000 / (width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    view = projection(width, height);
  }

  function show(kind, point, tick) {
    if (['coin', 'land', 'awaken', 'vanish'].includes(kind)) effects.push({ ...point, kind, tick });
  }

  function draw(run, target, idleTime = 0) {
    const { tick } = run;
    const t = reduced.matches ? 0 : tick / HZ + idleTime;
    const { x, y, unit, left, top, w, h, tall } = view;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const floor = tall ? art.portrait : art.court;
    if (left > 1 || top > 1) {
      ctx.fillStyle = '#070915';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 0.22;
      ctx.drawImage(floor, 0, 0, canvas.width / scale, canvas.height / scale);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(floor, left, top, w, h);
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    if (!reduced.matches) weather(ctx, view, light, t);
    tracks(ctx, run, view, reduced.matches);
    if (target && distance(run.cat, target) > 0.4) {
      const p = view.point(target);
      ring(ctx, p.x, p.y, 0.2, '#fff7e9', 0.8);
    }
    const sprites = [...run.dolls, run.coin, run.cat];
    if (run.shadow) {
      if (!reduced.matches && run.shadow.moving && tick - (trail.at(-1)?.tick ?? 0) >= 3) {
        trail.push({ x: run.shadow.x, y: run.shadow.y, tick });
      }
      while (trail.length && tick - trail[0].tick > HZ * 0.46) trail.shift();
      smoke(ctx, light, trail, tick, view);
      sprites.push(run.shadow);
    }
    sprites.sort((a, b) => tall ? a.x - b.x : a.y - b.y);
    for (const sprite of sprites) {
      const p = view.point(sprite);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (sprite === run.coin) coin(ctx, art, light, t, reduced.matches);
      else if (sprite.r) doll(ctx, art, light, sprite, tick, reduced.matches);
      else {
        const shadow = sprite === run.shadow;
        cat(ctx, shadow ? art.shadow : art.cat, light, sprite, view.direction(sprite.angle), shadow, t);
      }
      ctx.restore();
    }
    while (effects.length && tick - effects[0].tick >= HZ * 0.65) effects.shift();
    for (const e of effects) burst(ctx, e, tick, view, reduced.matches);
  }

  return {
    draw, resize, show,
    reset() { effects.length = 0; trail.length = 0; resize(); },
    target: (x, y) => view.target(x, y),
    keys: (x, y) => view.keys(x, y),
  };
}
