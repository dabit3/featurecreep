import {
  atRisk, canScare, centre, clamp, distance, height, position, roomOf, rooms,
  scareRange, tag, width,
} from './estate.js';

const mint = '#98ffdf';
const gold = '#ffdc91';
const coral = '#ff8065';
const ink = '#160f1c';
const tau = Math.PI * 2;
const display = 'Eczar, Georgia, serif';
const sans = '"Ysabeau Office", sans-serif';

async function artwork() {
  const names = ['house', 'wisp', 'boo', 'buyer1', 'buyer2', 'buyer3', 'agent',
    'mover', 'photographer', 'chair', 'clock', 'mirror', 'sideboard', 'armoire'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    return [name, img];
  })));
}

function halo(c, x, y, w, h, color) {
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

function line(c, color, weight, ...points) {
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function text(c, label, x, y, size, color, font = sans) {
  c.font = '800 ' + size + 'px ' + font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(label, x, y + (font === display ? size * .11 : -size * .03));
}

function banner(c, x, y, w, color, label, size = 26) {
  c.beginPath();
  c.roundRect(x - w / 2, y - 21, w, 42, 7);
  c.lineWidth = 2;
  c.fillStyle = '#160e19ef';
  c.strokeStyle = color;
  c.fill();
  c.stroke();
  text(c, label, x, y, size, color);
}

function ticket(c, item, t, small) {
  if (item.state === 'sold' || item.state === 'moving') return;
  const { x, y } = tag(item);
  const flip = x < item.x ? -1 : 1;
  const size = small ? 1.29 : 1;
  c.save();
  c.translate(x, y);
  line(c, '#361c0e', 5, -flip * 30, -24, 0, 0);
  line(c, '#ffdf90', 2, -flip * 30, -24, 0, 0);
  c.rotate(flip * (.135 + .09 * Math.sin(3 * t + item.price)));
  c.scale(flip * size, size);
  const brass = c.createLinearGradient(0, -20, 0, 20);
  brass.addColorStop(0, '#ffedb6');
  brass.addColorStop(.4, '#f6cf70');
  brass.addColorStop(1, '#b47329');
  c.beginPath();
  c.moveTo(-48, -5);
  c.lineTo(-32, -21);
  c.lineTo(48, -21);
  c.lineTo(48, 21);
  c.lineTo(-32, 21);
  c.lineTo(-48, 5);
  c.closePath();
  c.lineWidth = 5;
  c.strokeStyle = '#34160c';
  c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = '#ffe4a5';
  c.fillStyle = brass;
  c.fill();
  c.stroke();
  c.fillStyle = '#412413';
  c.beginPath();
  c.arc(-32, 0, 4, 0, tau);
  c.fill();
  c.scale(flip, 1);
  text(c, '$' + item.price, flip * 9, 0, 28, '#28110b');
  c.restore();
}

function buyerLabel(c, s, b, small) {
  const left = Math.ceil(b.offer - s.time);
  const near = distance(centre(b), s.ghost) <= scareRange && canScare(s);
  const color = left <= 3 ? coral : near ? mint : gold;
  const x = Math.max(80, b.x);
  const y = b.y - b.h - 38;
  const title = s.phase === 'ready' ? 'BUYER' : 'Buyer ' + left + 's';
  const w = small ? 148 : 125;
  banner(c, x, y, w, color, title, small ? 30 : 25);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 10, y + 21);
  c.lineTo(x + 10, y + 21);
  c.lineTo(x, y + 31);
  c.fill();
}

function viewfinder(c, s, reduced, small) {
  const { room, shutter, delay } = s.camera;
  const left = shutter - s.time;
  const box = rooms[room];
  const color = atRisk(s) ? coral : mint;
  const x = box.x + 14;
  const y = box.y + 14;
  const w = box.w - 28;
  const h = box.h - 28;
  const sweep = reduced ? 1 : Math.min(1, (delay - left) * 2.25);
  c.save();
  c.fillStyle = atRisk(s) ? '#ed462012' : '#a0ffe00b';
  c.fillRect(x, y, w, h);
  c.strokeStyle = '#fffdeb96';
  c.lineWidth = 1.5;
  c.strokeRect(x, y, w, h);
  for (const x1 of [x, x + w]) {
    for (const y1 of [y, y + h]) {
      line(c, '#fffbee', 6, x1, y1 + (y1 === y ? 51 : -51), x1, y1,
        x1 + (x1 === x ? 51 : -51), y1);
    }
  }
  if (sweep < 1) {
    const scan = x + sweep * w;
    const trail = c.createLinearGradient(x, 0, scan, 0);
    trail.addColorStop(0, 'transparent');
    trail.addColorStop(1, '#fff7cb42');
    c.fillStyle = trail;
    c.fillRect(x, y, scan - x, h);
    line(c, '#fff9dc', 3, scan, y, scan, y + h);
  }
  const cx = x + w / 2, cy = y + h / 2;
  line(c, '#fffce6d9', 2, cx - 20, cy, cx + 20, cy);
  line(c, '#fffce6d9', 2, cx, cy - 20, cx, cy + 20);
  const label = box.name + '  ·  ' + (Math.ceil(left * 10) / 10).toFixed(1) + 's';
  banner(c, cx, y + 28, small ? 290 : 240, color, label, small ? 32 : 27);
  line(c, color, 5, x + 5, y + h, x + (w - 10) * left / delay + 5, y + h);
  c.restore();
}

export async function painter(canvas, proof) {
  const art = await artwork();
  const c = canvas.getContext('2d', { alpha: false });
  const photo = proof.getContext('2d', { alpha: false });
  const backdrop = document.createElement('canvas');
  const trail = [];
  let small = false;

  function resize() {
    const css = canvas.getBoundingClientRect().width;
    small = css < 560;
    const scale = clamp(css * devicePixelRatio / width, .85, 2);
    canvas.width = backdrop.width = Math.round(width * scale);
    canvas.height = backdrop.height = Math.round(height * scale);
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const bg = backdrop.getContext('2d', { alpha: false });
    bg.imageSmoothingQuality = 'high';
    bg.drawImage(art.house, 0, 0, canvas.width, canvas.height);
  }

  function actor(ctx, key, p, h, facing, time, walking = false, tilt = 0) {
    const frame = art[key];
    const w = frame.width / frame.height * h;
    const stride = walking ? Math.sin(time * 11 + h) : 0;
    halo(ctx, p.x, p.y, w * .91, 14, '#050107f0');
    ctx.save();
    ctx.translate(p.x, p.y - Math.abs(stride) * 4);
    ctx.scale(facing, 1);
    ctx.rotate(tilt + .035 * stride);
    if (p.x > 403 || p.y >= 664) {
      ctx.save();
      ctx.globalAlpha = .14;
      ctx.scale(1, -.26);
      ctx.drawImage(frame, -w / 2, -h, w, h);
      ctx.restore();
    }
    ctx.drawImage(frame, -w / 2, -h, w, h);
    ctx.restore();
  }

  function antique(ctx, item, s, t, printing) {
    const { x, y, h, state, up, id, d } = item;
    const moving = state === 'moving';
    if (state === 'inspecting') {
      const progress = clamp((s.time - item.sale + 2.5) * 1.6, 0, 1);
      const side = x > 850 ? -1 : 1;
      actor(ctx, 'buyer3', { x: x + side * (136 - progress * 54), y: y - 14 },
        148, -side, t, progress < 1, progress * .13);
    }
    if (state === 'sold' || moving) {
      const fraction = clamp((s.time - item.sale) / (item.lift - item.sale - .22), 0, 1);
      const m = position(fraction * d, up);
      const gap = Math.min(id === 'sideboard' ? 119 : 77, width - 44 - x);
      actor(ctx, 'mover', { x: m.x + fraction * gap, y: m.y }, 174,
        fraction < 1 ? 1 : -1, t, moving || fraction < 1, .09);
    }
    if (s.ghost.inside === id && !printing) halo(ctx, x, y - h * .5, 120, 161, '#43ffd8a6');
    actor(ctx, id, item, h, 1, t, moving, moving ? -.05 : 0);
    if (id === 'mirror' && !s.ghost.inside && !printing) {
      const delta = distance(centre(item), s.ghost);
      if (delta < 310) {
        ctx.save();
        ctx.globalAlpha = (1 - delta / 310) * .7;
        ctx.drawImage(art.wisp, x - 32, y - 142, 66, 83);
        ctx.restore();
      }
    }
    if (state === 'sold' || moving) {
      ctx.save();
      ctx.translate(x, y - h * .51);
      ctx.rotate(-.22);
      ctx.fillStyle = '#aa1821';
      ctx.fillRect(-59, -21, 118, 42);
      ctx.strokeStyle = '#ffe4ac';
      ctx.lineWidth = 2;
      ctx.strokeRect(-55, -17, 110, 34);
      text(ctx, 'SOLD', 0, 0, 27, '#fff3d3', display);
      ctx.restore();
    }
  }

  function spirit(ctx, s, t, reduced, printing) {
    const g = s.ghost;
    const age = s.time - s.boo.at;
    if (g.inside && s.phase !== 'sold') {
      if (printing) return;
      const l = s.lots.find(l => l.id === g.inside);
      const y = l.y - 30;
      halo(ctx, g.x, y, 92, 53, '#4ef0c5cf');
      for (const dir of [-1, 1]) {
        ctx.fillStyle = '#cbfff2';
        ctx.beginPath();
        ctx.ellipse(g.x + dir * 10, y, 6, 10, 0, 0, tau);
        ctx.fill();
      }
      const warning = l.state === 'moving' || l.state === 'sold';
      banner(ctx, clamp(g.x, 78, width - 78), l.y + 20, 141,
        warning ? coral : mint, warning ? 'Exit!' : 'Hidden', small ? 31 : 25);
      return;
    }
    const amount = s.visibility / 100;
    const scaring = age < .68;
    const bob = reduced || printing ? 0 : 7 * Math.sin(2.9 * t);
    const w = (scaring ? 219 : 180) + amount * 18;
    const y = g.y + bob;
    const frame = scaring ? art.boo : art.wisp;
    if (!printing && !reduced) {
      for (const [i, p] of trail.entries()) {
        ctx.globalAlpha = .014 * (i + 1);
        ctx.drawImage(art.wisp, p.x - 65, p.y - 64, 130, 133);
      }
      ctx.globalAlpha = 1;
    }
    halo(ctx, g.x, y, w * .93, w * .9, 'rgba(54,252,214,' + (.23 + amount * .46) + ')');
    if (g.x > 395) halo(ctx, g.x, g.y > 372 ? 681 : 335, 150, 27, '#8effe535');
    ctx.save();
    ctx.translate(g.x, y);
    ctx.scale(g.face, 1);
    ctx.rotate(reduced ? 0 : .035 * Math.sin(t * 3.8));
    ctx.globalAlpha = scaring || printing ? 1 : .73 + amount * .27;
    ctx.drawImage(frame, -w / 2, -w * .52, w, w * 1.04);
    ctx.restore();
  }

  function scene(ctx, s, t, reduced, printing = false) {
    if (printing) ctx.drawImage(art.house, 0, 0, width, height);
    else ctx.drawImage(backdrop, 0, 0, width, height);
    ctx.fillStyle = 'rgba(9,10,40,' + (.14 * s.time / 60) + ')';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y] of [[76, 355], [324, 284], [451, 119], [912, 122], [750, 439], [330, 558]]) {
      const flame = .16 + .045 * Math.sin(t * 7 + x);
      halo(ctx, x, y, 88, 100, 'rgba(255,154,48,' + flame + ')');
    }
    if (!reduced) {
      for (let i = 0; i < 49; i++) {
        const x = 85 + (i * 347 % 954) + Math.sin(i + t) * 8;
        ctx.fillStyle = i % 3 ? '#ffdc9873' : '#adfff87e';
        ctx.fillRect(x, 30 + (i * 217 + 640 - t * 8 % 640) % 640, 1.8, 1.8);
      }
    }
    ctx.restore();
    for (const item of s.lots) {
      if (item.state !== 'gone') antique(ctx, item, s, t, printing);
    }
    const a = s.agent;
    if (a.d > 12) actor(ctx, 'agent', position(a.d, a.up), 165, a.face, t, a.face < 0);
    if (s.camera && !printing) {
      const { room, focus, delay, shutter } = s.camera;
      const box = rooms[room];
      const facing = focus < box.x + box.w / 2 ? -1 : 1;
      const progress = reduced ? 1 : Math.min(1, (s.time + delay - shutter) * 2);
      const x = box.x + (facing > 0 ? 0 : box.w) + facing * (64 * progress - 8);
      actor(ctx, 'photographer', { x, y: box.y + box.h - 27 }, 158, facing, t, progress < 1);
    }
    for (const b of s.buyers) {
      const jump = b.fledAt === null || reduced ? 0 : Math.max(0, 1 - (s.time - b.fledAt) * 3);
      actor(ctx, b.style, { x: b.x, y: b.y - 24 * jump }, b.h, b.face,
        t * (b.fledAt === null ? 1 : 1.9), s.phase === 'live', -.24 * jump);
    }
    if (!printing || s.phase === 'caught' || s.phase === 'sold') spirit(ctx, s, t, reduced, printing);
    if (printing) return;
    if (s.camera) viewfinder(ctx, s, reduced, small);
    for (const l of s.lots) if (l.state !== 'gone') ticket(ctx, l, t, small);
    for (const b of s.buyers) if (b.fledAt === null) buyerLabel(ctx, s, b, small);
  }

  function paint(s, t, reduced, afterShutter) {
    const g = s.ghost;
    const last = trail.at(-1);
    if (reduced || g.inside || (last && (distance(g, last) > 110 || s.time < last.time))) trail.length = 0;
    else {
      if (!last || distance(g, last) > 18) trail.push({ x: g.x, y: g.y, time: s.time });
      while (trail.length > 6 || trail[0]?.time < s.time - .22) trail.shift();
    }
    scene(c, s, reduced ? 0 : t, reduced);
    const age = s.time - s.boo.at;
    if (age < .94) {
      const x = s.boo.x;
      const y = s.boo.y;
      if (!reduced && age < .54) {
        c.lineWidth = 4;
        c.strokeStyle = 'rgba(151,255,225,' + (.8 - age * 1.45) + ')';
        c.beginPath();
        c.arc(x, y, 55 + age * 308, 0, tau);
        c.stroke();
      }
      c.save();
      c.translate(clamp(x, 117, width - 117), Math.max(70, y - 95 - (reduced ? 0 : age * 68)));
      c.rotate(-.09);
      banner(c, 0, 0, 210, mint, 'Boo!  +' + Math.round(s.boo.gain) + '%', 33);
      c.restore();
    }
    if (s.photo && s.time - s.photo.time < 1.5) {
      const elapsed = s.time - s.photo.time + afterShutter;
      if (elapsed < .22 && !reduced) {
        c.fillStyle = 'rgba(255,248,217,' + (.77 * (1 - elapsed / .22)) + ')';
        c.fillRect(0, 0, width, height);
      }
      if (!s.photo.caught) {
        c.save();
        c.translate(g.x > 400 ? 132 : 956, 114);
        c.rotate(-.08);
        c.fillStyle = '#f9eed8';
        c.fillRect(-109, -89, 218, 178);
        c.drawImage(proof, -100, -80, 200, 127);
        text(c, 'No trace', 0, 68, 27, '#1a5c51', display);
        c.restore();
      }
    }
  }

  // Repaint the exact shutter tick without targeting aids or ghost trails.
  function expose(s) {
    const subject = s.phase === 'offer' || s.phase === 'late'
      ? centre(s.buyers.find(b => b.fledAt === null)) : s.ghost;
    const box = rooms[s.phase === 'live' || s.phase === 'caught' ? s.photo.room : roomOf(subject)];
    const scale = Math.max(proof.width / box.w, proof.height / box.h);
    const x = clamp(subject.x - proof.width / scale / 2, box.x, box.x + box.w - proof.width / scale);
    const y = clamp(subject.y - proof.height / scale / 2, box.y, box.y + box.h - proof.height / scale);
    photo.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    scene(photo, s, s.time, true, true);
  }

  resize();
  return { paint, expose, resize };
}
