import { belt, gap, height, hz, radius, rotation, sectors, width } from './flight.js';

const ice = '#6aeaff';
const flame = '#ff844a';
const mint = '#7effb1';
const gold = '#ffcd3c';
const ink = '#030812';
const turn = 2 * Math.PI;
const art = name => new URL('./art/' + name + '.webp', import.meta.url).href;

export async function loadArt() {
  const images = {};
  const names = ['walker', 'module', 'dock', 'array', 'relay', 'truss', 'foil', ...belt.map(t => t.image)];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = art(name);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

export function cockpit(canvas, images) {
  const ctx = canvas.getContext('2d');
  let w, h, scale, unit, tilt, upright, ratio, halfW, halfH;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(1800000 / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    upright = h > w;
    tilt = upright ? -Math.PI / 2 : 0;
    scale = Math.min(Math.max(w, h) / width, Math.min(w, h) / height) || 1;
    unit = 1 / scale;
    halfW = Math.max(w, h) / 2 * unit;
    halfH = Math.min(w, h) / 2 * unit;
  }
  resize();

  function pointer(event, state) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left - w / 2) * unit;
    const y = (event.clientY - rect.top - h / 2) * unit;
    const dx = width / 2 + (upright ? -y : x) - state.x;
    const dy = height / 2 + (upright ? x : y) - state.y;
    return Math.hypot(dx, dy) < 14 * unit ? null : Math.atan2(dy, dx);
  }

  function sprite(image, x, y, size, tall, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(images[image], -size / 2, -tall / 2, size, tall);
    ctx.restore();
  }

  function circle(x, y, r, color, line = 0, start = 0, end = turn) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    if (line) {
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function glow(x, y, r, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    circle(x, y, r, light);
  }

  function line(x, y, x2, y2, color, thickness) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = thickness;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function tag(x, y, text, color) {
    const font = Math.max(11, 10 * unit);
    ctx.save();
    ctx.font = '700 ' + font + 'px "Red Hat Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pad = ctx.measureText(text).width / 2 + font * .52;
    const dx = halfW - (upright ? font : pad) - 3 * unit;
    const dy = halfH - (upright ? pad : font) - 3 * unit;
    ctx.translate(Math.max(width / 2 - dx, Math.min(width / 2 + dx, x)),
      Math.max(height / 2 - dy, Math.min(height / 2 + dy, y)));
    ctx.rotate(-tilt);
    ctx.fillStyle = '#030812e0';
    ctx.fillRect(-pad, -font * .84, pad * 2, font * 1.68);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function field(time) {
    ctx.fillStyle = '#deefff';
    for (let i = 1; i < 245; i++) {
      const x = (i * 71.7129 % 1) * w;
      const y = ((i * i * .06285) % 1) * h;
      ctx.globalAlpha = (i % 6 + 1) * .098;
      ctx.fillRect(x, y, i % 9 ? 1 : 1.7, i % 9 ? 1 : 1.7);
    }
    ctx.globalAlpha = 1;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
    ctx.strokeStyle = '#b6d7ed47';
    ctx.lineWidth = unit;
    ctx.setLineDash([1.5 * unit, 8 * unit]);
    ctx.strokeRect(2, 2, width - 4, height - 4);
    ctx.setLineDash([]);
    for (const x of [3, width - 3]) {
      for (const y of [3, height - 3]) {
        line(x, y, x + (x > 5 ? -18 : 18), y, '#c4d8ea91', 1.5 * unit);
        line(x, y, x, y + (y > 5 ? -18 : 18), '#c4d8ea91', 1.5 * unit);
      }
    }
    ctx.globalAlpha = .8;
    for (const [x, y, size, spin] of [[78, 77, 31, .5], [185, 406, 14, -1], [734, 293, 21, .7], [933, 416, 32, -.3]]) {
      sprite('foil', x, y + 6 * Math.sin(time + x), size, size * .58, time * spin + x);
    }
    ctx.globalAlpha = 1;
  }

  function station(sector, caught, time) {
    const [x, y] = sector.grip;
    const lamp = caught ? mint : gold;
    const pulse = caught ? 1 : .5 + .5 * Math.cos(time * 5);
    sprite('module', x + 231, y, 370, 177);
    sprite('dock', x + 97, y, 176, 176);
    for (const offset of [-18, 18]) {
      glow(x + 97 + offset, y - 71, 15 + pulse * 22, lamp + 'b0');
      circle(x + 97 + offset, y - 71, 3 + 2 * pulse, '#fffaed');
    }
    circle(x, y, sector.reach, lamp + '25');
    circle(x, y, sector.reach, lamp, Math.max(2, 1.6 * unit));
    glow(x, y, 38 + 8 * pulse, lamp + '6d');
    for (const dy of [-22, 22]) {
      line(x, y + dy, x + 26, y + dy, ink, 11);
      line(x, y + dy, x + 26, y + dy, '#e6ebee', 6);
    }
    ctx.fillStyle = ink;
    ctx.fillRect(x - 9, y - 28, 18, 56);
    ctx.fillStyle = lamp;
    ctx.fillRect(x - 6, y - 26, 12, 52);
    for (let i = -16; i < 24; i += 12) line(x - 6, y + i, x + 6, y + i - 6, ink, 5);
    ctx.fillStyle = '#fff5d1b0';
    ctx.fillRect(x - 5, y - 26, 2, 52);
    tag(x, y - sector.reach - Math.max(21, 13 * unit), caught ? 'LATCHED' : 'GRAB', lamp);
  }

  function hazard(blade, state) {
    const { x, y, length, thickness, spin } = blade;
    const a = rotation(blade, state.tick);
    const r = Math.hypot(length, thickness) / 2;
    const near = gap(state.x, state.y, blade, state.tick) < 42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.setLineDash([3 * unit, 4 * unit]);
    circle(0, 0, r, near ? flame : '#ffc3a079', unit);
    ctx.setLineDash([]);
    ctx.scale(1, Math.sign(spin));
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI);
      circle(0, 0, r, near ? flame : '#ffae74ba', 1.8 * unit, .15, .93);
      ctx.save();
      ctx.rotate(.93);
      const head = Math.max(5, unit * 3);
      line(r - head, -1.3 * head, r, 0, flame, 1.5 * unit);
      line(r + head, -1.3 * head, r, 0, flame, 1.5 * unit);
      ctx.restore();
    }
    ctx.scale(1, Math.sign(spin));
    ctx.fillStyle = '#01081686';
    ctx.fillRect(-length / 2 - 2, -thickness / 2 - 2, length + 4, thickness + 4);
    sprite(blade.image, 0, 0, length, thickness);
    ctx.strokeStyle = near ? '#ff7036' : '#ffd7b07a';
    ctx.lineWidth = near ? unit * 2 : unit;
    ctx.strokeRect(-length / 2, -thickness / 2, length, thickness);
    ctx.restore();
  }

  function room(x, y, dx, dy) {
    const across = halfW - Math.sign(dx) * (x - width / 2);
    const along = halfH - Math.sign(dy) * (y - height / 2);
    return Math.min(across / Math.abs(dx), along / Math.abs(dy)) - 5 * unit;
  }

  function vector(x, y, angle, from, to, color) {
    const head = Math.min(Math.max(9, 6 * unit), to * .35);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (const [shade, thickness] of [[ink, 6], [color, 3]]) {
      line(Math.min(from, to - head * 1.6), 0, to, 0, shade, thickness * unit);
      ctx.beginPath();
      ctx.moveTo(to - head, -head * .64);
      ctx.lineTo(to, 0);
      ctx.lineTo(to - head, head * .64);
      ctx.strokeStyle = shade;
      ctx.stroke();
    }
    ctx.restore();
  }

  function prediction(state, end, slot, angle, aiming) {
    const { x, y } = state;
    const safe = end.outcome === 'caught';
    const tint = safe ? mint : ice;
    const length = Math.hypot(end.x - x, end.y - y);
    if (length > .1) {
      ctx.setLineDash([4 * unit, 7 * unit]);
      line(x, y, end.x, end.y, '#050a12bf', 4.4 * unit);
      line(x, y, end.x, end.y, tint, 2 * unit);
      ctx.setLineDash([]);
      if (end.outcome && !safe) {
        const r = Math.max(6, 5 * unit);
        circle(end.x, end.y, r * 1.8, ink);
        line(end.x - r, end.y - r, end.x + r, end.y + r, flame, 2 * unit);
        line(end.x + r, end.y - r, end.x - r, end.y + r, flame, 2 * unit);
      }
    }
    if (!aiming) return;
    const tool = belt[slot];
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const from = Math.max(39, unit * 17);
    const space = room(x, y, dx, dy);
    const cast = Math.min(from + Math.max(36, 20 * unit), space);
    const size = Math.max(29, 18 * unit);
    const tx = x + (cast + size * .8) * dx, ty = y + (cast + size * .8) * dy;
    if (space > cast + size * 1.35) {
      circle(tx, ty, size * .65, '#281813de');
      circle(tx, ty, size * .65, flame, 1.5 * unit);
      sprite(tool.image, tx, ty, size, size, -tilt);
    }
    vector(x, y, angle, from, cast, flame);
    const kick = Math.min(room(x, y, -dx, -dy), from + (8 + tool.kick * 43) * Math.max(1, unit * .68));
    vector(x, y, angle + Math.PI, from, kick, ice);
    if (state.spent.length === 0) {
      if (!upright) tag(tx + 10, ty + size + 8, 'THROW', flame);
      else tag(tx, ty + size * 2.1, 'THROW', flame);
    }
    const dist = (kick + from) / 2;
    const label = 'KICK ' + tool.kick.toFixed(1) + (scale < .64 ? '' : ' M/S');
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const wide = upright === horizontal;
    const offset = wide ? Math.max(63, unit * (scale < .64 ? 39 : 54)) : Math.max(37, unit * 22);
    let lx = x - dx * dist, ly = y - dy * dist;
    if (horizontal) ly += ly < offset * 1.5 ? offset : -offset;
    else lx += lx < offset * 1.5 ? offset : -offset;
    tag(lx, ly, label, ice);
  }

  function suit(state, time, reduced) {
    const { x, y, tick, spent, outcome } = state;
    const caught = outcome === 'caught';
    const age = spent.length ? (tick - spent.at(-1).tick) / hz : Infinity;
    for (const item of spent) {
      const dt = (tick - item.tick) / hz;
      if (dt > 1.8) continue;
      const size = Math.max(18 * unit, 36 - item.slot * 2.2);
      const tx = item.x + item.vx * dt, ty = item.y + item.vy * dt;
      if (!reduced) line(tx, ty, tx - item.vx * .043, ty - item.vy * .043, '#ff925bac', 2 * unit);
      sprite(belt[item.slot].image, tx, ty, size, size, reduced ? 0 : item.angle + dt * (10 + item.slot));
    }
    if (age < .4 && !reduced) {
      const item = spent.at(-1);
      circle(item.x, item.y, 25 + age * 129, 'rgba(147,238,255,' + (.85 - age * 2.1) + ')', 2 * unit);
    }
    const size = Math.max(75, 33 * unit);
    const roll = reduced ? 0 : Math.sin(time * .83) * .095 + Math.max(0, .45 - age) * .6;
    const angle = caught ? Math.atan2(sectors[state.level].grip[1] - y, sectors[state.level].grip[0] - x) + .25 : roll;
    glow(x, y, size * .87, caught ? '#a1ffdb7a' : '#010615ed');
    sprite('walker', x - 3, y + 4, size, size, angle);
    if (!caught) {
      circle(x, y, radius, '#e2faff85', Math.max(.9, unit));
      if (outcome) circle(x, y, radius + 8, flame, 2.5 * unit);
    }
  }

  function draw({ state, slot, angle, aiming, end, time, reduced }) {
    if (!w || !h) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    field(reduced ? 0 : time);
    const sector = sectors[state.level];
    station(sector, state.outcome === 'caught', reduced ? 0 : time);
    sector.debris.forEach(blade => hazard(blade, state));
    if (!state.outcome && end) prediction(state, end, slot, angle, aiming);
    suit(state, time, reduced);
  }
  return { resize, draw, pointer };
}
