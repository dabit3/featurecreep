import { clamp, focus, smooth, track } from './skate.js';

const tau = 2 * Math.PI;
const ice = ['#d4fbff', '#96ecff', '#66dafa', '#66cbee', '#97d7ea', '#ffe87b', '#ffbd39', '#ff9528', '#ff750e', '#fc5602'];
const cut = ['#347fc0', '#3279b7', '#2a6ca9', '#326ba4', '#507394', '#c27923', '#c56413', '#bf4308', '#b43805', '#973307'];

function stroke(ctx, path, color, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke(path);
}

function spot(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function shine(ctx, x, y, size, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    ctx.quadraticCurveTo(x + Math.cos(a) * size * .1 + Math.sin(a) * size * .1,
      y + Math.sin(a) * size * .1 - Math.cos(a) * size * .1, x + Math.cos(a) * size, y + Math.sin(a) * size);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function guide(side, width) {
  const lane = new Path2D(), center = new Path2D();
  for (let i = 0; i <= 120; i++) {
    const p = track(side, i / 120);
    const outer = track(side, i / 120, width);
    center.lineTo(p.x, p.y);
    lane.lineTo(outer.x, outer.y);
  }
  for (let j = 120; j >= 0; j--) {
    const q = track(side, j / 120, -width);
    lane.lineTo(q.x, q.y);
  }
  lane.closePath();
  return { side, lane, center };
}

function lanes(ctx, guides, run) {
  for (const { lane, center, side } of guides) {
    ctx.fillStyle = '#fffac442';
    ctx.fill(lane);
    ctx.translate(1.2, 2.3);
    stroke(ctx, lane, '#fff9c6c9', 3.5);
    ctx.translate(-1.2, -2.3);
    stroke(ctx, lane, '#b0651f63', 2.7);
    ctx.setLineDash([10, 14]);
    stroke(ctx, center, '#9f5a1780', 5);
    ctx.setLineDash([]);
    for (const progress of [.26, .5, .74]) {
      if (side === -1 && run.cross || side === run.side && run.progress > progress - .04) continue;
      const { x, y, dx, dy } = track(side, progress);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      const arrow = new Path2D('M-7 -14 L8 0 -7 14');
      stroke(ctx, arrow, '#fff5c4', 13);
      stroke(ctx, arrow, side < 0 ? '#bd3321' : '#20519a', 8);
      ctx.restore();
    }
  }
}

function pin(ctx, x, y, size, side, run) {
  const active = side === run.side;
  const complete = side < 0 ? !!run.cross : run.spring > 0 || run.phase === 'spring';
  const color = side < 0 ? '#b81823' : '#143c89';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  spot(ctx, 3, 9, 48, 44, '#8b470d54');
  spot(ctx, 0, 1, 46, 45, '#ad651d');
  spot(ctx, 0, -2, 46, 45, '#fff3ba');
  const enamel = ctx.createRadialGradient(-18, -30, 4, 0, 0, 55);
  enamel.addColorStop(0, side < 0 ? '#fb5542' : '#4385cc');
  enamel.addColorStop(.83, color);
  enamel.addColorStop(1, side < 0 ? '#760515' : '#041e5b');
  spot(ctx, 0, -3, 41, 40, enamel);
  if (active && run.progress > 0) {
    ctx.beginPath();
    ctx.arc(0, -2, 52, -tau / 4, tau * (run.progress - .25));
    ctx.strokeStyle = '#fffae0';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  if (complete) {
    stroke(ctx, new Path2D('M-17 -4l12 13 24-26'), '#fff7cc', 10);
  } else {
    ctx.fillStyle = '#fffae0';
    ctx.font = '800 65px Podkova, serif';
    ctx.textAlign = 'center';
    ctx.fillText(side < 0 ? '1' : '2', 1, 17);
  }
  ctx.restore();
}

// Batch adjacent ice of the same temperature so the highlights form one
// continuous cut rather than a necklace of overlapping brush marks.
function groove(ctx, run, clock) {
  if (run.trail.length < 2) return;
  const bands = [], base = new Path2D();
  const first = run.trail[0];
  base.moveTo(first.x, first.y);
  for (let i = 1; i < run.trail.length; i++) {
    const p = run.trail[i], prev = run.trail[i - 1];
    const tint = Math.round(run.temperature(prev) * (ice.length - 1));
    if (tint !== bands.at(-1)?.tint) {
      const path = new Path2D();
      path.moveTo(prev.x, prev.y);
      bands.push({ path, tint });
    }
    bands.at(-1).path.lineTo(p.x, p.y);
    base.lineTo(p.x, p.y);
  }
  ctx.translate(1, 3);
  stroke(ctx, base, '#fffbd2de', 30);
  ctx.translate(-1, -3);
  stroke(ctx, base, '#8753238f', 29);
  for (const { path, tint } of bands) stroke(ctx, path, cut[tint], 26);
  ctx.translate(0, 2.5);
  for (const { path, tint } of bands) stroke(ctx, path, ice[tint], 20);
  ctx.translate(0, -2.5);
  stroke(ctx, base, '#fffbd894', 5);
  for (let i = 0; i < run.trail.length; i += 4) {
    const p = run.trail[i];
    const t = run.temperature(p);
    const tick = (clock * 1.55 + i * .312) % 1;
    if (t >= .65) {
      const r = 2 + 6 * tick;
      spot(ctx, p.x + Math.sin(i) * 10, p.y - 10 * tick, r, r, '#b9460b92');
      spot(ctx, p.x + Math.sin(i) * 10 - 1, p.y - 10 * tick - 1, .7 * r, .68 * r, '#ffd066');
      spot(ctx, p.x + Math.sin(i) * 10 - 2, p.y - 10 * tick - 3, .4 * r, .3 * r, '#fffcc6');
    } else {
      shine(ctx, p.x + 9 * Math.cos(i), p.y - 7, 2 + 12 * tick ** 3, '#ffffff');
    }
  }
  const center = run.trail[run.cut];
  const chill = run.chill;
  if (chill < .5) {
    spot(ctx, center.x, center.y, 24, 23, chill > 0 ? '#fff9ce' : '#d95308');
    spot(ctx, center.x, center.y, 18, 17, chill > 0 ? '#43bcfe' : '#ff9219');
    shine(ctx, center.x, center.y, 12, '#fff');
  }
}

function curls(ctx, run, clock, still) {
  if (still || run.phase !== 'skate') return;
  const { x, y, dx, dy } = run.position;
  for (let i = 0; i < 11; i++) {
    const u = (clock * 2.1 + i * .31) % 1;
    const drift = Math.sin(i * 14) * 54 * u;
    const px = x - dx * 98 * u - dy * drift, py = y - dy * 98 * u + dx * drift - 34 * Math.sin(Math.PI * u);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(i + u * 7);
    ctx.scale(1 - u * .7, 1 - u * .7);
    const curl = new Path2D('M-2 -3q7 6 9-2c1-9-17-9-18 2q0 11 16 11');
    stroke(ctx, curl, '#c98227', 8);
    ctx.translate(-1, -2);
    stroke(ctx, curl, run.bite > .74 ? '#ffb325' : '#fff6a2', 7);
    stroke(ctx, curl, '#ffffdd', 2);
    ctx.restore();
  }
}

function plate(ctx, bounds, run, clock) {
  const { x, y, w, h } = bounds;
  const inRange = run.airborne && Math.abs(run.aim) <= 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 500, h / 500);
  const target = new Path2D();
  target.arc(0, 0, 105, 0, tau);
  ctx.setLineDash([9, 10]);
  stroke(ctx, target, inRange ? '#0774c7' : '#234c9ba6', 5);
  ctx.setLineDash([]);
  if (run.airborne && !run.finished) {
    const radius = 105 - clamp(run.aim, -3, 2) * 25;
    const reticle = new Path2D();
    reticle.arc(0, 0, radius, 0, tau);
    stroke(ctx, reticle, 'white', 12);
    stroke(ctx, reticle, inRange ? '#0b91db' : '#d83325', 7);
    if (inRange) spot(ctx, 0, 0, 105, 105, '#28bff258');
  }
  shine(ctx, 0, 0, 53, '#2d559e');
  for (let i = 0; i < 4; i++) {
    ctx.rotate(tau / 4);
    shine(ctx, 45, 45, 12 + 2 * Math.sin(clock * 2), '#2d559e');
  }
  ctx.restore();
}

function breakfast(ctx, bounds, run, toast, clock, still) {
  const { x, y, w, h } = bounds;
  const heat = run.time / run.service.seconds;
  const pop = run.airborne || run.reason === 'toast';
  ctx.save();
  ctx.translate(x - .06 * w, y - .28 * h);
  ctx.rotate(.31);
  ctx.scale(w, h);
  const glow = ctx.createRadialGradient(0, -.01, 0, 0, 0, .39);
  glow.addColorStop(0, '#ff6722');
  glow.addColorStop(1, '#ff621000');
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = pop ? .08 : .32 + heat * .48 + .07 * Math.sin(clock * 8);
  ctx.scale(1, .45);
  spot(ctx, 0, 0, .39, .39, glow);
  ctx.scale(1, 1 / .45);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  const bounce = !still && run.airborne ? Math.sin(Math.PI * clamp(run.flight * 7)) : 0;
  const height = pop ? .29 + .067 * bounce : .064 + .14 * heat + .04 * run.spring;
  ctx.beginPath();
  ctx.rect(-.26, -.55, .52, .57);
  ctx.clip();
  ctx.drawImage(toast, -.238, .02 - height, .475, .42);
  ctx.fillStyle = '#53150a4a';
  ctx.fillRect(-.218, .006, .435, .014);
  ctx.restore();
}

function skater(ctx, mouse, px, py, size, pose, facing, tilt, lift) {
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(size, size);
  const shadow = ctx.createRadialGradient(0, 0, .01, 0, 0, .47);
  shadow.addColorStop(0, '#53260780');
  shadow.addColorStop(1, '#80420900');
  ctx.save();
  ctx.translate(.11, .007 + lift);
  ctx.scale(1, .24);
  ctx.globalAlpha = 1 - clamp(lift, 0, .65);
  spot(ctx, 0, 0, .47, .47, shadow);
  ctx.restore();
  ctx.scale(facing, 1);
  ctx.rotate(tilt);
  ctx.drawImage(mouse, pose % 3 * 400, Math.floor(pose / 3) * 400, 400, 400, -.5, -.92, 1, 1);
  ctx.restore();
}

function celebration(ctx, x, y, size, clock) {
  for (let i = 0; i < 15; i++) {
    const a = tau * i / 15;
    const d = size * (.52 + .17 * Math.cos(i * 4 + clock));
    const radius = size * (.07 + .05 * Math.sin(i + clock * 4));
    const px = x + d * Math.cos(a), py = y + d * Math.sin(a) - size * .38;
    shine(ctx, px, py, radius, '#c26306');
    shine(ctx, px, py - 1, radius * .86, '#fff5a3');
  }
}

// Fly the top of the silhouette along the arc. The skates follow as
// the mouse grows towards the camera, without flattening at the header.
export function launchPose(run, rink, toaster, china, width, height, still) {
  const { flight, tuck, aim, service } = run;
  const stacked = china.y - toaster.y > height * .3;
  const portrait = toaster.x < width / 2;
  const spring = smooth(clamp((run.spring - .12) / .78));
  const bow = still ? 0 : Math.sin(Math.PI * flight);
  const endSize = Math.min(china.w * .57, height * .28, 210);
  const startX = toaster.x - toaster.w * .06;
  const startY = toaster.y - toaster.h * .12;
  const launchSize = Math.min(endSize * .64, startY * .8);
  const head = startY - launchSize * .91;
  const size = rink.size + (launchSize - rink.size) * spring
    + (endSize - launchSize) * flight + endSize * .18 * bow;
  // A tuck can change the destination, never the current position.
  const lock = Math.min(tuck ?? 1, service.target + service.margin);
  const fall = smooth(clamp((flight - lock) / (1 - lock)));
  const offset = tuck !== null && Math.abs(aim) <= 1 ? aim * .16 : (aim < 0 ? -.46 : .46);
  const turn = stacked ? Math.min(width * .24, height * .48) : portrait ? 0 : width * .16;
  const lift = height * (stacked ? .18 : portrait ? .075 : .03);
  const x = rink.x + (startX - rink.x) * spring + (china.x - startX) * flight
    - bow * turn + china.w * offset * fall;
  const y = rink.y + (startY - rink.y) * spring + (china.y - endSize * .91 - head) * flight
    + (size - launchSize) * .91 * spring - bow * lift;
  const pose = run.phase === 'landed' ? 5 : tuck === null ? 3 : 4;
  const tilt = still ? 0 : run.phase === 'lost' ? .54 : -.18 * bow;
  return { x, y, size, pose, tilt, face: portrait || flight > .52 ? 1 : -1, lift: bow * 1.1 };
}

async function image(name) {
  const img = new Image();
  img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  await img.decode();
  return img;
}

export async function scene(root) {
  const [mouse, toast] = await Promise.all([image('mouse'), image('toast')]);
  const canvas = root.querySelector('#be-ice');
  const ctx = canvas.getContext('2d');
  let dish, chrome, china, guides, width, height;
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const rect = selector => {
      const { left, top, width: w, height: h } = root.querySelector(selector).getBoundingClientRect();
      return { x: left - bounds.left + w / 2, y: top - bounds.top + h / 2, w, h };
    };
    dish = rect('.be-dish');
    chrome = rect('.be-toaster');
    china = rect('.be-plate');
    const scale = Math.min(2, devicePixelRatio);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineJoin = ctx.lineCap = 'round';
  }
  function draw(run, time, still) {
    const clock = still ? 0 : time;
    ctx.clearRect(0, 0, width, height);
    const sx = dish.w * .000814, sy = dish.h * .00139;
    const x = dish.x, y = dish.y - .154 * dish.h;
    if (guides?.width !== run.service.width) {
      guides = { width: run.service.width, paths: [-1, 1].map(side => guide(side, run.service.width)) };
    }
    breakfast(ctx, chrome, run, toast, clock, still);
    plate(ctx, china, run, clock);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    lanes(ctx, guides.paths, run);
    groove(ctx, run, clock);
    curls(ctx, run, clock, still);
    ctx.restore();
    for (const side of [-1, 1]) pin(ctx, x + side * focus * sx, y, sx * .86, side, run);
    const base = Math.min(192, sx * 202, dish.h * .43);
    const p = run.position;
    let px = x + p.x * sx, py = y + p.y * sy;
    let pose = 0, lift = 0, tilt = 0, size = base, face = -1;
    if (run.spring || run.airborne) {
      ({ x: px, y: py, size, pose, face, tilt, lift } =
        launchPose(run, { x, y, size: base }, chrome, china, width, height, still));
      if (run.phase === 'landed') celebration(ctx, px, py, size, clock);
    } else if (run.phase === 'skate') {
      face = Math.sign(p.dx) || 1;
      pose = run.bite > .78 || Math.sin(clock * 8.5) < -.44 ? 2 : 1;
      tilt = .08 * Math.sin(clock * 8.5) + .05 * p.dy;
    } else if (run.phase === 'lost') {
      pose = 4;
      tilt = -.36;
      if (run.reason === 'melt' || run.reason === 'tight') {
        for (let i = 0; i < 18; i++) {
          const a = tau * i / 18;
          const r = size * (.28 + Math.cos(i * 8) * .18);
          spot(ctx, px + r * Math.cos(a), py + r * .46 * Math.sin(a), size * .09, size * .05, '#ff8912');
        }
      }
    } else {
      size *= 1.22;
      py += Math.sin(clock * 2.1) * size * .013;
    }
    skater(ctx, mouse, px, py, size, pose, face, tilt, lift);
  }
  return { resize, draw, middle: () => canvas.getBoundingClientRect().left + dish.x };
}
