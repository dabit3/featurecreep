import { forms } from './course.js';

const TAU = 2 * Math.PI;
const ink = '#19252b';
const cream = '#fffdf5';
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

export async function loadArt() {
  const names = ['forms', 'plaza', 'harbor', 'sunset'];
  const entries = await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    return [name, image];
  }));
  return Object.fromEntries(entries);
}

function gradient(ctx, y, height, ...stops) {
  const paint = ctx.createLinearGradient(0, y, 0, y + height);
  stops.forEach((color, i) => paint.addColorStop(i / (stops.length - 1), color));
  return paint;
}

function polygon(ctx, color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function pill(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
}

// The playfield and touch hit boxes share the same three contact surfaces.
export function layout(width, height, toolbar) {
  const top = Math.min(toolbar + 6, height * .28);
  const gap = (height - top) / 3.14;
  const step = width * clamp(.105 + gap / width * .64, .146, .22);
  const x = width * .19;
  const size = Math.min(clamp(42, gap * .5, gap * .59), step * .57, 132);
  const ground = lane => top + (lane + .76) * gap;
  return {
    width, height, top, x, gap, step, size, ground,
    laneAt: y => clamp(Math.floor((y - top) / gap), 0, 2),
  };
}

function backdrop(image, view, ratio) {
  const { width, height } = view;
  const layer = document.createElement('canvas');
  const w = Math.max(width * 1.14, height * 2.08);
  const h = Math.max(height, w * .355);
  layer.width = Math.round(w * ratio);
  layer.height = Math.round(height * ratio);
  const ctx = layer.getContext('2d', { alpha: false });
  ctx.scale(ratio, ratio);
  ctx.drawImage(image, 0, (height - h) * .52, w, h);
  ctx.fillStyle = gradient(ctx, 0, height, '#fff9eb09', '#fff9ed38', '#fbf5eb52');
  ctx.fillRect(0, 0, w, height);
  return { layer, w };
}

function supports(ctx, view, offset) {
  const { gap, width, height, ground } = view;
  const span = Math.max(gap * 2.45, width / 5);
  const thickness = gap * .15;
  const face = gradient(ctx, 0, height, '#d7d6cb', '#f6f2e9', '#e1d8c6');
  for (let x = span * .63 - offset % span; x < width + thickness; x += span) {
    const y = ground(0);
    ctx.fillStyle = face;
    ctx.fillRect(x, y, thickness, height);
    polygon(ctx, '#aca49b', x + thickness, y, x + thickness * 1.55, y,
      x + thickness * 1.55, height, x + thickness, height);
    for (let i = 0; i < 3; i++) {
      const rail = ground(i);
      const t = thickness;
      polygon(ctx, '#31425745', x, rail, x + 1.55 * t, rail, x + 1.55 * t, rail + 3.8 * t, x, rail + 2.4 * t);
      polygon(ctx, '#b4b0a9', x - t, rail, x + 2.45 * t, rail, x + 1.55 * t, rail + 2.1 * t, x, rail + 2.1 * t);
      polygon(ctx, '#f5f1e5', x - t, rail, x + 1.9 * t, rail, x + t, rail + 2.1 * t, x, rail + 2.1 * t);
    }
  }
}

function deck(ctx, view, lane, offset, accent) {
  const { width, gap, ground } = view;
  const y = ground(lane);
  const depth = Math.max(3, gap * (.08 + lane * .024));
  const front = y + depth * .56;
  const top = front - depth;
  const face = Math.max(4, gap * .106);
  const stripe = Math.max(2, face * .32);
  ctx.fillStyle = '#29394925';
  ctx.fillRect(0, front + face, width, 2);
  ctx.fillStyle = gradient(ctx, top, depth, '#c3beb2', '#f9f5e9', '#fffdf5');
  ctx.fillRect(0, top, width, depth + 1);
  ctx.fillStyle = gradient(ctx, front, face, '#667477', '#30414b', '#1e2c37');
  ctx.fillRect(0, front, width, face);
  ctx.fillStyle = accent || '#9eacaf';
  ctx.fillRect(0, front + face * .21, width, stripe);
  ctx.fillStyle = '#ffffff88';
  ctx.fillRect(0, front + face * .21, width, .75);

  const span = Math.max(gap * 1.08, 80);
  for (let x = -offset % span; x < width + depth; x += span) {
    polygon(ctx, '#27344238', x, front, x + depth * .74, top, x + depth * .74 + 1, top, x + 1, front);
    ctx.fillStyle = '#111f2c55';
    ctx.fillRect(x, front, 1.3, face);
    ctx.fillStyle = '#fffef980';
    ctx.fillRect(x + 1, front, 1, face);
    if (face > 7) {
      ctx.fillStyle = '#dbe7e89c';
      ctx.fillRect(x + 5, front + face * .7, 2, 1.5);
    }
    if (accent) {
      const cy = front + face * .21;
      for (let n = 0; n < 3; n++) {
        const left = x + 14 + n * stripe * 1.5;
        polygon(ctx, '#fffcdbbf', left, cy, left + stripe, cy, left + stripe * .45, cy + stripe, left - stripe * .55, cy + stripe);
      }
    }
  }
}

function shadow(ctx, x, y, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, width * .103);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, '#20262eff');
  glow.addColorStop(.48, '#27253088');
  glow.addColorStop(.78, color + '3a');
  glow.addColorStop(1, '#19181200');
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function line(ctx, view, lane) {
  const { x, top, gap, ground } = view;
  const first = top + gap * .055;
  const last = ground(2) + gap * .27;
  const dark = '#152431ab';
  const r = clamp(gap * .06, 3, 11);
  ctx.strokeStyle = dark;
  ctx.lineWidth = clamp(gap * .014, 1.3, 2.5);
  ctx.setLineDash([r * .55, r * .65]);
  ctx.beginPath();
  ctx.moveTo(x, first);
  ctx.lineTo(x, last);
  ctx.stroke();
  ctx.setLineDash([]);
  polygon(ctx, ink, x - r, first - r, x + r, first - r, x, first + r * .3);
  polygon(ctx, ink, x - r, last + r, x + r, last + r, x, last - r * .3);
  const y = ground(lane) + gap * .1;
  pill(ctx, ink, x - r * 2.1, y - r * .46, r * 4.2, r * .92);
  pill(ctx, cream, x - r * 1.74, y - r * .2, r * 3.48, r * .4);
}

