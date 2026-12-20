import { clamp, width, height } from './circuit.js';

const tau = Math.PI * 2;

export async function loadArt() {
  const names = ['earth', 'aqua', 'iris', 'honey', 'ember', 'pearl', 'moon', 'free', 'powered', 'socket'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

// Rotate the whole circuit on phones, not the controls, lighting or labels.
export function viewport(w, h) {
  const portrait = h > w;
  const scale = Math.min(w / (portrait ? height : width), h / (portrait ? width : height));
  const cx = w * .5, cy = h * .5;
  return {
    scale, portrait,
    toField({ x, y }) {
      return portrait ? { x: y - height / 2, y: width / 2 - x } : { x: x - width / 2, y: y - height / 2 };
    },
    toWorld(x, y) {
      return portrait ? { x: width / 2 - (y - cy) / scale, y: height / 2 + (x - cx) / scale } :
        { x: width / 2 + (x - cx) / scale, y: height / 2 + (y - cy) / scale };
    },
    direction(x, y) { return portrait ? { x: -y, y: x } : { x, y }; },
  };
}

function disk(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function stroke(ctx, path, color, size) {
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.stroke(path);
}

function ellipse(ctx, x, y, r, from, to, color, lineWidth, tilt = 1) {
  const p = new Path2D();
  p.ellipse(x, y, r, r * tilt, 0, from, to, to < from);
  stroke(ctx, p, color, lineWidth);
}

function rings(ctx, r, front) {
  ctx.save();
  ctx.rotate(-.29);
  const a = front ? 0 : Math.PI;
  for (const [size, thickness, color] of [
    [1.18, .13, '#98756894'], [1.27, .02, '#ffdabdcd'], [1.36, .17, '#dfa779cf'],
    [1.39, .08, '#ffe0ab91'], [1.52, .07, '#fbdfafd6'], [1.6, .04, '#fde5b96e'],
  ]) {
    ellipse(ctx, 0, 0, size * r, a, a + Math.PI, color, r * thickness, .27);
  }
  ctx.restore();
}

// A dark underside, broad orange diffuse reflection, narrow softbox highlight
// and a moving core of light share the exact path used for the cord shadow.
function cable(ctx, path, time, danger, reduced) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(3, 6);
  stroke(ctx, path, '#05051e70', 20);
  ctx.translate(-3, -6);
  stroke(ctx, path, danger ? '#ff302642' : '#ffb12324', 23);
  stroke(ctx, path, '#552016', 15);
  stroke(ctx, path, danger ? '#be2837' : '#bd5111', 13);
  ctx.translate(-.8, -1.4);
  stroke(ctx, path, danger ? '#fa403c' : '#ff9b1a', 10);
  ctx.translate(-1, -1.5);
  stroke(ctx, path, danger ? '#ff9d7b' : '#ffcf50', 5);
  stroke(ctx, path, danger ? '#ffd6c8' : '#ffe991', 1.5);
  if (!reduced) {
    ctx.translate(1.8, 2);
    ctx.setLineDash([10, 148]);
    ctx.lineDashOffset = -time * 187;
    stroke(ctx, path, '#fff48877', 12);
    stroke(ctx, path, '#fffbe7', 5);
  }
  ctx.restore();
}

function curve(points) {
  const path = new Path2D();
  path.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    path.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const end = points.at(-1);
  path.lineTo(end.x, end.y);
  return path;
}

function flare(ctx, x, y, life, size) {
  if (life < 0 || life > 1) return;
  const fade = (1 - life) ** 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= fade;
  glow(ctx, 0, 0, size * 2, '#ffd865');
  ellipse(ctx, 0, 0, Math.max(1, size * (.3 + life * 1.4)), 0, tau, '#fffcc8', 4);
  for (let i = 0; i < 19; ++i) {
    const d = (.5 + life * (1.1 + .65 * Math.sin(i * 5))) * size;
    ctx.rotate(2.4);
    ctx.fillStyle = i % 2 ? '#fff8cf' : '#ffb633';
    ctx.fillRect(d, 0, (1 - life) * size * .26, 2.6);
  }
  ctx.restore();
}

export class Sky {
  constructor(canvas, worlds, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.background = worlds.getContext('2d');
    this.art = art;
    this.stars = Array.from({ length: 100 }, (_, i) => ({
      x: Math.sin(i * 812.1) * .53, y: Math.cos(i * 93.18) * .55, size: .4 + (i % 8) * .23,
    }));
    this.power = new Map();
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2, 2200 / Math.max(w, h));
    this.view = viewport(w, h);
    const scale = ratio * this.view.scale;
    for (const ctx of [this.ctx, this.background]) {
      ctx.canvas.width = Math.round(w * ratio);
      ctx.canvas.height = Math.round(h * ratio);
      ctx.setTransform(scale, 0, 0, scale, ctx.canvas.width / 2, ctx.canvas.height / 2);
    }
    this.background.imageSmoothingQuality = 'high';
    this.lastAnchor = null;
    this.halfW = w / (this.view.scale * 2);
    this.halfH = h / (this.view.scale * 2);
  }

  // Orbits, planetary textures and lighting only change on a dock, undo or resize.
  paintWorlds(game, size) {
    const { background: ctx, art, view: { toField }, halfW, halfH } = this;
    this.lastAnchor = game.anchor;
    ctx.clearRect(-halfW - 1, -halfH - 1, halfW * 2 + 2, halfH * 2 + 2);
    ctx.save();
    for (const [i, star] of this.stars.entries()) {
      ctx.globalAlpha = .46 + .34 * Math.sin(i);
      const x = star.x * halfW * 2;
      const y = star.y * halfH * 2;
      disk(ctx, x, y, star.size, '#e7edff');
      if (i % 13 === 0) glow(ctx, x, y, 9, '#959effab');
    }
    ctx.restore();

    for (const m of game.moons) {
      const center = toField(m.parent);
      ctx.setLineDash([5, 6]);
      ellipse(ctx, center.x, center.y, m.orbit, 0, tau, '#ede9ff73', 1.5 * size);
      ctx.setLineDash([]);
    }

    for (const world of game.worlds) {
      const { x, y } = toField(world);
      const on = game.route.includes(world);
      const r = world.r;
      ctx.save();
      ctx.translate(x, y);
      glow(ctx, 0, 0, r * 1.72, on ? '#ffc537aa' : '#8096ff94');
      if (world.art === 'honey') rings(ctx, r, false);
      const radius = r / .9;
      ctx.drawImage(art[world.art], -radius, -radius, radius * 2, radius * 2);
      if (world.art === 'honey') rings(ctx, r, true);
      if (on) {
        const halo = ctx.createRadialGradient(0, 0, r * .38, 0, 0, r * 1.19);
        halo.addColorStop(0, '#ffaf3300');
        halo.addColorStop(.75, '#ffab2900');
        halo.addColorStop(.8, '#ffdc8269');
        halo.addColorStop(1, '#ffad3500');
        disk(ctx, 0, 0, r * 1.2, halo);
        ellipse(ctx, 0, 0, r, 0, tau, '#ffdf80cc', 2.1);
      }
      ctx.restore();
    }
  }

  draw(game, time, elapsed, reduced) {
    const { ctx, art, view, halfW, halfH } = this;
    const { toField, portrait } = view;
    const clock = reduced ? 0 : time;
    const dark = game.phase === 'dark';
    const off = dark ? (reduced ? 1 : clamp((elapsed - .12) * 2.2, 0, 1)) : 0;
    const earth = toField(game.home);
    const warning = !!game.strain;
    const pulled = game.pull.x || game.pull.y;
    const live = toField(game.source);
    live.x += Math.sin(clock * 30) * game.tension * 5;
    const size = clamp(1 / view.scale, 1, 1.32);
    if (dark && !reduced) {
      const end = pulled ? live : toField(game.route[1] || game.plug);
      const angle = Math.atan2(end.y - earth.y, end.x - earth.x);
      const snap = 135 * (1 - Math.exp(-elapsed * 7));
      live.x += Math.cos(angle) * snap;
      live.y += Math.sin(angle) * snap;
    }

    if (game.anchor !== this.lastAnchor) this.paintWorlds(game, size);
    ctx.clearRect(-halfW - 1, -halfH - 1, halfW * 2 + 2, halfH * 2 + 2);
    for (const m of game.moons) {
      const center = toField(m.parent);
      const angle = m.angle + game.time * m.speed - (portrait ? Math.PI / 2 : 0);
      const arc = Math.sign(m.speed) * .16;
      for (let i = 0; i < 5; ++i) {
        ellipse(ctx, center.x, center.y, m.orbit, angle - i * arc, angle - (i + 1) * arc,
          'rgba(223,218,255,' + (.62 - i * .12) + ')', 3);
      }
    }
    if (pulled || dark) {
      const r = 35 * size / .94;
      ctx.drawImage(art.socket, earth.x - r, earth.y - r, r * 2, r * 2);
    }
    const cablePath = new Path2D();
    cablePath.moveTo(live.x, live.y);
    let prev = live;
    for (const world of game.route.slice(1)) {
      const p = toField(world);
      const sag = .075 + .019 * Math.sin(clock * 2 + world.x);
      cablePath.quadraticCurveTo((prev.x + p.x) / 2 - (p.y - prev.y) * sag,
        (prev.y + p.y) / 2 + (p.x - prev.x) * sag, p.x, p.y);
      prev = p;
    }
    if (game.connected) cable(ctx, cablePath, clock, false, reduced);

    if (game.phase !== 'won') {
      const lead = game.lead.nodes.map(toField);
      if (!game.connected) lead[0] = live;
      cable(ctx, curve(lead), clock, warning, reduced);
    }

    for (const world of game.worlds) {
      const on = game.route.includes(world);
      const home = world === game.home;
      const { x, y } = home ? live : toField(world);
      const r = (home ? 35 : 29) * size;
      const life = time - (this.power.get(world) ?? -10);
      const bump = !reduced && life < .5 ? 1 + Math.sin(life * 20) * .23 * (1 - life * 2) : 1;
      const hover = !on && (this.hover === world || game.target === world);
      const w = r * (hover ? 1.13 : bump);
      disk(ctx, x + 3, y + 5, w, '#07031eab');
      if (on || hover) glow(ctx, x, y, w * 2.2, on ? '#ffbd29cf' : '#d1f7ff99');
      if (!on) {
        ellipse(ctx, x, y, w + 3, 0, tau, hover ? '#fff5c7' : '#b4f7ffab', hover ? 3 : 1.6);
        if (hover) ellipse(ctx, x, y, w + 10, 0, tau, '#ffedb89e', 1.5);
      }
      const dim = w / .94;
      ctx.drawImage(on ? art.powered : art.socket, x - dim, y - dim, dim * 2, dim * 2);
      if (home && (warning || pulled)) {
        ellipse(ctx, x, y, w + 7, 0, tau, '#ff6246', 4);
      }
      if (on && !reduced) flare(ctx, x, y, life / .8, world.r);
    }

    if (game.phase !== 'won') {
      const p = toField(game.plug);
      const q = toField(game.lead.nodes.at(-8));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.y - q.y, p.x - q.x));
      const w = 83 * size;
      const h = w * art.free.height / art.free.width;
      glow(ctx, 0, 0, w * .78, warning ? '#ff412dad' : '#ff9b3180');
      ctx.drawImage(art.free, -w * .5, -h * .5, w, h);
      if (!reduced) {
        glow(ctx, w * .48, -h * .16, 11 + Math.sin(time * 11) * 3, '#ffef97');
        glow(ctx, w * .48, h * .16, 9, '#ffc353cc');
      }
      ctx.restore();
      if (game.tension > .02) {
        ellipse(ctx, p.x, p.y, 53 * size, -Math.PI / 2, tau * game.tension - Math.PI / 2, '#ff6944', 5);
      }
      if (!game.started) {
        const x = portrait ? p.x - 62 : p.x - 15;
        const y = portrait ? p.y : p.y - 68;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(portrait ? -Math.PI / 2 : 0);
        ctx.translate(0, Math.sin(clock * 4) * 4);
        ctx.lineCap = ctx.lineJoin = 'round';
        for (let i = 0; i < 2; ++i) {
          const arrow = new Path2D('M-13 -4 L0 5 L13 -4');
          stroke(ctx, arrow, '#271029', 8);
          stroke(ctx, arrow, '#fff3a9', 5);
          ctx.translate(0, 11);
        }
        ctx.restore();
      }
    } else if (!reduced) {
      for (const [i, w] of game.worlds.entries()) {
        const { x, y } = toField(w);
        flare(ctx, x, y, (elapsed - .09 * i) / .78, w.r);
      }
    }

    for (const m of game.moons) {
      const { x, y } = toField(m);
      const r = m.r / .9;
      if (game.snag === m) {
        glow(ctx, x, y, r * 1.95, '#ff3300ca');
        ellipse(ctx, x, y, r + 4, 0, tau, '#470f16', 8);
        ellipse(ctx, x, y, r + 4, 0, tau, '#ff7955', 4);
      }
      ctx.drawImage(art.moon, x - r, y - r, 2 * r, 2 * r);
    }

    if (dark) {
      if (!reduced) flare(ctx, earth.x, earth.y, elapsed * 2, 110);
      ctx.fillStyle = 'rgba(1,1,10,' + off * .96 + ')';
      ctx.fillRect(-halfW - 1, -halfH - 1, halfW * 2 + 2, halfH * 2 + 2);
    }
  }
}
