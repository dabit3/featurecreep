import { surface } from './rooms.js';

// Cycles renders: pixel pivot at floor level and pixels per metre.
const plates = {
  floor: [336, 199], bridge: [240, 197], 'bridge-x': [240, 197],
  wall: [210, 400], 'wall-x': [210, 400], rail: [240, 250], 'rail-x': [240, 250],
  gate: [237, 519], lock: [237, 519], tower: [280, 858, 100], seal: [111, 248, 148],
  cypress: [118, 518], olive: [206, 404], flowers: [138, 152],
  dial: [256, 256, 512], keeper: [80, 162, 90],
};
export async function loadArt() {
  const names = [...Object.keys(plates), 'wall-courses', 'bridge-courses'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    return [name, image];
  })));
}

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => x * x * (3 - 2 * x);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const project = (x, y) => ({ x: .81915 * x + .57358 * y, y: .52992 * (.57358 * x - .81915 * y) });
const position = node => project(node.x * 6.4, node.y * 6.4);
const shift = (p, dx, dy) => ({ x: p.x + project(dx, dy).x, y: p.y + project(dx, dy).y });

export function createScene(canvas, art, reduced) {
  const ctx = canvas.getContext('2d');
  let width, height, scale, originX, originY;
  let targets = [];
  let direction = 0;

  function size() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = 'high';
  }
  function fit(nodes, tower) {
    const positions = nodes.map(position);
    const left = Math.min(...positions.map(p => p.x)) - 2.92;
    const right = Math.max(...positions.map(p => p.x)) + 2.92;
    const top = Math.min(...positions.map(p => p.y - 3.6), position(nodes.find(n => n.id === 'E')).y - 4.25, tower.y - 5.4);
    const bottom = Math.max(...positions.map(p => p.y)) + 3.55;
    const compact = height <= 600 && width > height;
    const head = compact ? 65 : width <= 745 ? 173 : Math.min(170, 105 + width * .027);
    const foot = compact ? 65 : width <= 745 ? 142 : 126;
    scale = Math.min(width * .965 / (right - left), Math.max(98, height - head - foot) / (bottom - top));
    originX = (width - (right + left) * scale) / 2;
    originY = (height + head - foot - (top + bottom) * scale) / 2;
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);
  }
  function plate(name, p, factor = 1, opacity = 1) {
    const image = art[name];
    const [x, y, ppm = 120] = plates[name];
    const k = factor / ppm;
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.drawImage(image, p.x - x * k, p.y - y * k, image.width * k, image.height * k);
    ctx.restore();
  }
  function soft(p, w, h, color, offset = 0) {
    ctx.save();
    ctx.translate(p.x + offset, p.y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function ring(p, radius, stroke, weight = .04, tilt = .53) {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, radius, radius * tilt, 0, 0, TAU);
    ctx.lineWidth = weight;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function reflect(name, p, time, factor = 1) {
    const water = p.y + 2.17 * factor;
    soft({ x: p.x, y: water }, 4.8 * factor, 2.05 * factor, '#082f32e0', .47);
    ctx.save();
    ctx.globalAlpha *= .26;
    ctx.translate(p.x + .04 * Math.sin(time * 2 + p.x), water);
    ctx.scale(1, -.78);
    plate(name, { x: 0, y: -2.17 * factor }, factor);
    ctx.restore();
  }
  // Two orientations, eight construction stages: lift the cap, piers and
  // masonry courses independently; peel planks away from their beams.
  function dismantle(name, axis, p, amount) {
    if (amount <= 0) return plate(name + axis, p);
    if (amount >= 1) return;
    const [cx, cy] = plates[name];
    const im = art[name + '-courses'];
    const w = im.width / 2, h = im.height / 8;
    const dw = art[name].width / 120, dh = art[name].height / 120;
    for (let j = 7; j >= 0; j--) {
      const d = clamp(amount * 1.77 - j * .11);
      ctx.save();
      ctx.globalAlpha *= 1 - smooth(clamp((d - .25) / .75));
      ctx.translate(p.x + .78 * Math.sin(2.9 * j) * d, p.y - d * d * 5.3);
      ctx.rotate(.23 * d * (j % 2 ? 1 : -1));
      ctx.drawImage(im, axis ? w : 0, h * j, w, h, -cx / 120, -cy / 120, dw, dh);
      ctx.restore();
    }
  }
  function warning(p, axis) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, .53);
    ctx.rotate(axis ? .61 : -.96);
    plate('dial', { x: 0, y: 0 }, 1.63);
    ctx.restore();
  }
  function garden(room, node, p, layers) {
    const adjacent = node.links.map(id => room.nodes.get(id));
    const north = !adjacent.some(n => n.y > node.y);
    const west = !adjacent.some(n => n.x < node.x);
    const south = !adjacent.some(n => n.y < node.y);
    const east = !adjacent.some(n => n.x > node.x);
    if (node.id !== 'E') {
      if (north) plate('rail', shift(p, 0, 1.65));
      if (west) plate('rail-x', shift(p, -1.65, 0));
      if (west || north) {
        const root = shift(p, -1.32, 1.25);
        soft(root, 1.35, .43, '#191e14bc', .42);
        plate((node.x + node.y) % 2 ? 'olive' : 'cypress', root, .71);
      }
    }
    if (south || east) {
      const edge = shift(p, south ? -1.21 : 1.68, south ? -1.7 : 1.21);
      layers.push({ y: edge.y, paint: () => plate('flowers', edge, .67) });
    }
    if (south && east) {
      const edge = shift(p, 1.48, -1.56);
      layers.push({ y: edge.y, paint: () => plate('flowers', edge, .53) });
    }
  }
  function target(node, p, type) {
    const y = type === 'wall' || node.id === 'E' ? 1.25 : 0;
    targets.push({ node, x: p.x, y: p.y - y, rx: node.built ? 1.38 : 2.02, ry: y ? 1.88 : node.built ? .78 : 1.19 });
  }
  function hit(clientX, clientY) {
    const x = (clientX - originX) / scale;
    const y = (clientY - originY) / scale;
    let closest = null;
    let distance = 1;
    for (const t of targets) {
      const d = ((x - t.x) / Math.max(19 / scale, t.rx)) ** 2 + ((y - t.y) / Math.max(19 / scale, t.ry)) ** 2;
      if (d < distance) { closest = t.node; distance = d; }
    }
    return closest;
  }
  function keeper(p, progress, walking, time) {
    const k = Math.max(1.24, Math.min(1.7, 34 / scale)) / 90;
    const frame = walking && !reduced ? 1 + Math.floor(progress * 12) % 6 : 0;
    soft(p, .8, .32, '#201004c9', .1);
    soft(p, 1.43, .29, '#281c1059', .65);
    ctx.drawImage(art.keeper, frame * 160, direction * 192, 160, 192,
      p.x - 80 * k, p.y - 162 * k + .019 * Math.sin(3 * time), 160 * k, 192 * k);
  }
  function cast(p, dest, t) {
    if (t < .38) {
      const flight = t / .38;
      ctx.save();
      ctx.translate(lerp(p.x, dest.x, flight), lerp(p.y - 1.24, dest.y, flight) - 2.3 * Math.sin(flight * Math.PI));
      ctx.rotate(-TAU * flight);
      plate('dial', { x: 0, y: 0 }, 1.02);
      ctx.restore();
    } else {
      const pulse = (t - .38) / .62;
      ctx.save();
      ctx.globalAlpha = (1 - pulse) ** 1.5;
      soft(dest, 4, 2.8, '#fff4bfe6');
      for (const r of [1, 1.05, 1.35]) ring(dest, 13 * pulse * r, '#ffe5a6', .07);
      ctx.restore();
    }
  }
  function atmosphere(time, playing) {
    for (let i = 0; i < 48; i++) {
      const flow = time * (.009 + i % 7 * .002);
      const x = (.7491 * i + flow) % 1 * width;
      const y = ((i * .319 + flow * .54) % 1) * height;
      const alpha = .3 + Math.sin(i * 8 + time * 1.3) * .28;
      ctx.fillStyle = 'rgba(255,249,210,' + alpha + ')';
      ctx.beginPath();
      ctx.ellipse(x, y, playing ? 4 : 1.75, playing ? .85 : 1.75, 0, 0, TAU);
      ctx.fill();
    }
  }
  function draw(room, state, motion, hover, hint, now) {
    ctx.clearRect(0, 0, width, height);
    const time = reduced ? 0 : now / 1000;
    if (!state) return atmosphere(time, false);
    const t = reduced ? 1 : motion?.progress ?? 1;
    const before = motion?.from ?? state;
    const changing = before.rev !== state.rev;
    const reverse = before.rev < state.rev;
    const turn = reverse ? 1 - t : t;
    const present = Math.max(before.rev, state.rev);
    const past = Math.min(before.rev, state.rev);
    const keys = t < .85 ? before.keys : state.keys;
    const vanish = changing ? clamp((turn - .32) * 1.55) : 0;
    targets = [];
    if (!present) return;
    const nodes = [...room.nodes.values()].sort((a, b) => position(a).y - position(b).y);
    const tower = position({ x: room.tower[0], y: room.tower[1] });
    const layers = [];
    ctx.save();
    fit(nodes, tower);
    const emptying = !past ? vanish : 0;
    ctx.globalAlpha = 1 - emptying;
    reflect('tower', tower, time, .69);
    plate('tower', { x: tower.x, y: tower.y - 6 * emptying ** 2 }, .69);
    for (const node of nodes) {
      if (!node.built) reflect('floor', position(node), time);
    }
    let focus = null;
    for (const node of nodes) {
      const p = position(node);
      p.y -= emptying ** 2 * (3 + (node.x + node.y) % 3);
      const curr = surface(node, present);
      const old = surface(node, past);
      if (curr === 'water') continue;
      if (curr !== old && !focus) focus = p;
      target(node, p, curr);
      const axis = node.alongX ? '-x' : '';
      if (node.built) {
        dismantle('bridge', axis, p, old === 'water' ? vanish : 0);
        if (curr === 'bridge' && node.built === present && !vanish) warning(p, axis);
        if (curr === 'wall') {
          const fade = old === 'wall' ? 0 : vanish;
          layers.push({ y: p.y, paint() {
            ctx.save();
            ctx.globalAlpha *= 1 - fade;
            soft(p, 1.94, .65, '#271909a6', .4);
            ctx.restore();
            dismantle('wall', axis, p, fade);
          } });
        }
      } else {
        plate('floor', p);
        garden(room, node, p, layers);
        if (node.id === 'E') {
          const arch = shift(p, -.28, .76);
          const locked = room.keys.length !== keys.length;
          soft(arch, 2.39, .77, '#2c210eb0', .42);
          plate(locked ? 'lock' : 'gate', arch);
          if (!locked) soft({ x: arch.x, y: arch.y - 1.34 }, 2.42, 2.75, '#ffdd78ba');
        }
        if (room.keys.includes(node.id) && !keys.includes(node.id)) {
          soft(p, .85, .34, '#76351182');
          plate('seal', { x: p.x, y: p.y - .2 + .11 * Math.sin(time * 3 + node.x) }, 1.18);
        }
      }
      if (!motion && (hint === node.id || hover === node.id)) {
        ring(p, (node.built ? .92 : 1.14) + .06 * Math.sin(4 * time), '#8b430c', .145);
        ring(p, (node.built ? .92 : 1.14) + .06 * Math.sin(4 * time), '#fff5ad', .089);
      }
    }
    const from = room.nodes.get(before.at);
    const to = room.nodes.get(state.at);
    const walking = from !== to;
    const a = position(from), b = position(to);
    const player = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
    if (walking) direction = to.x > from.x ? 0 : to.y > from.y ? 1 : to.x < from.x ? 2 : 3;
    if (surface(to, present) !== 'water') {
      const slip = surface(to, past) === 'water' ? vanish : 0;
      layers.push({ y: player.y + .05, paint() {
        ctx.save();
        ctx.globalAlpha *= 1 - smooth(slip);
        keeper({ x: player.x, y: player.y + slip ** 2 * 3 }, t, walking, time);
        ctx.restore();
      } });
    }
    for (const layer of layers.sort((a, b) => a.y - b.y)) layer.paint();
    if (changing) cast(player, focus ?? player, turn);
    ctx.restore();
    atmosphere(time, true);
  }
  size();
  return { size, draw, hit };
}