function laneSign(ctx, view, lane, active) {
  const { ground, gap, width, size } = view;
  const d = clamp(Math.min(gap * .25, width * .06), 15, 38);
  const x = Math.min(width * .055, 60);
  const y = ground(lane) - size * .52;
  ctx.fillStyle = active ? ink : '#fffdf4d9';
  ctx.strokeStyle = active ? cream : '#15252e70';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(x, y, d / 2, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = active ? cream : ink;
  ctx.font = '700 ' + Math.round(d * .51) + 'px AffinityMono,monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(lane + 1, x, y);
}

function sprite(ctx, atlas, form, solid, x, y, size) {
  const index = 'qwer'.indexOf(form);
  ctx.drawImage(atlas, 256 * index, solid ? 256 : 0, 256, 256,
    x - size / 2, y - size * 252 / 256, size, size);
}

// Match each outline to the same bottom pivot and bounds as its atlas cell.
function outline({ sides }) {
  const sector = sides ? TAU / sides : 0;
  const points = Array.from({ length: 120 }, (_, i) => {
    const a = TAU * i / 120;
    const angle = a + (sides === 4 ? Math.PI / 4 : 0);
    const r = sides ? Math.cos(sector / 2) / Math.cos(angle % sector - sector / 2) : 1;
    return { x: Math.sin(a) * r, y: -Math.cos(a) * r };
  });
  const right = Math.max(...points.map(p => p.x));
  const bottom = Math.max(...points.map(p => p.y));
  const height = sides === 3 ? 238 : sides === 5 ? 242 : 248;
  return points.map(({ x, y }) => [x * 124 / right / 256, (y - bottom) * height / (1 + bottom) / 256]);
}

const outlines = Object.fromEntries(Object.entries(forms).map(([key, form]) => [key, outline(form)]));

function morph(ctx, atlas, from, to, t, size) {
  const mix = (a, b) => Math.round(lerp(a, b, t));
  const channels = form => forms[form].color.slice(1).match(/../g).map(c => parseInt(c, 16));
  const target = channels(to);
  const rgb = channels(from).map((value, i) => mix(value, target[i]));
  const color = 'rgb(' + rgb.join(',') + ')';
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < outlines[from].length; i++) {
    const [x, y] = outlines[from][i];
    const [tx, ty] = outlines[to][i];
    ctx.lineTo(lerp(x, tx, t) * size, lerp(y, ty, t) * size);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = gradient(ctx, -size, size, '#ffffff66', '#ffffff00', '#17112537');
  ctx.fill();
  ctx.globalAlpha = clamp(1 - Math.min(t, 1 - t) * 3);
  sprite(ctx, atlas, t < .5 ? from : to, true, 0, 0, size);
  ctx.globalAlpha = 1;
}

function eyes(ctx, triangle, size, happy, hurt, blink) {
  ctx.save();
  ctx.scale(size, size);
  ctx.translate(lerp(.085, .045, triangle), lerp(-.475, -.315, triangle));
  ctx.lineWidth = .042;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  for (const dx of [-.113, .113]) {
    if (hurt || blink || happy) {
      ctx.beginPath();
      ctx.moveTo(dx - .048, .012);
      ctx.lineTo(dx, happy ? -.046 : 0);
      ctx.lineTo(dx + .048, .012);
      if (hurt) {
        ctx.moveTo(dx - .04, -.047);
        ctx.lineTo(dx + .04, .04);
        ctx.moveTo(dx + .04, -.047);
        ctx.lineTo(dx - .04, .04);
      }
      ctx.stroke();
    } else {
      pill(ctx, '#17232a', dx - .046, -.10, .092, .2);
      pill(ctx, '#fffdf5', dx - .023, -.075, .034, .04);
    }
  }
  if (happy) {
    ctx.beginPath();
    ctx.arc(0, .085, .066, .15, Math.PI - .15);
    ctx.stroke();
  }
  ctx.restore();
}

function trail(ctx, x, y, size, color, time) {
  for (let i = 0; i < 5; i++) {
    const wave = Math.cos(time * 12 + i * 4);
    const end = x - size * .32;
    const w = size * (.63 + wave * .14 + (i % 2) * .25);
    const h = size * (i % 2 ? .045 : .075);
    pill(ctx, i % 2 ? '#fffef6ec' : color + 'bd', end - w, y - size * (.18 + i * .13), w, h);
  }
}

function burst(ctx, x, y, size, event, age, reduced) {
  const { points, protectedMiss, streak, form } = event;
  const t = clamp(age / .63);
  const color = points ? forms[form].color : protectedMiss ? '#1261bf' : '#e43426';
  ctx.save();
  ctx.globalAlpha = 1 - smooth(clamp((t - .66) / .34));
  if (!reduced) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = Math.max(1, size * .064 * (1 - t));
    ctx.strokeStyle = cream;
    ctx.beginPath();
    ctx.arc(0, 0, size * (.5 + t * .8), 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 18; i++) {
      const angle = i * 2.4;
      const dist = size * (.42 + (1 - (1 - t) ** 3) * (.35 + (i % 7) * .12));
      const r = size * (.037 + (i % 3) * .022) * (1 - .7 * t);
      ctx.save();
      ctx.translate(Math.cos(angle) * dist, Math.sin(angle) * dist * .88 + size * .52 * t * t);
      ctx.rotate(angle + t * 5);
      ctx.fillStyle = i % 3 ? color : cream;
      if (points && i % 2) pill(ctx, ctx.fillStyle, -r, -r, r * 2, r * 2);
      else ctx.fillRect(-r, -r / 2, r * 2.4, r);
      ctx.restore();
    }
    ctx.restore();
  }
  const message = points ? '+' + points + (streak % 5 === 0 ? '  ×' + streak : '') : protectedMiss ? 'Saved' : '−1 ♥';
  const font = clamp(size * .27, 13, 25);
  ctx.font = '750 ' + font + 'px Affinity,sans-serif';
  const w = ctx.measureText(message).width + font * 1.1;
  const h = font * 1.55;
  const left = x + size * .45;
  const top = Math.max(4, y - size * (.35 + (reduced ? 0 : t * .36)) - h * .5);
  pill(ctx, !points && !protectedMiss ? '#bf281d' : ink, left, top, w, h);
  ctx.fillStyle = cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, left + w / 2, top + h * .49);
  ctx.restore();
}

