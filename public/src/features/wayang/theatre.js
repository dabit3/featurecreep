import { hand, pivot, traceEdges } from './lakon.js';

const tau = 2 * Math.PI;

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
}

function glow(ctx, x, y, r, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function star(ctx, x, y, size, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size * .68, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size * .68, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fillStyle = color;
  ctx.fill();
}

function moon(ctx, disc, x, y, r, time, hanging) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  if (hanging) {
    ctx.fillStyle = '#6c290fba';
    ctx.fillRect(-.009, -y / r - 1, .018, y / r);
    for (let i = 0; i < 3; i++) star(ctx, 0, -1.38 - .22 * i, i === 1 ? .14 : .08, '#803911');
  }
  glow(ctx, 0, 0, 2.45, '#fff7baed');
  glow(ctx, 0, 0, 1.48, '#fffce1ff');
  ctx.lineWidth = .012;
  ctx.strokeStyle = '#ae6329bb';
  circle(ctx, 0, 0, 1.15);
  ctx.stroke();
  for (let i = 0; i < 48; i++) {
    ctx.rotate(tau / 48);
    ctx.fillStyle = i % 4 ? '#c47527' : '#853612';
    ctx.fillRect(-.009, -1.14, .018, i % 4 ? .045 : .1);
    if (!(i % 6)) star(ctx, 0, -1.18, .095, '#fffde1');
  }
  ctx.drawImage(disc, -1, -1, 2, 2);
  ctx.fillStyle = '#fff6c23f';
  circle(ctx, 0, 0, 1);
  ctx.fill();
  ctx.strokeStyle = '#fffde2';
  ctx.lineWidth = .043;
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + time * .09;
    const distance = 1.24 + (i % 3) * .18;
    star(ctx, Math.sin(a) * distance, Math.cos(a) * distance, .085 + .06 * Math.sin(time * 2 + i), '#fffde9');
  }
  ctx.restore();
}

function blencong(ctx, bowl, x, y, w, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 100, w / 100);
  const beat = Math.cos(time * 80 / 60 * tau);
  glow(ctx, 0, -14, 83 + beat * 4, '#ff8a00f4');
  ctx.drawImage(bowl, -50, -1.7, 100, 55);
  glow(ctx, 0, -8, 36, '#ffcf38fc');
  ctx.rotate(.065 * Math.sin(time * 4));
  ctx.scale(1, 1 + beat * .055 + .048 * Math.sin(time * 14));
  const flame = new Path2D('M0 1 C-13 -3 -2 -20 0 -30 C1 -21 14 -3 0 1Z');
  for (const color of ['#ffaa01', '#fff43c', '#fffcd6']) {
    ctx.fillStyle = color;
    ctx.fill(flame);
    ctx.scale(.77, .86);
  }
  ctx.restore();
}

function rods(ctx, pose) {
  ctx.strokeStyle = '#2b160dc7';
  const scale = pose.height;
  for (const [u, v, shift, thickness] of [[.43, .35, -.08, .008], [.065, .57, -.18, .004], [.859, .14, .08, .004]]) {
    const joint = pose.point(u, v);
    ctx.beginPath();
    ctx.moveTo(joint.x, joint.y);
    ctx.lineTo(pose.x + shift * pose.width, pose.y + scale * .42);
    ctx.lineWidth = thickness * scale;
    ctx.stroke();
  }
}

function leather(ctx, image, pose) {
  ctx.save();
  ctx.transform(pose.width, 0, -pose.lean, pose.height,
    pose.x - pose.width * pivot + pose.lean, pose.y - pose.height);
  ctx.drawImage(image, 0, 0, 1, 1);
  ctx.restore();
}

function title(ctx, art, w, h, time, portrait) {
  const aspect = art.thief.width / art.thief.height;
  const height = Math.min(h * (portrait ? .421 : .75), w * (portrait ? .75 : .39) / aspect);
  const width = height * aspect;
  const x = w * (portrait ? .50 : .69) + (pivot - .5) * width;
  const y = h * (portrait ? .93 : .888) + height * .005 * Math.sin(time * 2);
  const lean = .013 * height * Math.cos(time * 1.7);
  const pose = { x, y, width, height, lean, point(u, v) {
    return { x: x + (u - pivot) * width + lean * (1 - v), y: y - (1 - v) * height };
  } };
  const tip = pose.point(...hand);
  const radius = height * .113;
  const mx = tip.x - radius * 1.41;
  const my = Math.max(radius * 1.48, tip.y - radius * .29);
  glow(ctx, x, y - height * .55, height * .69, '#fffcc677');
  glow(ctx, mx, my, radius * 2.7, '#9d3f17ce');
  moon(ctx, art.moon, mx, my, radius, time, !portrait);
  rods(ctx, pose);
  leather(ctx, art.thief, pose);
  const lampWidth = Math.min(h * (portrait ? .205 : .267), w * .255);
  blencong(ctx, art.blencong, w * (portrait ? .175 : .466), h * .981 - lampWidth * .55, lampWidth, time);
}

