import { bypassed, clamp, inspectCut } from './pressing.js';
import { ellipse, glow, mix, tau } from './turntable.js';

export function sparkle(ctx, x, y, r, color = '#fffcde') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI + i * Math.PI / 4;
    const l = i % 2 ? r * .145 : r;
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  ctx.fill();
}

function stroke(ctx, color, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function link(ctx, p, q) {
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
}

function note(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(-.12);
  ctx.beginPath();
  ctx.ellipse(-.23, -.08, .34, .215, -.43, 0, tau);
  ctx.moveTo(0, -.04);
  ctx.lineTo(0, -1.36);
  ctx.bezierCurveTo(.08, -1.15, .78, -1.03, .35, -.45);
  ctx.bezierCurveTo(.46, -.95, .23, -.8, .12, -.93);
  ctx.lineTo(.12, -.09);
  stroke(ctx, '#431500', .16);
  ctx.fillStyle = '#fff1aa';
  ctx.fill();
  stroke(ctx, '#ffd06e', .035);
  ctx.restore();
}

const amplitudes = [2, 4, 7, 5, 10, 17, 8, 13, 23, 32, 15, 9, 23, 16, 7, 12, 6, 8, 4, 2];
function wave(ctx, x, y, w, h, clock) {
  glow(ctx, x, y, w * .75, h * 1.25, '#ff381acc');
  const shade = ctx.createLinearGradient(0, y - h, 0, y + h);
  shade.addColorStop(0, '#fff496');
  shade.addColorStop(.32, '#ff6d37');
  shade.addColorStop(.62, '#ff313b');
  shade.addColorStop(1, '#ffb22f');
  ctx.beginPath();
  for (let i = 0; i < amplitudes.length; i++) {
    const px = x + (i / (amplitudes.length - 1) - .5) * w;
    const r = amplitudes[i] / 32 * h * (1 + .12 * Math.sin(clock * 19 + i * 8));
    ctx.moveTo(px, y - r);
    ctx.lineTo(px, y + r * .8);
  }
  const width = Math.max(1.5, w / 32);
  stroke(ctx, '#69131e', width + 2.3);
  stroke(ctx, shade, width);
}

export function grooves(ctx, g, take, clock) {
  const { time, cuts, record } = take;
  const { duration, leap } = record;
  const { point, pitch, rx, ry, unit: u } = g;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const spiral = (a, b, lane) => {
    ctx.beginPath();
    const count = Math.max(2, Math.ceil((b - a) * 20));
    for (let i = 0; i <= count; i++) {
      const p = point(mix(a, b, i / count), lane);
      ctx.lineTo(p.x, p.y);
    }
  };
  for (let i = 0; i <= cuts.length + 1; i++) {
    spiral(0, duration, i);
    stroke(ctx, '#08061590', 2.8 * u);
    stroke(ctx, '#facc8157', .92 * u);
  }
  for (let lane = 0; lane <= cuts.length; lane++) {
    const start = lane ? cuts[lane - 1].end : 0;
    const end = cuts[lane]?.start ?? duration;
    spiral(start, end, lane);
    stroke(ctx, '#1309228c', 4 * u);
    stroke(ctx, '#caf4ff94', 1.45 * u);
    if (time > start) {
      spiral(start, Math.min(time, end), lane);
      stroke(ctx, '#bcdcff52', 3.7 * u);
      stroke(ctx, '#f8ffffae', 1.1 * u);
    }
  }
  for (const m of record.markers) {
    const lane = cuts.filter(c => c.end <= m.time).length;
    const cut = cuts.find(c => bypassed(c, m.time));
    const p = point(m.time, lane);
    const depth = .74 + .31 * Math.sin(p.a);
    const gold = m.kind === 'note';
    const near = take.ready && m.time >= time && m.time < time + leap;
    const unit = Math.max(.48, u * depth) * (near ? 1.13 : 1);
    const passed = g.listening ? time > m.time : take.phase === 'skate' && time > m.time;
    ctx.globalAlpha = passed ? .23 : (cut && take.phase === 'skate' ? .48 : 1);
    const arc = gold ? .14 : .16;
    spiral(m.time - arc, m.time + arc, lane);
    stroke(ctx, gold ? '#ffac1e52' : '#fa082c78', 11 * unit);
    stroke(ctx, gold ? '#ffcf56' : '#ff423c', 4.8 * unit);
    stroke(ctx, gold ? '#fff6ba' : '#ffab6d', 1.5 * unit);
    if (gold) {
      glow(ctx, p.x, p.y - 9 * unit, 28 * unit, 29 * unit, '#ff9c18cc');
      note(ctx, p.x, p.y - 4 * unit, 19 * unit);
    } else {
      wave(ctx, p.x, p.y - 5 * unit, 77 * unit, 33 * unit, clock);
      if (near) {
        ellipse(ctx, p.x, p.y - 5 * unit, 46 * unit, 42 * unit);
        stroke(ctx, '#ffefbf', 1.7 * unit);
      }
    }
  }
  ctx.globalAlpha = 1;
  cuts.forEach((c, i) => {
    const active = c.start <= time && time <= c.end;
    const p = point(c.start, i), q = point(c.end, i + 1);
    const f = take.phase === 'skate' ? clamp((time - c.start) / leap) : 1;
    const finish = { x: mix(p.x, q.x, f), y: mix(p.y, q.y, f) };
    const bad = inspectCut(record, c).clipped;
    link(ctx, p, finish);
    stroke(ctx, '#00051bce', 10 * u);
    stroke(ctx, bad ? '#ff4f40b8' : '#8edded8c', 8 * u);
    stroke(ctx, bad ? '#ff988b' : '#6dccff', 5 * u);
    stroke(ctx, '#fffefa', 2.45 * u);
    for (const end of [p, finish]) {
      ellipse(ctx, end.x, end.y, 5.2 * u, 3.7 * u);
      ctx.fillStyle = '#f0fcff';
      ctx.fill();
      glow(ctx, end.x, end.y, 16 * u, 11 * u, '#9bdcffe5');
    }
    const shine = (clock * .64 + i * .347) % 1;
    sparkle(ctx, mix(p.x, finish.x, shine), mix(p.y, finish.y, shine), u * 8, '#d5faff');
    if (active) {
      const v = g.track(time);
      glow(ctx, v.x, v.y, 59 * u, 27 * u, '#63c3ffff');
      sparkle(ctx, v.x, v.y, 22 * u);
    }
  });
  if (take.ready) {
    const lane = cuts.length;
    const aim = point(time + leap * .5, lane);
    spiral(time, time + leap, lane);
    stroke(ctx, '#fffefa70', 3 * u);
    const r = 5 * u;
    link(ctx, { x: aim.x, y: aim.y + 6 * u }, { x: aim.x, y: aim.y + 16 * u });
    stroke(ctx, '#ffffef', r * .3);
    sparkle(ctx, aim.x, aim.y + 17 * u, r * 1.6);
    const target = point(time + leap, lane + 1);
    ellipse(ctx, target.x, target.y, rx * pitch * .27, ry * pitch * .31);
    stroke(ctx, '#daeeffb0', 1.3 * u);
  }
}

// On the first spin the diamond sits half a leap ahead of the blade: a
// centred hit skips the peak. On the second it is the actual stylus position.
export function scoreStrip(canvas, take, clock, previous) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const px = Math.min(2.5, devicePixelRatio);
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(h * px);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(px, 0, 0, px, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { time, record, cuts } = take;
  const skating = take.phase === 'skate';
  const window = record.leap;
  const scale = w / (skating ? 5.2 : 6);
  const x = t => w / 2 + (t - time - (skating ? window / 2 : 0)) * scale;
  const y = h * .51;
  const red = take.onBeat;
  ctx.lineCap = 'round';
  ctx.fillStyle = '#efc8915a';
  for (const d of [-6, 0, 6]) ctx.fillRect(0, y + d, w, .7);
  for (let i = 0; i < record.duration; i += 60 / record.tempo) {
    ctx.fillRect(x(i), y - h * .27, 1, h * .54);
  }
  if (skating) {
    ctx.fillStyle = red ? '#cc47204a' : '#dfc3951b';
    ctx.fillRect(w / 2 - window * scale / 2, 0, window * scale, h);
    ctx.fillStyle = '#addafa99';
    for (const c of previous) ctx.fillRect(x(c.start), h - 3, window * scale, 2);
  }
  for (const m of record.markers) {
    const pos = x(m.time);
    if (pos < -50 || pos > w + 50) continue;
    const skipped = cuts.some(cut => bypassed(cut, m.time));
    ctx.globalAlpha = skipped ? .3 : (m.time < time ? .45 : 1);
    if (m.kind === 'note') note(ctx, pos, y + 8, 14);
    else wave(ctx, pos, y, Math.min(58, scale * .51), h * .35, clock);
  }
  ctx.globalAlpha = 1;
  for (const c of cuts) {
    link(ctx, { x: x(c.start), y: y + 7 }, { x: x(c.end), y: y - 7 });
    stroke(ctx, inspectCut(record, c).clipped ? '#ff8b6f' : '#a6edff', 3);
  }
  ctx.translate(w / 2, y);
  ctx.fillStyle = red ? '#fff6d1' : '#ffe096';
  ctx.fillRect(-1, -y, 2, h);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, dir * (y - 10));
    ctx.lineTo(-6, dir * (y - 4));
    ctx.lineTo(0, dir * (y + 2));
    ctx.lineTo(6, dir * (y - 4));
    ctx.fill();
  }
}