function player(ctx, run, view, atlas, state) {
  const { x, ground, size, gap } = view;
  const { form, lane } = run;
  const { reduced, clock, last, fromLane, fromForm, hopped, changed } = state;
  const jump = reduced ? 1 : clamp((clock - hopped) / .205);
  const mix = reduced ? 1 : clamp((clock - changed) / .154);
  const flight = Math.sin(jump * Math.PI);
  const age = clock - (last?.clock ?? -10);
  const hurt = last && !last.points && !last.protectedMiss && age < .36;
  const happy = last?.points && age < .25;
  const y = ground(lerp(fromLane, lane, smooth(jump))) - flight * gap * .185;
  const color = forms[form].color;
  const d = Math.min(size * 1.2, gap * .66);
  const squash = reduced ? 0 : .19 * Math.sin(mix * TAU) +
    .12 * Math.sin(Math.PI * clamp(age / .17)) + .025 * Math.sin(clock * 6.2);
  const lift = reduced || run.phase !== 'running' ? 0 : Math.abs(Math.sin(clock * 10)) * d * .042;
  const sy = y - lift;
  const moving = !reduced && run.phase === 'running';
  const shield = run.time < run.shieldUntil && run.lives > 0;

  shadow(ctx, x + d * .08, ground(lane), d * (.78 - flight * .35), color);
  if (moving) trail(ctx, x, sy, Math.min(d, view.width * .096), color, clock);
  ctx.save();
  ctx.translate(x, sy);
  ctx.rotate(.14 * flight + (hurt && !reduced ? Math.sin(age * 55) * .075 : 0));
  ctx.scale(1 + squash, 1 - squash + .1 * flight);
  if (mix < 1) morph(ctx, atlas, fromForm, form, smooth(mix), d);
  else sprite(ctx, atlas, form, true, 0, 0, d);
  const triangle = lerp(Number(fromForm === 'e'), Number(form === 'e'), smooth(mix));
  eyes(ctx, triangle, d, happy, hurt, !reduced && clock % 3.2 > 3.05);
  if (hurt) {
    ctx.strokeStyle = '#fff7ee';
    ctx.lineWidth = Math.max(1.7, d * .038);
    ctx.beginPath();
    ctx.moveTo(-d * .12, -d * .9);
    ctx.lineTo(-d * .23, -d * .6);
    ctx.lineTo(-d * .1, -d * .46);
    ctx.lineTo(-d * .24, -d * .14);
    ctx.stroke();
  }
  ctx.restore();
  if (shield) {
    ctx.strokeStyle = '#ffffffeb';
    ctx.fillStyle = '#6ac7ff2b';
    ctx.lineWidth = clamp(d * .048, 2, 5);
    ctx.beginPath();
    ctx.arc(x, sy - d * .49, d * .69, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  if (last && age < .63) burst(ctx, x, ground(last.lane) - d / 2, d, last, age, reduced);
  if (run.phase === 'ready' && gap >= 76 && sy - d - view.top > 30) {
    const font = clamp(d * .15, 10, 15);
    const label = Math.max(4, sy - d * (1 - squash) - font * 2.5);
    const w = font * 4.1;
    const h = font * 1.72;
    pill(ctx, ink, x - w / 2, label, w, h);
    polygon(ctx, ink, x - font * .5, label + h - 1, x + font * .5, label + h - 1, x, label + h + font * .46);
    ctx.fillStyle = cream;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + font + 'px AffinityMono,monospace';
    ctx.fillText('YOU', x, label + h / 2);
  }
}

export function createTrack(canvas, toolbar, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let run, view, background, state;
  const used = [];

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    view = layout(width, height, toolbar.offsetTop + toolbar.offsetHeight);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    background = backdrop(art[run.course.scene], view, ratio);
  }

  function draw(reduced) {
    const { width, height, x, ground, step, size } = view;
    const { course, time, lane, form, passed } = run;
    const scroll = reduced ? 0 : time / course.tempo * step;
    const progress = reduced ? 0 : time / course.gates.at(-1).at;
    const crop = { plaza: .32, harbor: 0, sunset: .16 }[course.scene];
    const range = background.w - width;
    const shift = Math.min(range, width * .2);
    ctx.drawImage(background.layer, -((range - shift) * crop + shift * progress), 0, background.w, height);
    supports(ctx, view, scroll * .63);
    for (let i = 0; i < 3; i++) deck(ctx, view, i, scroll, i === lane && forms[form].color);
    line(ctx, view, lane);
    for (let j = Math.max(0, passed - 3); j < course.gates.length; j++) {
      const gate = course.gates[j];
      const gx = x + (gate.at - time) / course.tempo * step;
      if (gx > width + size) break;
      if (gx < -size) continue;
      ctx.globalAlpha = j < passed ? .36 * clamp((gx + size) / x) : 1;
      for (let i = 0; i < 3; i++) {
        if (used[j] === i) continue;
        const type = gate.lanes[i];
        const y = ground(i);
        const scale = type === 'e' ? 1.07 : type === 'w' ? .93 : 1;
        const d = size * scale;
        shadow(ctx, gx + d * .1, y, d * (type === 'q' ? .56 : .75), forms[type].color);
        sprite(ctx, art.forms, type, false, gx, y, d);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 3; i++) laneSign(ctx, view, i, i === lane);
    state.reduced = reduced;
    player(ctx, run, view, art.forms, state);
  }

  return {
    reset(next) {
      run = next;
      used.length = 0;
      state = { clock: 0, hopped: -1, changed: -1, fromLane: run.lane, fromForm: run.form };
      resize();
    },
    resize,
    frame(dt, reduced) {
      state.clock += dt;
      draw(reduced);
    },
    laneAt(clientY) { return view.laneAt(clientY - canvas.getBoundingClientRect().top); },
    impact(event) {
      used.push(event.lane);
      state.last = { ...event, clock: state.clock };
    },
    change(lane, form) {
      if (lane !== run.lane) {
        const t = smooth(clamp((state.clock - state.hopped) / .205));
        state.fromLane = lerp(state.fromLane, lane, t);
        state.hopped = state.clock;
      }
      if (form !== run.form) {
        state.fromForm = form;
        state.changed = state.clock;
      }
    },
  };
}