function aperture(gate) {
  const path = new Path2D();
  gate.walls.forEach(row => path.lineTo(row.left, row.y));
  for (let i = gate.walls.length - 1; i >= 0; i--) {
    const row = gate.walls[i];
    path.lineTo(row.right, row.y);
  }
  path.closePath();
  return path;
}

function gateway(ctx, art, game, open, fit, time, guide) {
  const gate = game.gate;
  const { top, bottom, left, right, pose } = gate;
  const w = (right - left + 18) / .58;
  const x = (left + right - w) * .5;
  const y = top - 7;
  const h = bottom - y + 12;
  const crown = Math.min(201, w * .32);
  const source = art.gate.width;
  const cut = Math.round(source * .328);
  const frame = new Path2D(open);
  frame.rect(left - 13, y - 1, right - left + 26, h);
  ctx.fillStyle = '#6d2715ad';
  ctx.fill(frame, 'evenodd');
  ctx.fillStyle = fit ? '#b9ffda88' : '#ffeb9e59';
  ctx.fill(open);
  ctx.drawImage(art.gate, 0, 0, source, cut, x, y - crown, w, crown + 1);
  ctx.drawImage(art.gate, 0, cut, source, source - cut, x, y, w, h);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = fit ? '#136844' : '#72210d';
  ctx.lineWidth = 12;
  ctx.stroke(open);
  ctx.strokeStyle = fit ? '#acffda' : '#ffdc75';
  ctx.lineWidth = 5;
  ctx.stroke(open);
  if (guide && !fit) {
    ctx.save();
    ctx.globalAlpha = .23;
    leather(ctx, art.thief, pose);
    ctx.restore();
  }
  seal(ctx, pose.tip, gate.radius, fit, time);
}

function seal(ctx, tip, radius, fit, time) {
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.scale(radius, radius);
  ctx.lineWidth = .085;
  ctx.strokeStyle = fit ? '#05694c' : '#8a3809';
  circle(ctx, 0, 0, 1);
  ctx.fillStyle = fit ? '#1ee69694' : '#f182057e';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = fit ? '#aeffe1' : '#fff4a9';
  ctx.beginPath();
  ctx.arc(0, 0, .86, 0, tau);
  ctx.stroke();
  star(ctx, 0, 0, .6 + .13 * Math.sin(time * 5), '#fffcd3');
  ctx.restore();
}

function sunrise(ctx, w, h, progress, erased) {
  const horizon = ctx.createLinearGradient(0, 0, 0, h);
  horizon.addColorStop(0, '#ff602b00');
  horizon.addColorStop(1, '#ff4251d9');
  ctx.save();
  ctx.globalAlpha = progress ** 2;
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, w, h);
  const x = w * .73;
  const y = h * (1.22 - progress * .44);
  glow(ctx, x, y, h * .55, '#ffb528d9');
  circle(ctx, x, y, h * .124);
  ctx.fillStyle = '#fff9be';
  ctx.fill();
  if (erased) {
    ctx.fillStyle = '#fff5c6a6';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function sparks(ctx, origin, progress, count) {
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const radius = (1 - (1 - progress) ** 3) * (145 + i % 7 * 42);
    star(ctx, origin.x + Math.sin(angle) * radius, origin.y + Math.cos(angle) * radius + progress * 90,
      8 + (i % 4) * 4, i % 3 ? '#fffce0' : '#e88500');
  }
  ctx.restore();
}

