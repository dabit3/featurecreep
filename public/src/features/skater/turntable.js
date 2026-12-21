import { clamp, cueTime, hop, records, recovery } from './pressing.js';

export const tau = Math.PI * 2;
export const mix = (a, b, f) => a + (b - a) * f;

export async function loadArt() {
  const names = ['hall', 'vinyl', 'arm', 'pivot', 'glide', 'dip', 'leap',
    ...records.map(r => r.label)];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

export function ellipse(ctx, x, y, a, b) {
  ctx.beginPath();
  ctx.ellipse(x, y, a, b, 0, 0, tau);
}

export function glow(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function metal(ctx, x, w) {
  const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
  for (const [at, color] of [[0, '#350f04'], [.1, '#e6a260'], [.17, '#fff7ba'],
    [.31, '#a35923'], [.42, '#442418'], [.66, '#d38941'], [.8, '#ffe7a6'],
    [.93, '#78482c'], [1, '#2f1727']]) g.addColorStop(at, color);
  return g;
}

// One static exposure for the hall, plinth and anisotropic groove reflections.
// The label, dust, skating tracks and the surface passing under the lamp rotate.
export function backdrop(canvas, art, home) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio, 2.5, 2200 / w, 2000 / h);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const layer = document.createElement('canvas');
  layer.width = canvas.width;
  layer.height = canvas.height;
  const ctx = layer.getContext('2d', { alpha: false });
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingQuality = 'high';
  const portrait = w / h <= .85;
  const compact = w / h < 1.22;
  const cx = w * (home && !portrait ? .685 : .5);
  const cy = h * (home ? portrait ? .555 : .61 : portrait ? .51 : h <= 560 ? .48 : .51);
  const rx = home ? portrait ? Math.min(w * .76, h * .55) : Math.min(w * .415, h * .85)
    : Math.min(w * (portrait ? .79 : compact ? .55 : .483), h * .92);
  const ry = home ? Math.min(rx * .46, h * (portrait ? .139 : .27))
    : Math.min(rx * .59, h * (portrait ? .19 : h <= 560 ? .246 : .275));
  const unit = Math.max(.59, Math.min(1.65, rx / 565));
  const base = { w, h, dpr, cx, cy, rx, ry, unit, portrait, compact, home, layer };
  const bw = Math.max(w, h * 1.18);
  const offset = home && !portrait ? w * .185 : (w - bw) * .5;
  const horizon = cy - ry * 1.12;
  const split = 583;
  ctx.fillStyle = '#100915';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(art.hall, 0, 0, art.hall.width, split, offset, 0, bw, horizon);
  ctx.drawImage(art.hall, 0, split, art.hall.width, art.hall.height - split,
    offset, horizon - 1, bw, h - horizon + 1);
  if (offset > 0) {
    const shade = ctx.createLinearGradient(offset, 0, offset + w * .32, 0);
    shade.addColorStop(0, '#100915');
    shade.addColorStop(1, '#10091500');
    ctx.fillStyle = shade;
    ctx.fillRect(offset - 1, 0, w * .32, h);
  }
  const vignette = ctx.createLinearGradient(0, 0, 0, h);
  vignette.addColorStop(0, '#0b040f96');
  vignette.addColorStop(.21, '#1308200a');
  vignette.addColorStop(.7, '#15031409');
  vignette.addColorStop(1, '#090210a6');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  const depth = 35 * unit;
  glow(ctx, cx, cy + depth, rx * 1.18, ry * 1.28, '#06010aff');
  ctx.save();
  ctx.shadowBlur = 28 * dpr;
  ctx.shadowColor = '#08000c';
  ctx.shadowOffsetY = 10 * dpr;
  ctx.fillStyle = '#090711';
  ellipse(ctx, cx, cy + depth, rx * 1.02, ry * 1.02);
  ctx.fill();
  ctx.restore();
  const brass = metal(ctx, cx, rx);
  for (const [z, edge, color] of [[34, 1.018, brass], [31, 1.018, '#110b14'],
    [26, 1.018, brass], [22, 1.019, '#452b2c'], [20, 1.02, brass],
    [12, 1.021, '#140f15'], [10, 1.025, brass], [6, 1.022, '#241a1e'],
    [2, 1.006, '#926741'], [0, 1, '#0c0b11']]) {
    ellipse(ctx, cx, cy + unit * z, rx * edge, ry * edge);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.clip();
  ctx.drawImage(art.vinyl, cx - rx, cy - ry, rx * 2, ry * 2);
  for (let i = 0; i < 240; i++) {
    const r = .342 + i * .00272;
    ctx.strokeStyle = i % 2 ? '#ffebc515' : '#05030c32';
    ctx.lineWidth = .6;
    ellipse(ctx, cx, cy, rx * r, ry * r);
    ctx.stroke();
  }
  ctx.restore();
  return base;
}

// A lane is one turn of a shallow spiral. Project both ends of a cut onto
// that same rotating coordinate system, then interpolate the straight scar.
export function geometry(base, take, idle, reduced = false) {
  const { rx, ry, cx, cy } = base;
  const { record, phase, time, cuts } = take;
  const { leap, duration } = record;
  const pitch = Math.min(.068, .54 / Math.ceil(duration / (leap + recovery)));
  const listening = phase === 'listen' || phase === 'result';
  const cue = phase === 'cue' ? clamp(take.elapsed / cueTime) : +listening;
  // The stylus leads the disc through a shortcut; the turntable catches up.
  let turn = base.home ? idle * .44 : time;
  if (listening) {
    for (const c of take.edit.bridges) {
      const age = take.elapsed - c.at;
      if (age > 0 && age < hop + .38) {
        const advance = (c.end - c.start - hop) * clamp(age / hop);
        turn -= advance * (1 - clamp((age - hop) / .38)) ** 2;
      }
    }
  }
  // Follow her along the front arc without ever losing sight of the blade.
  const rotation = turn * tau / duration;
  const front = Math.PI / 2 + (base.portrait ? 0 : .14);
  const glide = base.home || listening || reduced ? 0 :
    Math.sin(rotation * 2) * (base.portrait ? .105 : base.compact ? .15 : .28);
  const angle = rotation + glide;
  function point(t, lane, offset = 0) {
    const a = front + angle - tau * t / duration;
    const r = .94 - pitch * (lane + t / duration) + offset;
    return { x: cx + rx * r * Math.cos(a), y: cy + ry * r * Math.sin(a), a, r };
  }
  function track(t) {
    let lane = 0;
    for (const cut of cuts) {
      if (cut.start > t) break;
      if (cut.end > t) {
        const p = point(cut.start, lane), q = point(cut.end, lane + 1);
        const f = (t - cut.start) / (cut.end - cut.start);
        return { x: mix(p.x, q.x, f), y: mix(p.y, q.y, f), lane, f, cut };
      }
      lane++;
    }
    return { ...point(t, lane), lane };
  }
  return { ...base, angle, cue, listening, turn, pitch, point, track };
}

export function surface(ctx, g, art, record, clock) {
  const { cx, cy, rx, ry, w, h, angle, unit: u } = g;
  ctx.drawImage(g.layer, 0, 0, w, h);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  ctx.rotate(angle);
  for (let i = 1; i <= 157; i++) {
    const r = .37 + .62 * ((i * .61803) % 1);
    const t = i * 2.296;
    const b = .5 + .48 * Math.sin(t + angle * 2);
    ctx.fillStyle = 'rgba(255,236,198,' + b * .52 + ')';
    ctx.fillRect(Math.cos(t) * r, Math.sin(t) * r, .0019, .0035);
  }
  ctx.save();
  ellipse(ctx, 0, 0, .342, .342);
  ctx.clip();
  ctx.drawImage(art[record.label], -.344, -.344, .688, .688);
  ctx.restore();
  ctx.restore();
  // Brass hub and the point of light at the top of the spindle.
  glow(ctx, cx + 10 * u, cy + 3 * u, 55 * u, 16 * u, '#16050cec');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(u, u);
  ctx.fillStyle = metal(ctx, 0, 22);
  ellipse(ctx, 0, 0, 23, 8);
  ctx.fill();
  ctx.fillRect(-7, -24, 14, 24);
  ctx.fillStyle = metal(ctx, 0, 7);
  ctx.fillRect(-7, -24, 14, 24);
  ctx.fillStyle = '#ffdfa4';
  ellipse(ctx, 0, -24, 7, 3.2);
  ctx.fill();
  ctx.restore();
  glow(ctx, cx - 4 * u, cy - 24 * u, 19 * u, 6 * u, '#ffffc7ae');
  for (let i = 0; i < 41; i++) {
    const x = w * ((i * .3177) % 1) + Math.sin(i + clock * .47) * 14;
    const y = h * .55 * ((i * .754 + 1 - clock * .024 % 1) % 1);
    ctx.fillStyle = 'rgba(255,224,154,' + (.24 + .21 * Math.sin(i * 3 + clock)) + ')';
    ellipse(ctx, x, y, u * 1.15, u * 1.15);
    ctx.fill();
  }
}
