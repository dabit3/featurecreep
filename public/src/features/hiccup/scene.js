import { exhibits, opening, trace } from './tour.js';
import { drawGiraffe, pose, ease } from './giraffe.js';

const tau = 2 * Math.PI;
const backdrops = ['atrium', 'rotunda', 'glass'];
const clamp = v => Math.max(0, Math.min(1, v));

export async function loadArt() {
  const names = [...backdrops, 'freedom', 'torso', 'front', 'pippin', 'chew', 'blink', 'hick',
    'amphora', 'porcelain', 'crystal', 'plinth'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function shadow(ctx, x, y, width, height, strength) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, 'rgba(55,21,9,' + strength + ')');
  gradient.addColorStop(1, 'rgba(55,21,9,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function geometry(view, vase) {
  const { w, h, mobile } = view;
  const far = vase.depth > 1;
  const unit = Math.min(w / 1090 * (1 + mobile * .105), h / 736) * (far ? .79 : 1);
  const foot = h * ((far ? .776 : .838) - mobile * (far ? .068 : .044));
  const y = foot - 168 * unit;
  return { x: w * vase.x, y, unit, vessel: unit * (1 + mobile * .145), foot };
}

function displayCase(ctx, art, view, vase) {
  const { x, y, unit, vessel, foot } = geometry(view, vase);
  ctx.save();
  ctx.translate(x, foot);
  ctx.scale(unit, unit);
  ctx.save();
  ctx.transform(1, 0, -.72, -.32, 0, -6);
  ctx.globalAlpha = .19;
  ctx.filter = 'brightness(0.16)';
  ctx.drawImage(art.plinth, -105, -174, 210, 174);
  ctx.restore();
  ctx.save();
  ctx.scale(1, -.58);
  ctx.globalAlpha = .17;
  ctx.drawImage(art.plinth, -105, -174, 210, 174);
  ctx.restore();
  shadow(ctx, 0, -6, 150, 22, .86);
  ctx.drawImage(art.plinth, -105, -174, 210, 174);
  ctx.restore();
  if (!vase.broken) {
    shadow(ctx, x, y, vessel * 65, vessel * 5, .85);
    ctx.drawImage(art[vase.material], x - 65 * vessel, y - 170 * vessel, 130 * vessel, 170 * vessel);
  }
}

function shatter(ctx, art, view, shot, age) {
  const { x, y, vessel: unit, foot } = geometry(view, shot.vase);
  const image = art[shot.vase.material];
  const t = age;
  ctx.save();
  ctx.globalAlpha = clamp((1.05 - t) * 3);
  for (let i = 0; i < 32; i++) {
    const col = i % 5, row = Math.floor(i / 5);
    const dx = (col - 2) * 26, dy = (row - 6) * 25;
    const vx = dx * 3 + 130 * Math.sin(i * 7);
    const vy = -260 + 185 * Math.cos(i * 3);
    const ground = (foot - y) / unit - 10;
    let v = dy + t * (vy + 800 * t);
    if (v > ground) v = ground - Math.max(0, 46 * Math.sin((v - ground) * .014));
    ctx.save();
    ctx.translate(x + unit * (dx + vx * t), y + unit * v);
    ctx.scale(unit, unit);
    ctx.rotate(i * t * .6);
    ctx.beginPath();
    ctx.moveTo(-16, -16);
    ctx.lineTo(16, -8);
    ctx.lineTo(9, 16);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(image, -65 - dx, -170 - dy, 130, 170);
    ctx.restore();
  }
  ctx.restore();
}

function backdrop(ctx, image, view) {
  const { w, h, mobile, wide } = view;
  const { width, height } = image;
  // Keep four casements in view. On phones crop into the skylight and
  // foreshorten the floor separately from the band containing the arches.
  const rail = h * (.238 + mobile * .094 - wide * .066);
  const sill = h * (.756 - mobile * .086 + wide * .02);
  const crop = mobile * .255;
  ctx.drawImage(image, width * crop, 0, width * (1 - crop * 2), height * .238, 0, 0, w, rail + 1);
  ctx.drawImage(image, 0, height * .238, width, height * .518, 0, rail, w, sill - rail + 1);
  ctx.drawImage(image, width * crop, height * .756, width * (1 - crop * 2), height * .244,
    0, sill, w, h - sill);
}

function sparkle(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.fillStyle = '#fffede';
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(.09, -.11, .78, 0);
  ctx.quadraticCurveTo(.09, .11, 0, 1);
  ctx.quadraticCurveTo(-.09, .11, -.78, 0);
  ctx.quadraticCurveTo(-.09, -.11, 0, -1);
  ctx.fill();
  ctx.restore();
}

function doors(ctx, view, gate, charged, time) {
  const { w, h, mobile, wide } = view;
  const top = h * (.432 + mobile * .026 - wide * .034);
  const bottom = h * (.752 - mobile * .086 + wide * .02);
  const gap = w * gate.gap;
  const panel = w * .12;
  const gold = gate.depth === 2 && !charged;
  ctx.save();
  ctx.translate(gate.center * w, top);
  const light = ctx.createLinearGradient(0, 0, 0, bottom - top);
  light.addColorStop(0, '#fffdea00');
  light.addColorStop(.8, gold ? '#fc8e1d60' : '#5bfbd959');
  light.addColorStop(1, '#ffffeeea');
  ctx.fillStyle = light;
  ctx.fillRect(-panel / 2, 0, panel, bottom - top);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const left = side * (gate.x - gate.center) * w + gap / 2;
    const size = panel / 2 - left;
    if (size > 1) {
      const pane = ctx.createLinearGradient(left, 0, panel / 2, bottom - top);
      pane.addColorStop(0, '#123f51eb');
      pane.addColorStop(.45, '#46919bcd');
      pane.addColorStop(.46, '#85bfc5df');
      pane.addColorStop(.54, '#6aa3afdb');
      pane.addColorStop(.55, '#285664db');
      pane.addColorStop(1, '#0b3038ef');
      ctx.fillStyle = pane;
      ctx.fillRect(left, 0, size, bottom - top);
      ctx.strokeStyle = '#f7d580';
      ctx.lineWidth = Math.min(3, 1 + w / 880);
      ctx.strokeRect(left, 0, size, bottom - top);
      if (size > 9) {
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left + size / 2, 0);
        ctx.lineTo(left + 2, (bottom - top) / 2);
        ctx.lineTo(left + size / 2, bottom - top);
        ctx.lineTo(left + size - 2, (bottom - top) / 2);
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.translate((gate.x - gate.center) * w, 0);
  ctx.strokeStyle = gold ? '#f98711' : '#009f75';
  ctx.lineWidth = Math.max(1.5, Math.min(4, w / 390));
  ctx.shadowBlur = 11;
  ctx.shadowColor = '#fff8af';
  ctx.strokeRect(-gap / 2, 0, gap, bottom - top);
  ctx.shadowBlur = 0;
  for (let i = 0; i < 9; i++) {
    const f = (i * .369 + time * .28) % 1;
    sparkle(ctx, gap * .62 * Math.sin(12 * i), (1 - f) * (bottom - top),
      Math.sin(f * Math.PI) * Math.min(9, 2 + w * .007));
  }
  ctx.restore();
}

function flag(ctx, view, gate, state, time) {
  const { w, h, mobile, wide } = view;
  const need = gate.depth === 2 && !state.charged;
  const title = need ? 'FAR · 2×' : state.room === 5 ? 'EXIT' : 'OPEN';
  const scale = Math.min(w * .00155, Math.max(.59, h / 740), 1.55);
  ctx.save();
  ctx.translate(gate.x * w, h * (.36 + mobile * .04 - wide * .03) + Math.sin(time * 4) * scale * 2);
  ctx.scale(scale, scale);
  ctx.shadowColor = '#351d0f75';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  const paint = ctx.createLinearGradient(0, -19, 0, 19);
  paint.addColorStop(0, need ? '#c4661c' : '#107b65');
  paint.addColorStop(1, need ? '#973506' : '#064a40');
  ctx.fillStyle = paint;
  ctx.strokeStyle = '#ffde8e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-43, -18);
  ctx.lineTo(43, -18);
  ctx.lineTo(50, 0);
  ctx.lineTo(43, 18);
  ctx.lineTo(10, 18);
  ctx.lineTo(0, 29);
  ctx.lineTo(-10, 18);
  ctx.lineTo(-43, 18);
  ctx.lineTo(-50, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#fffbe7';
  ctx.textAlign = 'center';
  ctx.font = '700 18px "HM Spline", sans-serif';
  ctx.fillText(title, 0, 6);
  ctx.restore();
}

function sight(ctx, view, target, pose, hit) {
  const { w, h } = view;
  const { top, width, direction, center } = pose;
  const color = { vase: '#b52722', window: '#00795e', wall: '#214653', short: '#a7530f' }[hit.kind];
  const radius = Math.max(10, Math.min(22, h * .028, w * .031));
  const x = top.x + (center ? 0 : direction * width * .38);
  const y = top.y + width * .13;
  if (Math.abs(x - target.x) < width * .18 || center) {
    target = { x: target.x, y: Math.max(target.y, top.y + width * .32) };
  }
  const length = Math.hypot(target.x - x, target.y - y);
  ctx.save();
  const n = Math.round(length / (radius * .85));
  for (let i = 1; i < n - 1; i++) {
    const f = i / n;
    ctx.beginPath();
    ctx.arc(x + (target.x - x) * f, y + (target.y - y) * f, radius * .166, 0, tau);
    ctx.fillStyle = '#fff9d9';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(target.x, target.y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.fillStyle = color + 'd9';
  ctx.strokeStyle = '#fffad9';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#24160699';
  ctx.shadowBlur = 4;
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.scale(radius, radius);
  ctx.beginPath();
  if (hit.kind === 'window') {
    ctx.moveTo(-.5, 0); ctx.lineTo(-.12, .36); ctx.lineTo(.5, -.36);
  } else if (hit.kind === 'vase') {
    ctx.moveTo(-.36, -.36); ctx.lineTo(.36, .36);
    ctx.moveTo(-.36, .36); ctx.lineTo(.36, -.36);
  } else if (hit.kind === 'short') {
    ctx.moveTo(-.35, .13); ctx.lineTo(0, -.28); ctx.lineTo(.35, .13);
  } else {
    ctx.moveTo(-.5, 0); ctx.lineTo(.5, 0);
    ctx.moveTo(0, -.5); ctx.lineTo(0, .5);
  }
  ctx.lineWidth = .17;
  ctx.stroke();
  ctx.restore();
}

function leaves(ctx, view, p) {
  const { w, h } = view;
  const { top, width, direction, meal } = p;
  for (let i = 0; i < 5; i++) {
    const t = clamp((.94 - meal - i * .07) * 2.05);
    if (!t || t === 1) continue;
    const arc = Math.sin(t * Math.PI);
    const x = (1 - t) * (w * .5 + Math.min(110, w * .17)) + t * (top.x + width * direction * .4);
    const y = (1 - t) * h + t * (top.y + width * .14);
    const r = width * .085;
    ctx.save();
    ctx.translate(x + arc * r * (i - 2), y - arc * width * .28);
    ctx.rotate(4 * t + i * 1.3);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.quadraticCurveTo(0, -r, r, 0);
    ctx.quadraticCurveTo(0, r, -r, 0);
    ctx.fillStyle = i % 2 ? '#a2da38' : '#6caf10';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#3b640c';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r * .6, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function burst(ctx, p, age) {
  const f = clamp((age + .1) * 1.8);
  ctx.save();
  ctx.translate(p.top.x, p.top.y);
  ctx.globalAlpha = 1 - f;
  ctx.strokeStyle = '#fffbc5';
  ctx.lineWidth = p.size * .036 * (1 - f);
  ctx.shadowColor = '#ff9414';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(0, 0, p.size * (.18 + f * .55), 0, tau);
  ctx.stroke();
  for (let i = 0; i < 14; i++) {
    ctx.rotate(tau / 14);
    sparkle(ctx, p.size * (.24 + f * (.5 + .24 * Math.sin(i * 5))), 0, p.size * .088 * (1 - f));
  }
  ctx.restore();
}

function exclaim(ctx, view, state, target, age) {
  const { w, h } = view;
  const { kind } = state.shot;
  const collision = age >= .06 && kind !== 'window';
  const size = Math.min(h * .072, w * .082, 89);
  const word = collision ? { vase: 'CRASH!', short: 'Oof!', wall: 'Bonk!' }[kind]
    : state.charged ? 'HIC ×2!' : 'HIC!';
  const x = target.x + (state.aim > .5 ? -1 : 1) * size * 1.6;
  ctx.save();
  ctx.translate(Math.max(size * 2, Math.min(w - size * 2, x)), h * .405);
  ctx.rotate(-.115);
  ctx.globalAlpha = clamp((.81 - age) * 5);
  ctx.textAlign = 'center';
  ctx.font = size + 'px "HM Young", Georgia, serif';
  ctx.lineWidth = size * .163;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff5d7';
  ctx.fillStyle = collision ? '#ac2b14' : '#063f44';
  ctx.strokeText(word, 0, 0);
  ctx.fillText(word, 0, 0);
  ctx.restore();
}

export function createScene(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const plate = document.createElement('canvas');
  const bg = plate.getContext('2d', { alpha: false });
  let view, cache;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2.5, 2500 / w, 1800 / h);
    view = { w, h, mobile: clamp((1.3 - w / h) * 1.4), wide: clamp((w / h - 2) * .75) };
    canvas.width = plate.width = Math.round(w * dpr);
    canvas.height = plate.height = Math.round(h * dpr);
    for (const c of [ctx, bg]) c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    cache = '';
  }

  function draw(state, time, still, meal) {
    const { w, h, mobile } = view;
    const { shot, phase, room } = state;
    const age = shot ? shot.age - shot.impact : 0;
    const smashed = shot?.kind === 'vase' && age >= 0;
    const key = [room, state.reverse, state.missing, smashed].join('/');
    const won = phase === 'won';
    if (cache !== key) {
      cache = key;
      if (won) {
        const scale = Math.max(w / art.freedom.width, h / art.freedom.height);
        const width = scale * art.freedom.width, height = scale * art.freedom.height;
        bg.drawImage(art.freedom, (w - width) / 2, (h - height) / 2, width, height);
      } else {
        backdrop(bg, art[backdrops[Math.floor(room / 2)]], view);
        for (const v of exhibits(state)) {
          if (smashed && v.slot === shot.vase.slot) v.broken = true;
          displayCase(bg, art, view, v);
        }
      }
    }
    const beat = still ? 0 : time;
    const hit = won ? {} : shot || trace(state);
    const gate = won ? null : opening(state);
    const target = { x: w * state.aim, y: h * (.502 + mobile * .022) };
    if (hit.vase) {
      const { y, vessel } = geometry(view, hit.vase);
      target.y = y - 80 * vessel;
    }
    const p = pose(view, state, target, beat, still, meal);
    const zoom = !still && p.pull ? 1 + .85 * p.pull : 1;
    ctx.save();
    if (zoom > 1) {
      ctx.translate(target.x, target.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-target.x, -target.y);
    } else if (!still && smashed) {
      ctx.translate(5 * Math.sin(age * 124) * Math.exp(-12 * age), 0);
    }
    ctx.drawImage(plate, 0, 0, w, h);
    if (gate) doors(ctx, view, gate, state.charged, beat);
    if (!still) {
      for (let i = 0; i < 40; i++) {
        const x = (i * .618 + beat * .013) % 1, y = (i * .251 + beat * .035) % 1;
        sparkle(ctx, x * w, y * h, (2 + Math.sin(i + beat)) * 1.15);
      }
    }
    if (phase !== 'lost') drawGiraffe(ctx, art, state, p, beat, still);
    if (!still && meal && !shot) leaves(ctx, view, p);
    if (!still && shot && state.charged && age > -.1 && age < .45) burst(ctx, p, age);
    if (smashed) shatter(ctx, art, view, shot, still ? .28 : age);
    if (!won && phase !== 'lost') {
      if (shot) exclaim(ctx, view, state, target, age);
      else {
        if (phase !== 'ready') sight(ctx, view, target, p, hit);
        flag(ctx, view, gate, state, beat);
      }
    }
    ctx.restore();
    if (p.pull > .4) {
      ctx.fillStyle = 'rgba(255,247,217,' + ease((p.pull - .4) / .6) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  }
  resize();
  return { draw, resize };
}
