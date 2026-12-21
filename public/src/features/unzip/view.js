import { clamp, tab, tau, teeth } from './voyage.js';
import { glow, star, plumes, interior, vessel } from './ocean.js';

const { PI, sin, cos } = Math;
const radius = 300;
const tilt = -.215;
const pitch = tau / teeth;
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));

export async function loadArt() {
  const art = {};
  const names = ['selene', 'rime', 'cinder', 'crown', 'keel', 'pull', 'slider', 'tug',
    'sea', 'surf', 'sloop', 'schooner', 'clipper'];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    art[name] = img;
  }));
  return art;
}

// Each tooth has its own position along the projected equator. The jaws
// meet ahead of the moving slider, then lift apart as a pair behind it.
function seam(run, a, side) {
  const parted = smooth((run.turn * tau + a - tab) / .46);
  const gap = run.gap * 11 * parted;
  return 46 * cos(a) + side * gap;
}

function rail(ctx, run, side, offset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= teeth; i++) {
    const a = PI * (i / teeth - .5);
    ctx.lineTo(radius * sin(a), seam(run, a, side) + offset * side);
  }
}

function shell(ctx, art, run, side, time) {
  ctx.save();
  rail(ctx, run, side);
  ctx.lineTo(radius, side * 500);
  ctx.lineTo(-radius, side * 500);
  ctx.closePath();
  ctx.clip();
  const dy = side * run.gap * 11 * smooth(run.turn / .46);
  ctx.beginPath();
  ctx.arc(0, dy, radius, 0, tau);
  ctx.clip();
  ctx.drawImage(art[run.moon.name.toLowerCase()], -radius, dy - radius, radius * 2, radius * 2);
  rail(ctx, run, side);
  ctx.lineCap = 'round';
  for (const [width, color] of [[80, '#07101a35'], [64, '#06122685'], [53, '#170d09'],
    [49, '#bb925e'], [46, '#433027'], [38, '#281b14'], [34, '#0e0a0a']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  rail(ctx, run, side, 21);
  ctx.setLineDash([3.5, 3]);
  ctx.strokeStyle = '#e4bb77';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.setLineDash([]);
  if (run.turn > .1) {
    const rim = ctx.createLinearGradient(0, dy, 0, dy + side * 132);
    rim.addColorStop(0, '#21cfff77');
    rim.addColorStop(1, '#09769400');
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(run.turn * .8);
    ctx.fillStyle = rim;
    ctx.fillRect(-radius, dy - 145, 600, 290);
  }
  ctx.restore();

  const image = side === -1 ? art.crown : art.keel;
  for (let i = -teeth / 4; i < teeth / 4; i++) {
    const a = pitch * (i + (side === 1 ? .75 : .25));
    const x = radius * sin(a);
    const y = seam(run, a, side);
    const slope = (seam(run, a + .01, side) - seam(run, a - .01, side)) / .02;
    const width = pitch * Math.hypot(radius * cos(a), slope);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(slope, radius * cos(a)));
    ctx.drawImage(image, -width * .53, side === -1 ? -17 : -5, width * 1.06, 22);
    ctx.restore();
    const glint = cos(2.6 * time - a * 5 - side * .45);
    if (glint > .997) star(ctx, x, y + side * 9, 12 * (glint - .997) / .003, '#ffe4a9');
  }
}

function point(a, gap) {
  return { x: 420 * sin(a), y: cos(a) * (cos(a) > 0 ? 277 + gap * 9 : 386 + gap * 9) };
}

function course(ctx, run, time) {
  const ready = run.phase === 'approach';
  const color = run.aligned && ready ? '#92ffff' : '#ffe29b';
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= teeth; i++) {
    const { x, y } = point(tab + i * pitch, run.gap);
    ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#cbf5ff69';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (ready) {
    const target = point(tab, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 64 + 4 * sin(time * 4), 0, tau);
    ctx.stroke();
    glow(ctx, target.x, target.y, 94, color, run.aligned ? .41 : .19);
    ctx.fillStyle = color;
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.translate(target.x + d * 71, target.y);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(d * 15, 8);
      ctx.lineTo(d * 15, -8);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function hardware(ctx, art, run, time, ship) {
  const ready = run.phase === 'approach';
  const a = ready ? tab : run.angle;
  const x = radius * sin(a);
  const y = seam(run, Math.asin(sin(a)), -1);
  const angle = ready ? -.4 + .06 * sin(2.7 * time) :
    Math.atan2(y - ship.y, x - ship.x) + PI / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.19 * sin(a));
  ctx.shadowColor = '#02060bc9';
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 5;
  ctx.scale(-1, 1);
  ctx.drawImage(art.slider, -42, -25, 84, 50);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = '#000c';
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 6;
  ctx.drawImage(art.pull, -19, -17, 38, 133);
  ctx.restore();
  const end = { x: x - 98 * sin(angle), y: y + 98 * cos(angle) };
  star(ctx, x - 17, y - 16, 18 + 7 * sin(time * 2), '#ffe097');
  if (ready) {
    const target = point(tab, 0);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffdd80';
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.restore();
  }
  return end;
}

function tug(ctx, art, run, time, ship, end) {
  const active = run.drive !== 0;
  const size = run.phase === 'title' ? 164 : 131;
  const angle = Math.atan2(sin(run.angle), -cos(run.angle));
  if (end) {
    ctx.save();
    ctx.strokeStyle = '#100906';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.quadraticCurveTo((ship.x + end.x) / 2, (ship.y + end.y) / 2 + (active ? 2 : 18),
      ship.x + .4 * size * cos(angle), ship.y + .4 * size * sin(angle));
    ctx.stroke();
    ctx.strokeStyle = '#ffcf68';
    ctx.lineWidth = 3.3;
    ctx.stroke();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = '#8a4621';
    ctx.stroke();
    ctx.restore();
    glow(ctx, end.x, end.y, 12, '#ffbd5f');
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(angle);
  if (cos(angle) < 0) ctx.scale(1, -1);
  ctx.scale(size / 135, size / 135);
  const thrust = active || run.phase === 'title' ? 1 : .25;
  const length = (90 + 7 * sin(time * 27) + 8 * cos(time * 16)) * thrust;
  const fire = ctx.createLinearGradient(-57, 0, -70 - length, 0);
  fire.addColorStop(0, '#fff');
  fire.addColorStop(.27, '#7cfcff');
  fire.addColorStop(.56, '#189bffb5');
  fire.addColorStop(1, '#004eff00');
  ctx.fillStyle = fire;
  ctx.beginPath();
  ctx.moveTo(-60, -8);
  ctx.lineTo(-65 - length, 0);
  ctx.lineTo(-60, 8);
  ctx.fill();
  ctx.drawImage(art.tug, -67.5, -32.4, 135, 64.8);
  glow(ctx, -64, 0, 38, '#21bfff', .7);
  glow(ctx, -64, 0, 17, '#baffff', .92);
  ctx.restore();
}

export function makeScene(canvas, art) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  let scale, cx, cy;
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const density = Math.min(devicePixelRatio, 2, 1640 / Math.max(w, h));
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    scale = Math.min(canvas.width / 1030, canvas.height / 1000);
    cx = canvas.width / 2;
    cy = canvas.height / 2;
  }
  resize();
  return (run, time, resized = false) => {
    if (resized) resize();
    const title = run.phase === 'title';
    const ship = point(run.angle, run.gap);
    const far = cos(run.angle) < 0 && run.phase !== 'approach';
    const bottom = run.gap * 11;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, cx, cy);
    ctx.rotate(tilt);
    glow(ctx, 0, 0, 461, '#1f9ec2', .42);
    glow(ctx, -188, -155 - bottom, 212, '#ffc278', .44);
    plumes(ctx, art, run, time, -1);
    if (far) {
      tug(ctx, art, run, time, ship, { x: 290 * sin(run.angle), y: -bottom });
    }
    ctx.save();
    ctx.beginPath();
    for (const side of [-1, 1]) {
      for (let i = 0; i <= teeth; i++) {
        const a = side * PI * (.5 - i / teeth);
        ctx.lineTo((radius - 2) * sin(a), seam(run, a, side));
      }
    }
    ctx.clip();
    const waterline = interior(ctx, art, run, time, 46 - bottom);
    ctx.restore();
    shell(ctx, art, run, -1, time);
    if (run.phase !== 'escaped') vessel(ctx, art, run, time, waterline);
    shell(ctx, art, run, 1, time);
    plumes(ctx, art, run, time, 1);
    if (!title && run.running) course(ctx, run, time);
    if (!far) {
      const end = hardware(ctx, art, run, time, ship);
      tug(ctx, art, run, time, ship, run.phase === 'approach' ? null : end);
    }
    glow(ctx, -265, -137 - bottom, 54, '#ffaf54', .55);
    star(ctx, -265, -137 - bottom, 28 + 6 * cos(time * 1.7), '#ffe0a2');
    if (run.phase === 'escaped') vessel(ctx, art, run, time, waterline);
  };
}