function performanceScene(ctx, art, game, w, h, time, reduced, portrait, guide, opening) {
  const { phase, pose, gate, beat } = game;
  const progress = beat / game.sunrise;
  const ended = phase !== 'playing';
  const elapsed = beat - game.start;
  const pulse = reduced ? 0 : (1 - beat % 1) ** 5;
  const arrive = reduced ? 0 : game.approach;
  sunrise(ctx, w, h, progress, phase === 'dawn');
  const area = ended && portrait ? h * .53 : h;
  const span = ended && !portrait ? w * .595 : w;
  const scale = Math.min(area / 1000, span / 1330);
  const base = h - area + (area - 1000 * scale) * .56;
  const stride = Math.min(340, span / scale * .5 - 580);
  const travel = reduced || ended ? 0 : (2 * progress - 1) * stride - 7 * Math.sin(beat * Math.PI);
  const centre = w - span * .5 + travel * scale;
  ctx.save();
  ctx.translate(centre, base);
  ctx.scale(scale, scale);
  if (!game.moon && !game.carrying) {
    moon(ctx, art.moon, Math.min(754, w / scale * .38) - travel, 173, 72, time, true);
  }
  if (phase === 'dawn') ctx.globalAlpha = .115;
  glow(ctx, game.lamp.x * 170, 840, 690 + pulse * 24, '#ffec9899');
  const aligned = game.aligned && !arrive && !game.tooLate;
  if (!game.moon) {
    ctx.save();
    ctx.translate(arrive * Math.min(w / scale * .48, 895), 0);
    gateway(ctx, art, game, opening, aligned, time, guide);
    ctx.restore();
  } else {
    const tip = gate.pose.tip;
    glow(ctx, tip.x, tip.y, gate.radius * 3, '#fd5d00d5');
    moon(ctx, art.moon, tip.x, tip.y, gate.radius, time, true);
  }
  rods(ctx, pose);
  leather(ctx, art.thief, pose);
  if (phase === 'clipped') {
    const cut = new Path2D(opening);
    cut.rect(-2000, -1000, 4000, 3000);
    ctx.save();
    ctx.clip(cut, 'evenodd');
    leather(ctx, art.red, pose);
    ctx.restore();
    const { x, y } = game.hit;
    circle(ctx, x, y, 44 + 5 * Math.sin(time * 4));
    ctx.strokeStyle = '#d22b13';
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.strokeStyle = '#fff9c9';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  if (game.carrying) {
    const won = phase === 'won';
    const r = won ? 87 : 43 + 22 * Math.max(0, 1 - elapsed);
    moon(ctx, art.moon, pose.tip.x, pose.tip.y - (won ? r : 0), r, time, false);
    if (won && !reduced) sparks(ctx, pose.tip, time * .47 % 1, 44);
  } else {
    star(ctx, pose.tip.x, pose.tip.y, 15 + pulse * 6, aligned ? '#66f8c4' : '#fff293');
  }
  if (game.index && elapsed < 1 && !reduced && !ended) sparks(ctx, pose.tip, elapsed, 24);
  ctx.restore();
}

export async function createTheatre(canvas) {
  const ctx = canvas.getContext('2d');
  const art = {};
  await Promise.all(['thief', 'blencong', 'gate', 'moon'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  const mask = document.createElement('canvas');
  mask.width = Math.round(192 * art.thief.width / art.thief.height);
  mask.height = 192;
  const ink = mask.getContext('2d');
  ink.drawImage(art.thief, 0, 0, mask.width, mask.height);
  const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
  const figure = traceEdges(pixels, mask.width, mask.height);
  ink.globalCompositeOperation = 'source-in';
  ink.fillStyle = '#ff3211';
  ink.fillRect(0, 0, mask.width, mask.height);
  art.red = mask;

  let w, h, previous, opening;
  new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    // Only the moving shadow layer has a pixel budget; the cloth and type stay native.
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(1_100_000 / (w * h)));
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  }).observe(canvas);
  const tall = matchMedia('(max-aspect-ratio: 1/1) and (min-height: 481px)');
  return {
    figure,
    draw(game, clock, reduced, guide) {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const time = reduced ? 0 : clock;
      if (!game) title(ctx, art, w, h, time, tall.matches);
      else {
        if (game.gate !== previous) {
          previous = game.gate;
          opening = aperture(previous);
        }
        performanceScene(ctx, art, game, w, h, time, reduced, tall.matches, guide, opening);
      }
      if (!reduced) {
        for (let i = 0; i < 46; i++) {
          const x = w * ((i * .618 + .008 * Math.sin(i + time)) % 1);
          const y = h * (1 - ((i * .72 + time * (.01 + .005 * (i % 3))) % 1));
          star(ctx, x, y, (2 + i % 4) * (.6 + .4 * Math.sin(i + time * 1.2)), '#fff5adac');
        }
      }
    },
  };
}
