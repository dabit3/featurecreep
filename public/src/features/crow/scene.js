import { BARN, CORN, FLIGHT, GAZE, HEIGHT, PECK, PERCHES, RETURN, clamp, distracted, fieldPoint } from './harvest.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const sprites = [
  'basket', 'straw', 'stalk', 'ear', 'hat', 'walk', 'stride', 'still',
  'post', 'crow', 'turn', 'swoop', 'wing',
];

export async function makeField(canvas, guide) {
  const c = canvas.getContext('2d');
  const art = {};
  await Promise.all(sprites.map(async key => {
    const image = new Image();
    image.src = new URL('./art/' + key + '.webp', import.meta.url);
    await image.decode();
    art[key] = image;
  }));

  let width, height, left, top, sx, sy, size, reduced;
  let effects = [];
  let time = 0;
  let lastStep = 0;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const portrait = width < height * .75;
    top = height * (portrait ? .345 : .338);
    const bottom = guide.offsetTop - Math.max(height * .02, 7);
    sy = (bottom - top) / HEIGHT;
    sx = Math.min(width * .78, height * 1.68) / 100;
    left = (width - sx * 100) / 2;
    size = Math.min(height * .152, width * .18, (bottom - top) * .35);
  }
  resize();

  function screen({ x, y }) {
    return { x: left + x * sx, y: top + y * sy };
  }
  function scaleAt(p) {
    return size * (.86 + .29 * p.y / HEIGHT);
  }
  function point(event, state, aim) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!aim) {
      const barn = screen(BARN);
      if (Math.abs(x - barn.x) < Math.max(28, size * .65) && y < top + sy * 8) return BARN;
      const hat = state.hat;
      if (hat && !hat.returning && hat.age >= FLIGHT) {
        const pos = screen(hat.to);
        if (Math.hypot(x - pos.x, y - pos.y + size * .14) < Math.max(18, size * .29)) return hat.to;
      }
      for (const ear of state.ears) {
        const pos = screen(ear);
        const h = scaleAt(ear);
        if (Math.abs(x - pos.x) <= Math.max(20, h * .41) &&
          y >= pos.y - h * 1.08 && y <= pos.y + Math.max(9, h * .12)) return ear;
      }
    }
    return fieldPoint((x - left) / sx, (y - top) / sy);
  }
  function sprite(key, x, y, w, px = .5, py = 1, flip = 1, rotation = 0) {
    const img = art[key];
    const h = img.height * w / img.width;
    c.save();
    c.translate(x, y);
    c.scale(flip, 1);
    if (rotation) c.rotate(rotation);
    c.drawImage(img, -px * w, -py * h, w, h);
    c.restore();
  }
  function spot(x, y, w, h, color) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'transparent');
    c.fillStyle = glow;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function shadow(x, y, h) {
    c.save();
    c.translate(x, y);
    c.rotate(.45);
    spot(h * .45, 0, h * .8, h * .15, '#2910059c');
    c.restore();
    spot(x, y, h * .42, h * .095, '#210c01cf');
  }
  function ring(x, y, radius, color, thick = 2, stretch = 1, end = 1) {
    c.beginPath();
    c.ellipse(x, y, radius, radius * stretch, 0, -Math.PI / 2, TAU * end - Math.PI / 2);
    c.lineWidth = thick;
    c.strokeStyle = color;
    c.stroke();
  }
  function label(x, y, text, bg, fg = '#fff6d1') {
    const f = clamp(size * .14, 11, 19);
    c.save();
    c.font = '600 ' + f + 'px "Crow Sign", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + f * 1.4;
    c.translate(clamp(x, w / 2 + 3, width - w / 2 - 3), y);
    c.beginPath();
    c.roundRect(-w / 2, -.8 * f, w, f * 1.6, f * .5);
    c.fillStyle = bg;
    c.strokeStyle = '#ffedb4cc';
    c.lineWidth = 1.25;
    c.fill();
    c.stroke();
    c.fillStyle = fg;
    c.fillText(text, 0, .06 * f);
    c.restore();
  }
  function landscape(t) {
    for (let i = 0; i < 6; i++) {
      const edge = i % 2 ? width : 0;
      const h = size * (1.1 + .2 * i);
      sprite('straw', edge + (i % 2 ? -1 : 1) * (i < 4 ? -.12 : .14) * h,
        height * (.72 + .15 * Math.floor(i / 2)), h, .5, 1, i % 2 ? -1 : 1, Math.sin(1.8 * t + i) * .03);
    }
    if (reduced) return;
    for (let i = 1; i <= 56; i++) {
      const x = ((i * .618 + t * .009) % 1) * width;
      const y = (.19 + .67 * ((i * .337 + t * .014) % 1)) * height + 7 * Math.sin(i * 3 + t);
      c.fillStyle = 'rgba(255,244,171,' + (.27 + .22 * Math.sin(t * 2 + i)) + ')';
      c.beginPath();
      c.arc(x, y, Math.max(.7, size * (.007 + i % 4 * .003)), 0, TAU);
      c.fill();
    }
  }
  function gaze(p, view, frozen) {
    if (!['watch', 'turn'].includes(view.mode)) return;
    const hint = view.mode === 'turn';
    const { x, y } = screen(p);
    const first = view.angle - GAZE.halfAngle;
    const last = view.angle + GAZE.halfAngle;
    c.save();
    c.beginPath();
    c.rect(0, top - size * .1, width, sy * HEIGHT + size * .22);
    c.clip();
    c.translate(x, y);
    c.scale(p.side, 1);
    const rx = sx * GAZE.radius;
    const ry = sy * GAZE.radius;
    c.beginPath();
    c.moveTo(0, 0);
    c.ellipse(0, 0, rx, ry, 0, first, last);
    c.closePath();
    if (hint) {
      c.setLineDash([6, 6]);
      c.globalAlpha = .4 + .6 * view.progress;
    } else {
      const ray = c.createLinearGradient(0, 0, rx * Math.cos(view.angle), ry * Math.sin(view.angle));
      ray.addColorStop(0, '#fff79ab8');
      ray.addColorStop(.42, frozen ? '#ff9c09a3' : '#ffd12c82');
      ray.addColorStop(1, frozen ? '#ff7a005d' : '#ffb70a30');
      c.fillStyle = ray;
      c.fill();
    }
    c.lineWidth = clamp(size * .038, 3, 6);
    c.strokeStyle = '#b960096b';
    c.stroke();
    c.lineWidth = clamp(size * .015, 1.25, 2.8);
    c.strokeStyle = frozen ? '#fff6b2' : '#ffdb63';
    c.stroke();
    if (!hint) {
      c.lineWidth *= 1.7;
      const angle = view.sign > 0 ? last : first;
      c.strokeStyle = '#fff6b7';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(angle) * rx, Math.sin(angle) * ry);
      c.stroke();
    }
    c.restore();
  }
  function crow(p, i, s, t) {
    const { x, y } = screen(p);
    const v = s.views[i];
    const w = size * .815;
    const footX = x - p.side * w * .176;
    const footY = y + w * .68;
    shadow(footX, footY + w * 1.09, w * .78);
    sprite('post', footX, footY, w * .63, .485, .049, p.side);
    if (v.mode === 'peck' || v.mode === 'flee') return;
    const turn = v.mode === 'turn' || (v.mode === 'away' && v.progress < .56);
    const side = v.mode === 'away' ? -p.side : p.side;
    const lured = v.mode === 'lured';
    let angle = 0;
    if (lured) {
      const target = screen(s.hat.to);
      angle = Math.atan2(target.y - y, Math.abs(target.x - x));
      c.save();
      c.setLineDash([3, 7]);
      c.lineWidth = 2;
      c.strokeStyle = '#fff8d7a9';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(target.x, target.y);
      c.stroke();
      c.restore();
    } else if (v.mode === 'watch') angle = v.angle;
    const sway = Math.sin(t * 3 + i) * .022;
    if (turn) sprite('turn', footX, footY, w * .8, .704, .898, p.side, sway);
    else sprite('crow', footX, footY, w, .563, .897, side, angle * .15 + sway);
    if (v.mode === 'watch') {
      spot(x + p.side * w * .1 * angle, y, w * .1, w * .1, '#ffb800cf');
    } else if (lured || v.mode === 'turn') {
      label(footX, y - size * .2, lured ? '?' : '!', lured ? '#132739' : '#fcba26', lured ? '#ffdf6d' : '#24201a');
    }
  }
  function plant(p, t, i, ripe) {
    const { x, y } = screen(p);
    const h = scaleAt(p);
    const side = i % 2 ? -1 : 1;
    const tilt = Math.sin(t * 2.15 + i * 2) * .04 + Math.cos(1.7 * i) * .065;
    if (!ripe) {
      c.globalAlpha = .62;
      sprite('stalk', x, y, h * .29, .46, 1, side, tilt);
      c.globalAlpha = 1;
      return;
    }
    shadow(x, y, h);
    spot(x, y - h * .49, h * .64, h * .77, '#ffec7fc9');
    sprite('stalk', x, y, h * .9225, .46, 1, side, tilt);
    sprite('ear', x + h * .58 * tilt * side, y - h * .58, h * .44, .5, .5, side, tilt);
    const shine = Math.max(0, Math.sin(2.35 * t + 2 * i));
    if (shine > .75 && !reduced) {
      const r = h * .38 * (shine - .75);
      c.save();
      c.translate(x + side * h * .15, y - h * .83);
      c.rotate(.15);
      c.fillStyle = '#fffbd4';
      c.beginPath();
      for (let j = 0; j < 4; j++) {
        c.lineTo(0, -r);
        c.lineTo(r * .2, -r * .2);
        c.rotate(Math.PI / 2);
      }
      c.fill();
      c.restore();
    }
  }
  function basket(s) {
    const { x, y } = screen(BARN);
    const w = size * .52;
    shadow(x, y, w);
    for (let i = 0; i < s.stored; i++) {
      const f = (i % 3 - 1) * .21;
      sprite('ear', x + w * f, y - w * (.21 + .14 * Math.floor(i / 3)), w * .32, .5, 1, 1, f * 2 - .18);
    }
    sprite('basket', x, y + 1, w);
    if (s.carried) {
      ring(x, y, w * .98, '#44290085', 5, .34);
      ring(x, y, w * .98, '#ffeb82', 2.5, .34);
    }
  }
  function hero(s, t) {
    const { x, y } = screen(s.player);
    const h = scaleAt(s.player) * 1.19;
    const frozen = s.watchers.length > 0;
    const step = s.steps / 3;
    const stride = s.walking && Math.floor(step) % 2;
    const bob = reduced ? 0 : s.walking ? Math.abs(Math.sin(Math.PI * step)) * .058 : Math.sin(t * 3.3) * .008;
    const feet = y - h * (frozen ? .075 : bob);
    const key = frozen ? 'still' : stride ? 'stride' : 'walk';
    const u = h / 522;
    shadow(x, y, h);
    if (frozen) {
      sprite('post', x, y, h * .27);
      spot(x, y - h * .34, h * .52, h * .61, '#ffdc5780');
    }
    ring(x, y, h * .285, '#32160498', 4.5, .34);
    ring(x, y, h * .285, frozen ? '#ffbc17' : '#fff2c8', 2.2, .34);
    sprite(key, x, feet, art[key].width * u, .5, 1, s.facing);
    if (!s.hat) sprite('hat', x + s.facing * 10 * u, feet - 388 * u, 320 * u, .5, 1, s.facing);
    for (let i = 0; i < s.carried; i++) {
      sprite('ear', x + (i - 1) * h * .092, feet - h * .31, h * .136, .5, 1, 1, (i - 1) * .45 - .19);
    }
    if (frozen) label(x, feet - h * 1.095, s.watchers.length > 1 ? 'SEEN ×2' : 'SEEN!', '#8c330b');
  }
  function path(s) {
    if (!s.target) return;
    const dest = screen(s.target);
    const start = screen(s.player);
    c.save();
    c.setLineDash([1, clamp(size * .11, 6, 15)]);
    c.strokeStyle = '#fff8daed';
    c.lineWidth = clamp(size * .033, 2, 5);
    c.beginPath();
    c.moveTo(start.x, start.y);
    c.lineTo(dest.x, dest.y);
    c.stroke();
    c.restore();
    ring(dest.x, dest.y, size * .23, '#fff7c6', 2.5, .55);
  }
  function hat(s, aim) {
    const h = s.hat;
    if (!aim && !h) return;
    const origin = h ? h.from : s.player;
    const from = screen(origin);
    from.y -= scaleAt(origin) * 1.03;
    const dest = screen(h ? h.to : aim);
    const peak = Math.min(size * 1.4, from.y * .38);
    const flight = t => ({
      x: lerp(from.x, dest.x, t), y: lerp(from.y, dest.y, t) - peak * 4 * t * (1 - t),
    });
    if (!h) {
      c.save();
      c.setLineDash([3, 7]);
      c.lineWidth = 3;
      c.strokeStyle = '#fff7d5';
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.quadraticCurveTo((from.x + dest.x) * .5, (from.y + dest.y) * .5 - 2 * peak, dest.x, dest.y);
      c.stroke();
      c.restore();
      for (const bird of distracted(aim)) {
        const p = PERCHES[bird];
        const pos = screen(p);
        ring(pos.x - p.side * size * .14, pos.y + size * .22, size * .39, '#fff7d5', 2);
      }
      ring(dest.x, dest.y, size * .32, '#fffad5', 3, .5);
      c.globalAlpha = .74;
      sprite('hat', dest.x, dest.y, size * .66);
      c.globalAlpha = 1;
      return;
    }
    let f = Math.min(1, (h.returning ? h.calledAt : h.age) / FLIGHT);
    const pos = flight(f);
    if (h.returning) {
      const back = screen(s.player);
      f = Math.min(1, (h.age - h.calledAt) / RETURN);
      pos.x = lerp(pos.x, back.x, f);
      pos.y = lerp(pos.y, back.y - scaleAt(s.player) * .9, f) - size * 3 * f * (1 - f);
    } else if (f === 1) {
      shadow(pos.x, pos.y, size * .65);
      ring(pos.x, pos.y, size * .4, '#fff1ac', 2, .38);
    }
    sprite('hat', pos.x, pos.y, size * .75, .5, 1, s.facing, reduced ? 0 : f * TAU);
  }
  function raid(s, t) {
    const { ear, at, bird } = s.attack ?? s.fleeing;
    const p = PERCHES[bird];
    const start = screen(p);
    const { x, y } = screen(ear);
    const h = scaleAt(ear);
    const age = (s.fleeing?.start ?? s.time) - at;
    const retreat = s.fleeing ? (s.time - s.fleeing.start) / RETURN : 0;
    const f = reduced ? Number(!s.fleeing) : Math.min(age / .72, 1) * (1 - retreat);
    const cx = lerp(start.x, x - p.side * .49 * h, f);
    const cy = lerp(start.y, y - h * .63, f) - h * 1.6 * f * (1 - f);
    const down = Math.sin(t * 24) > 0;
    sprite(down ? 'swoop' : 'wing', cx, cy, size * .92, .5, down ? .275 : .69, s.fleeing ? -p.side : p.side,
      f === 1 ? .52 + Math.sin(t * 13) * .28 : .1);
    if (s.fleeing) return;
    if (s.phase === 'stolen') {
      sprite('ear', cx + p.side * size * .37, cy + h * .5, size * .28);
      label(x, y - h * 1.21, 'LOST!', '#b3270e');
      return;
    }
    ring(x, y - h * .5, h * .54, '#421706dd', 6);
    ring(x, y - h * .5, h * .54, '#ff4420', 4, 1, 1 - age / PECK);
    label(x, y - h * 1.21, 'PECK! ' + Math.ceil(PECK - age), '#b3270e');
  }
  function particles(s, events) {
    if (reduced) return;
    if (s.walking && s.steps - lastStep > 2.4) {
      lastStep = s.steps;
      effects.push({ type: 'dust', at: s.time, pos: s.player });
    }
    for (const e of events) {
      if (['harvest', 'deposit', 'shoo'].includes(e.type)) {
        effects.push({ type: e.type, at: s.time, pos: e.ear ?? BARN, amount: e.amount });
      }
    }
    effects = effects.filter(e => s.time - e.at < .75);
    for (const e of effects) {
      const age = (s.time - e.at) / .75;
      const { x, y } = screen(e.pos);
      c.globalAlpha = 1 - age;
      if (e.type === 'dust') {
        const r = size * (.1 + age * .14);
        spot(x, y - r * age, r, r, '#f1c18ade');
      } else {
        for (let i = 0; i < 10; i++) {
          const dx = Math.sin(i * 3.8) * size * .65 * age;
          const dy = (age * age - age * (1.5 + .5 * Math.cos(i * 8))) * size;
          c.fillStyle = e.type === 'shoo' ? '#162536' : i % 2 ? '#fff7b2' : '#ffb100';
          c.fillRect(x + dx, y + dy - size * .38, size * .038, size * .054);
        }
        if (e.type !== 'shoo') label(x, y - size * (1 + age * .65), '+' + (e.amount ?? 1), '#23342b');
      }
      c.globalAlpha = 1;
    }
  }
  function draw(state, dt, aim, reduce, events) {
    reduced = reduce;
    if (!reduced) time += dt;
    const t = reduced ? 0 : time;
    if (state.phase === 'ready') {
      lastStep = 0;
      effects = [];
    }
    c.clearRect(0, 0, width, height);
    landscape(t);
    PERCHES.forEach((p, i) => gaze(p, state.views[i], state.watchers.includes(i)));
    path(state);
    basket(state);
    CORN.forEach((p, i) => plant(p, t, i, state.ears.includes(p)));
    PERCHES.forEach((p, i) => crow(p, i, state, t));
    hero(state, t);
    hat(state, aim);
    if (state.attack || state.fleeing) raid(state, t);
    particles(state, events);
  }
  return { draw, resize, point };
}
