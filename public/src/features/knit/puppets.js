import { clamp, routes } from './drive.js';

export function sprig(ctx, image, x, y, width) {
  const height = width * image.height / image.width;
  ctx.drawImage(image, x - width / 2, y - height, width, height);
}

export function shadow(ctx, x, y, rx, ry, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(32, 9, 24, ' + opacity + ')');
  g.addColorStop(1, 'rgba(32, 9, 24, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function thread(ctx, x, y, tx, ty, color, width, sag = 0) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + tx) / 2, (y + ty) / 2 + sag, tx, ty);
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function needle(ctx, x, y, tx, ty) {
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(Math.atan2(y - ty, x - tx));
  const length = Math.hypot(x - tx, y - ty) + 292;
  const bamboo = ctx.createLinearGradient(0, -15, 0, 15);
  ['#774529', '#d38a42', '#ffe0a0', '#ffeac3', '#d89540', '#985723', '#5d2915']
    .forEach((color, i) => bamboo.addColorStop(i / 6, color));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(56, -15);
  ctx.lineTo(length, -15);
  ctx.lineTo(length, 15);
  ctx.lineTo(56, 15);
  ctx.closePath();
  ctx.fillStyle = bamboo;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#6b310e';
  ctx.stroke();
  const tip = ctx.createRadialGradient(length - 6, -7, 1, length, 0, 28);
  tip.addColorStop(0, '#fff9db');
  tip.addColorStop(.3, '#ffcb7a');
  tip.addColorStop(1, '#83370e');
  ctx.fillStyle = tip;
  ctx.beginPath();
  ctx.arc(length, 0, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function loops(ctx, s, edge, phase) {
  const dx = edge.width / 17;
  const base = edge.y - dx * .22;
  const left = edge.x - edge.width / 2;
  const colors = s.ice ? ['#074583', '#2487d3', '#aaf2ff'] : ['#851025', '#c7182a', '#ff7964'];
  thread(ctx, left - dx, base, left + edge.width + dx, base, '#83431b', dx * .64);
  thread(ctx, left - dx, base - dx * .1, left + edge.width + dx, base - dx * .1, '#ffc676', dx * .32);
  for (let i = 0; i < 17; i++) {
    const x = left + dx * (i + .5);
    const lift = dx * (1.84 + .6 * Math.sin(i * .85 - phase));
    for (let layer = 0; layer < 3; layer++) {
      const y = base + dx * (.53 - layer * .04);
      thread(ctx, x - dx * .34, y, x + dx * .34, y, colors[layer], dx * [.53, .39, .13][layer], -lift);
    }
  }
}

function sleepyEyes(ctx) {
  for (const x of [302, 444]) {
    ctx.fillStyle = '#e3a880';
    ctx.beginPath();
    ctx.ellipse(x, 355, 22, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    thread(ctx, x - 19, 353, x + 18, 353, '#491d20', 8, 21);
  }
}

export function grandma(ctx, art, s, edge, clearance, h, motion, idle) {
  const size = Math.min(edge.width * 1.64, h * .189 + edge.y * .38, Math.max(84, edge.y - clearance));
  const phase = motion ? (s.mode === 'ready' ? idle * 5 : s.beat * Math.PI) : 0;
  const wave = Math.sin(phase);
  const bored = s.boredom > .95;
  ctx.save();
  ctx.translate(edge.x, edge.y);
  shadow(ctx, 0, 4, size * .6, size * .095, .6);
  ctx.scale(size / 750, size / 750);
  ctx.save();
  ctx.translate(0, 43 + Math.abs(wave) * 6);
  ctx.rotate(bored ? -.088 : .012 * wave);
  ctx.translate(-375, -780);
  ctx.drawImage(art.grandma, 0, 0);
  if (bored || (motion && (s.time + idle) % 3.5 > 3.36)) sleepyEyes(ctx);
  if (bored) {
    ctx.fillStyle = '#57182b';
    ctx.beginPath();
    ctx.ellipse(372, 440, 43, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '900 77px Grandstander, sans-serif';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#fff4dc';
    for (let i = 0; i < 3; i++) {
      ctx.strokeText('z', 627 + i * 43, 257 - i * 63);
      ctx.fillText('z', 627 + i * 43, 257 - i * 63);
    }
  }
  ctx.restore();
  const ball = 194 * (.24 + .76 * Math.sqrt(s.yarn / routes[s.stage].yarn));
  const spool = Math.max(407, edge.width * 375 / size + ball * .43);
  const tip = wave * 56;
  const color = s.ice ? '#087edd' : '#d40c2a';
  thread(ctx, spool, -ball * .63, tip, -48, color, 17, 122 + tip);
  thread(ctx, spool, -ball * .63 - 4, tip, -52, s.ice ? '#a5efff' : '#ff766f', 4, 122 + tip);
  shadow(ctx, spool, 2, ball * .72, ball * .16, .54);
  ctx.save();
  ctx.translate(spool, -ball / 2);
  ctx.rotate(motion ? -s.edge * .19 : 0);
  sprig(ctx, s.ice ? art.frost : art.ball, 0, ball / 2, ball);
  ctx.restore();
  for (const side of [-1, 1]) {
    const x = side * 167 + wave * 19;
    const y = -132 + side * wave * 29;
    needle(ctx, x, y, -side * 108 + tip, -11 + side * wave * 14);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wave * .11);
    shadow(ctx, side * 56, 54, 134, 97, .64);
    ctx.drawImage(art[side < 0 ? 'hand-left' : 'hand-right'], side < 0 ? -147 : -53, -75);
    ctx.restore();
  }
  ctx.restore();
  loops(ctx, s, edge, phase * 2);
}

function tins(ctx, art, side, sway, bounce) {
  const x = side * 149;
  const y = side < 0 ? 123 : 86;
  for (let i = 0; i < 2; i++) {
    const tx = x + side * (i * 78 - 38) + sway;
    const ty = y + side * (i * 41 - 17) - bounce * (i + 1);
    shadow(ctx, tx, ty + 48 + bounce, 45, 22, .49);
    thread(ctx, x, -52, tx, ty, '#75272d', 8, -5);
    thread(ctx, x, -54, tx, ty - 2, '#fff6d4', 5, -5);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate((x - tx) * .006 - sway * .004);
    ctx.drawImage(art.cans, -23, -6, 46, 62);
    ctx.restore();
  }
}

function brakeLight(ctx, x) {
  const glow = ctx.createRadialGradient(x, -177, 3, x, -177, 74);
  glow.addColorStop(0, '#fffeca');
  glow.addColorStop(.26, '#ff7018');
  glow.addColorStop(.39, '#ff2400cb');
  glow.addColorStop(1, '#ff230000');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 74, -251, 148, 148);
}

export function car(ctx, art, s, cam, ice, motion, end) {
  const width = cam.width * .292;
  const x = cam.origin + s.lane * cam.width / 2;
  const spin = motion ? s.distance : 0;
  const lean = clamp(s.slide, -1, 1);
  const fall = motion && ['needles', 'side'].includes(s.reason) ? Math.min(1, end * 2) : 0;
  ctx.save();
  ctx.translate(x, cam.tires);
  ctx.scale(width / 620, width / 620);
  ctx.rotate(lean * (ice ? .21 : .097) + fall * (s.lane > 0 ? .47 : -.47));
  shadow(ctx, 45, -6, 435, 132, .76);
  shadow(ctx, 0, -20, 354, 80, .92);
  ctx.translate(0, fall * fall * 340);
  if (ice && motion && s.speed > 2) {
    for (let j = 0; j < 38; j++) {
      const age = (spin * .33 + j * .13) % 1;
      ctx.fillStyle = 'rgba(246,255,255,' + (1 - age) + ')';
      ctx.fillRect((j % 2 ? 1 : -1) * (238 + (j % 8) * age * 33) - 103 * lean * age,
        age * (54 + j % 7 * 24), 7, 5 + (j % 5) * 6);
    }
  }
  const bounce = Math.sin(spin * 1.8);
  ctx.translate(0, bounce * 4 - (s.braking ? 5 : 0));
  ctx.drawImage(art.car, -310, -498);
  for (const side of [-1, 1]) {
    if (s.braking) brakeLight(ctx, side * 232);
    tins(ctx, art, side, Math.sin(spin * .44 + side) * 33 - lean * 92, Math.abs(Math.sin(spin * 2.9 * side)) * 14);
    if (s.horn > .22) {
      for (let j = 0; j < 3; j++) {
        thread(ctx, side * 254, -434 + j * 38, side * (317 + j * 9), -488 + j * 74, '#71311d', 23);
        thread(ctx, side * 254, -434 + j * 38, side * (317 + j * 9), -488 + j * 74, '#ffdf57', 13);
      }
    }
  }
  ctx.restore();
}
