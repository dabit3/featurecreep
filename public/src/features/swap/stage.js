import { ease, glow, mix, sparkle, unit } from './paint.js';
import { partner, soloist } from './players.js';
import { apparatus, milk, musicStand } from './props.js';

export async function loadArt() {
  const names = [
    'stage', 'portrait', 'goalie', 'violinist', 'fiddleArm', 'soloArm', 'catch', 'solo', 'bow',
    'launch', 'dive', 'glove', 'miss', 'grace', 'discord', 'fiddle', 'glass', 'empty', 'pedestal',
    'stand', 'mouse', 'pendulum', 'balloon', 'swan', 'bird',
  ];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

function dust(ctx, time, width) {
  for (let i = 1; i < 97; i++) {
    const x = Math.sin(i * 317) * width * .36 + 9 * Math.cos(i + time);
    const y = -((i * 443 + time * 6) % 485);
    const r = i % 7 ? 1 : 1.7;
    ctx.globalAlpha = .2 + .19 * Math.sin(i * 7 + time * 1.4);
    ctx.fillStyle = '#ffe094';
    ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;
}

function flash(ctx, t, { x, y }, won) {
  const pulse = Math.sin(unit((t - 790) / 565) * Math.PI);
  if (!pulse) return;
  ctx.save();
  ctx.globalAlpha = pulse;
  glow(ctx, x, y - 49, 82, 80, won ? '#ffcb4c9a' : '#ff8c454f');
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * i * .154;
    const r = (56 + i % 4 * 6) * (1 + (t - 890) / 880);
    sparkle(ctx, x + Math.sin(a) * r, y - 40 + Math.cos(a) * r, 2 + i % 8);
  }
  ctx.restore();
}

export function stage(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let width, height, floor, scale;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 3, Math.sqrt(2300000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    scale = Math.min(canvas.height / 640, canvas.width / 786);
    width = canvas.width / scale;
    height = canvas.height / scale;
    floor = height * (width / height < 1.27 ? .867 : .832);
  }

  function draw(run, clock, reduced) {
    const { act, phase, finale: t, exhibit } = run;
    const tight = unit((1070 - width) / 284);
    const x = mix(252, 228, tight);
    const sway = reduced ? 0 : clock * .00185;
    const freeze = reduced || act?.missed ? 0 : ease((t - 430) / 400) - ease((t - 1140) / 540);
    const zoom = 1 + freeze * (.14 - .08 * tight);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, floor * scale);
    ctx.translate(0, -178);
    ctx.scale(zoom, zoom);
    ctx.translate(0, 178);
    ctx.drawImage(width / height < 1.27 ? art.portrait : art.stage, -width / 2, -floor, width, height);
    if (exhibit.prop !== 'mouse') {
      const beam = { swan: '#3e96d553', balloon: '#e3675336', pendulum: '#624aa851' };
      glow(ctx, 0, -225, 515, 296, beam[exhibit.prop]);
    }
    if (freeze) {
      ctx.fillStyle = 'rgba(9, 2, 1,' + freeze * .3 + ')';
      ctx.fillRect(-width / 2, -floor, width, height);
      glow(ctx, -50, -144, 381, 243, '#ffce7361');
    }
    dust(ctx, sway, width);
    const target = apparatus(ctx, art, run, sway);
    partner(ctx, art, run, x, sway);
    musicStand(ctx, art, run, -92 + tight * 9);
    const grip = soloist(ctx, art, run, x, sway, target);
    milk(ctx, art, run, target, sway, grip);
    if (phase === 'swap' && !act.missed && !reduced) flash(ctx, t, target, act.won);
  }

  function snapshot() {
    // Crop the actual stage framebuffer, keeping the full cast on narrow screens.
    const w = Math.min(width, 1020);
    const h = w / 1.98;
    const sx = (width - w) / 2;
    const sy = floor - h + 45;
    return [canvas, sx * scale, sy * scale, w * scale, h * scale];
  }

  resize();
  return { draw, resize, snapshot };
}
