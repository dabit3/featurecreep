import { edges, finished, pivot, rad, turnAt } from './march.js';

// Boot centres and trouser splits in the original 720px cutouts. The upper
// instrument and each leg can move independently about these three anchors.
const rank = [
  ['tuba', 324, 673, 522], ['trombone', 145, 675, 513],
  ['trumpet', 128, 674, 510], ['clarinet', 135, 675, 511],
];
const fronts = ['bend', 'market', 'clocktower'];
const gold = '#ffdd70';
const tau = Math.PI * 2;
const wave = x => Math.sin(tau * x);
const ease = t => t * t * (3 - 2 * t);

function oval(ctx, x, y, a, b, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, a, b, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function shade(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, '#240d04cf');
  grad.addColorStop(.58, '#290e0666');
  grad.addColorStop(1, '#30130400');
  oval(ctx, 0, 0, 1, 1, grad);
  ctx.restore();
}

function sparkle(ctx, x, y, size, strength) {
  if (strength <= 0) return;
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.translate(x, y);
  ctx.rotate(.35);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  light.addColorStop(0, '#fffde9');
  light.addColorStop(.28, '#ffeb7e84');
  light.addColorStop(1, '#ffd85900');
  oval(ctx, 0, 0, size, size, light);
  ctx.fillStyle = '#ffffec';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.lineTo(0, size);
    ctx.lineTo(size * .1, size * .1);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function pane(ctx, art, side, x, y, w, time, warning, broken) {
  const h = w * art.height / art.width;
  const left = side < 0 ? x - w : x;
  shade(ctx, left + .55 * w, y - .06 * h, w * .71, h * .18);
  ctx.drawImage(art, left, y - h, w, h);
  const edge = x + side * w * .06;
  const middle = y - .48 * h;
  sparkle(ctx, edge, middle, w * .082, Math.max(0, wave(time * .37 + side * .24)) ** 14);
  if (!warning && !broken) return;
  ctx.save();
  ctx.translate(edge, middle);
  ctx.scale(side * w, h);
  ctx.strokeStyle = '#ffecd4';
  ctx.lineWidth = .013;
  ctx.shadowColor = '#ff1800';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(0, -.21);
  ctx.lineTo(0, .27);
  ctx.stroke();
  if (broken) {
    ctx.lineWidth = .007;
    ctx.strokeStyle = '#fffcee';
    for (let j = 0; j < 7; j++) {
      const f = (j - 3) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(.09 - f * f * .07, f * .08);
      ctx.lineTo(.1 - .06 * f * f, f * .08 + .02);
      ctx.lineTo(.31 - .24 * f * f, f * .235);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function studLine(ctx, a, b, travel, swing, warning) {
  // As the camera rises on a narrow screen, trace the real glass boundary
  // from each distant shop down to the band's feet with brass curb studs.
  const step = Math.max(7, Math.abs(b.y - a.y) / 13);
  for (let i = (1 - travel % 1) * step; i < b.y - a.y; i += step) {
    const t = i / (b.y - a.y);
    const x = a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * swing;
    const y = a.y + i;
    const r = step * (.13 + t * .15);
    oval(ctx, x, y + 1, r + 1, r * .8, '#59230ba6');
    oval(ctx, x, y, r, r * .76, warning ? '#ef221b' : '#f6bc51');
    oval(ctx, x - r * .24, y - r * .3, r * .59, r * .26, '#fff8ba');
  }
}

function musician(ctx, art, player, pose, p, planted, time, tired) {
  const { i, x, y, size } = player;
  const [name, boot, floor, cut] = rank[i];
  const image = art[name];
  const lift = Math.sin(p * Math.PI);
  const bounce = planted ? 0 : lift;
  const breath = planted ? lift : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / image.height, size / image.height);
  ctx.transform(1, 0, -.13 * Math.sin(pose.angle * rad), 1, 0, 0);
  const rise = -bounce * 24;
  for (const side of [-1, 1]) {
    const u = side === -1 ? 0 : boot;
    const width = side === -1 ? boot : image.width - boot;
    const step = bounce * player.foot * side;
    ctx.save();
    ctx.translate(0, cut - floor + rise);
    ctx.transform(1, 0, step * .12, 1 + step * .22, 0, 0);
    ctx.drawImage(image, u, cut - 2, width, image.height - cut + 2,
      u - boot, -2, width, image.height - cut + 2);
    ctx.restore();
  }
  ctx.translate(0, cut - floor + rise);
  ctx.rotate(.018 * bounce * player.foot + (tired ? -.09 : 0));
  const inhale = breath * .052 + (time ? .005 * wave(time * .47 + i * .15) : 0);
  ctx.scale(1 + inhale, 1 + .53 * inhale);
  ctx.drawImage(image, 0, 0, image.width, cut, -boot, -cut, image.width, cut);
  if (i < 3 && time) {
    const glint = Math.max(0, wave(time * .39 + i * .35)) ** 16;
    const [gx, gy] = [[-259,-407], [131,-245], [110,-155]][i];
    sparkle(ctx, gx, gy, i ? 49 : 77, glint);
  }
  ctx.restore();
}

function marker(ctx, player, selected, holding, breath, tick) {
  const { x, y, size, i } = player;
  const radius = Math.max(8, Math.min(15, size * .056));
  ctx.save();
  ctx.translate(x, y + size * .114);
  ctx.lineWidth = 1.5;
  const w = holding && size > 106 ? radius * 3.05 : radius;
  ctx.beginPath();
  ctx.roundRect(-w, -radius, w * 2, radius * 2, radius);
  ctx.fillStyle = selected || holding ? '#9c1316' : '#321a12de';
  ctx.fill();
  ctx.strokeStyle = selected || holding ? '#fff5ae' : '#f6c76a';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff5d6';
  ctx.font = '700 ' + Math.round(radius * 1.24) + 'px Signika, sans-serif';
  ctx.fillText(w > radius ? 'Inhale' : i + 1, 0, .5);
  if (selected && tick) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3, -Math.PI / 2, tick * tau - Math.PI / 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = gold;
    ctx.stroke();
  }
  if (holding && breath > 0) {
    ctx.globalAlpha = breath;
    ctx.lineWidth = Math.max(1, size * .009);
    for (let j = 0; j < 3; j++) {
      const start = size * (.49 - .06 * j);
      const level = -size * (.62 + j * .063);
      ctx.beginPath();
      ctx.moveTo(-start, level);
      ctx.quadraticCurveTo(-start + .04 * size, level - size * .06, -.22 * size, level + size * .02);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function confetti(ctx, w, h, time, finale) {
  const colors = ['#ffc623', '#c50819', '#fdf6bb', '#088e94', '#f82716'];
  for (let i = 0; i < (finale ? 95 : 18); i++) {
    const t = time * (finale ? .73 : .14) + i * .61;
    const x = w * ((.17 * i + .031 * wave(t)) % 1);
    const y = h * ((t * .68 + .73 * i) % 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(6 * t + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-3, 0, 6, 3.2 * wave(2 * t));
    ctx.restore();
  }
}

export function street(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const road = document.createElement('canvas');
  const r = road.getContext('2d');
  const tiles = r.createPattern(art.stone, 'repeat');
  const shadows = rank.map(([name]) => {
    const shadow = document.createElement('canvas');
    shadow.width = art[name].width / 2;
    shadow.height = art[name].height / 2;
    const ink = shadow.getContext('2d');
    ink.filter = 'blur(4px)';
    ink.drawImage(art[name], 0, 0, shadow.width, shadow.height);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = '#35130754';
    ink.fillRect(0, 0, shadow.width, shadow.height);
    return shadow;
  });
  let w, h, unit, baseline, overhead, cast = [];

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    overhead = ease(Math.max(0, Math.min(1, (2.19 - w / h) / 1.01)));
    unit = Math.min(w * (.129 + .047 * overhead), h * .323);
    baseline = h * (.815 + .035 * overhead);
    road.width = w;
    road.height = h;
  }

  function scenery(s, pose, beat, time, next) {
    const photo = art[fronts[s.stage]];
    const lead = 1.25 * Math.tan(pose.angle * rad);
    const center = w / 2 + (.15 - lead * .52) * unit;
    const heading = s.route.measures.reduce((a, v, i) => a + v * Math.max(0, Math.min(4, beat - 4 * i)), 0) * rad;
    const pan = Math.sin(heading * 1.5);
    const width = Math.max(w * 1.095, h * 1.16);
    const height = Math.max(h * 1.08, width * .64);
    const shift = Math.sin(pose.distance * .45) * .042;
    ctx.drawImage(photo, (w - width) / 2 - pan * w * .047, -h * (.042 + shift), width, height);
    // Feather the moving, foreshortened cobbles into the crowd plate.
    r.clearRect(0, 0, w, h);
    r.save();
    r.translate(center, baseline);
    r.scale(unit * .0034, unit * .0022);
    r.rotate(-heading);
    r.translate(0, -pose.distance * 145);
    r.fillStyle = tiles;
    r.fillRect(-3000, -3000, 6000, 6000);
    r.restore();
    r.save();
    r.globalCompositeOperation = 'destination-in';
    const fade = r.createRadialGradient(center, h, 0, center, h, unit * 2.72);
    fade.addColorStop(0, '#000a');
    fade.addColorStop(.59, '#0006');
    fade.addColorStop(1, '#0000');
    r.fillStyle = fade;
    r.fillRect(0, 0, w, h);
    r.restore();
    ctx.drawImage(road, 0, 0);
    const [left, right] = edges({ angle: 0, offset: 0 });
    for (const side of [-1, 1]) {
      const name = s.route.shops[side < 0 ? 0 : 1];
      const boundary = (side < 0 ? left : right) + side * s.route.margin;
      const scale = 1 + .085 * side * pan;
      const y = baseline + unit * (.35 + .27 * side * pan - pose.distance * .06)
        - overhead * (unit * .82 + .21 * h);
      const span = unit * (2.16 - .15 * overhead) * scale;
      const edge = center + unit * boundary;
      const x = edge + (w / 2 - edge) * overhead * .51;
      const swing = turnAt(s) * unit * .01;
      studLine(ctx, { x, y: y - unit * .16 }, { x: edge, y: baseline + unit * .32 },
        beat, swing, next.side === side);
      pane(ctx, art[name], side, x - side * unit * .09, y, span, time,
        next.side === side, s.side === side);
    }
    return center + unit * lead;
  }

  function draw(s, next, progress, time, tick) {
    if (!w || !h) return;
    const before = s.history.at(-1);
    const moving = progress < 1 && before;
    const t = ease(progress) * s.fraction;
    const pose = moving ? pivot(before, before.selected, t) : s;
    const beat = before ? s.beat - 1 + t : 0;
    const center = scenery(s, pose, beat, time, next);
    const active = moving ? before.selected : s.selected;
    // Let the tracking camera catch up to the corner after the planted step.
    const lag = moving ? Math.sin(progress * Math.PI) * turnAt(before) : 0;
    const angle = (pose.angle + lag) * rad;
    const size = unit * (1.55 + overhead * .09);
    const depth = Math.min(.45, (h - baseline - .19 * size) / unit);
    cast = rank.map((_, i) => {
      const back = (i - 1.5) * Math.sin(angle);
      return {
        i, x: center + (pose.offset + (i - 1.5) * Math.cos(angle)) * unit,
        y: baseline - back * unit * depth,
        size: size * (1 - back * .085),
        foot: s.beat % 2 ? 1 : -1,
      };
    }).sort((a, b) => a.y - b.y);
    for (const { x, y, i, size } of cast) {
      const scale = size / 720;
      const [, boot, floor] = rank[i];
      ctx.save();
      ctx.translate(x, y);
      ctx.transform(scale, 0, -.45 * scale, -.21 * scale, 0, 0);
      ctx.drawImage(shadows[i], -boot, -floor, shadows[i].width * 2, 720);
      ctx.restore();
      shade(ctx, x + size * .07, y + size * .007, size * .32, size * .075);
      shade(ctx, x, y, size * .24, size * .045);
      if (i === active && !finished(s)) {
        oval(ctx, x, y, unit * .46, unit * .126, '#ffbd3659');
        ctx.lineWidth = Math.max(2, size * .012);
        ctx.strokeStyle = '#fff4a7';
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#d58002';
        ctx.stroke();
      }
    }
    for (const player of cast)
      musician(ctx, art, player, pose, progress, player.i === active, time, player.i === s.out);
    for (const player of cast) {
      const held = player.i === active && !!moving;
      marker(ctx, player, player.i === active && !finished(s), held, Math.sin(progress * Math.PI), tick);
    }
    if (time) confetti(ctx, w, h, time, s.status === 'won' || s.status === 'clear');
  }

  function hit(x, y) {
    return cast.find(p => Math.abs(p.x - x) < .49 * unit &&
      y > p.y - p.size && y < p.y + .22 * p.size)?.i;
  }
  return { draw, hit, resize };
}
