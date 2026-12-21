import { HEIGHT, LOCK, clamp, distance, orbits } from './flight.js';

const TAU = 2 * Math.PI;
const ice = '#92ddff';
const alarm = '#ff6337';
const gold = '#ffcb68';

export async function loadArt() {
  const names = ['sky', 'earth', 'moon', 'rock', 'phobos', 'deimos', 'mars', 'cold', 'ship'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    return [name, img];
  })));
}

// In portrait the orbit runs up the screen. Keep the next shadow visible
// without shrinking the ship, and invert this same transform for plotting.
export function frame(w, h, ship) {
  const vertical = h > w;
  const long = Math.max(w, h);
  const scale = Math.min(Math.min(w, h) / HEIGHT, long / 980);
  const span = long / scale;
  const breadth = Math.min(w, h) / scale;
  const left = clamp(ship.x - span * (vertical ? .34 : .285), -.32 * span, 3030 - .66 * span);
  const top = (HEIGHT - breadth) / 2;
  return {
    vertical, scale, span, breadth, left, top,
    screen({ x, y }) {
      const along = (x - left) * scale;
      const across = (y - top) * scale;
      return vertical ? { x: across, y: h - along } : { x: along, y: across };
    },
    planetLabel(body) {
      const offset = body.r + (vertical ? 27 : 39);
      const above = vertical && body.art === 'earth';
      const anchor = { x: body.x + (above ? offset : -offset), y: body.y };
      const p = this.screen(anchor);
      const center = this.screen(body);
      if (center.x < 0 || center.x > w || center.y < 0 || center.y > h) return null;
      if (p.x < 34 || p.x > w - 34 || distance(anchor, ship) < 95) return null;
      if (vertical && (center.y < 100 || p.y < 112 || p.y > h - 138)) return null;
      return anchor;
    },
    point(x, y) {
      return { x: (vertical ? h - y : x) / scale + left, y: (vertical ? x : y) / scale + top };
    },
  };
}

function line(c, color, width, ...points) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function ring(c, x, y, r, color, width = 1, start = 0, end = TAU) {
  c.beginPath();
  c.arc(x, y, r, start, end);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function cone(c, b, t, active) {
  c.save();
  c.translate(b.x, b.y);
  c.rotate(-b.angle);
  const d = b.base / b.slope;
  const w = b.base;
  const tangent = b.r * b.slope;
  const depth = tangent / Math.hypot(1, b.slope);
  const half = w - depth * b.slope;
  const dark = c.createLinearGradient(0, 0, 0, d);
  dark.addColorStop(0, '#020713');
  dark.addColorStop(.45, active ? '#0a375df5' : '#061931f5');
  dark.addColorStop(1, '#125884a3');
  c.beginPath();
  c.moveTo(-half, depth);
  c.lineTo(half, depth);
  c.lineTo(0, d);
  c.fillStyle = dark;
  c.fill();
  c.save();
  c.clip();
  glow(c, 0, d * .64, d * .51, active ? '#36adff40' : '#1d69aa30');
  for (let i = -3; i <= 3; i++) {
    const x = i * half * .24;
    line(c, '#77ccff0a', w * .054, x, depth, 0, d);
  }
  c.restore();
  // A softly lit penumbra on either side of the two hard solar tangents.
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    c.translate(w, 0);
    c.rotate(Math.atan(b.slope));
    const length = Math.hypot(d, w);
    const fringe = c.createLinearGradient(0, tangent, 0, length * 1.3);
    fringe.addColorStop(0, '#04152c28');
    fringe.addColorStop(.55, '#2653810f');
    fringe.addColorStop(1, 'transparent');
    c.fillStyle = fringe;
    for (let i = 1; i <= 10; i++) {
      c.beginPath();
      c.moveTo(0, tangent);
      c.lineTo(w * i * .16, length * 1.3);
      c.lineTo(0, length * 1.3);
      c.fill();
    }
    line(c, '#59bfff3d', 5, 0, tangent, 0, length);
    line(c, active ? '#a2edff' : '#7fcdf3c2', 1.45, 0, tangent, 0, length);
    c.setLineDash([2, 14]);
    c.lineDashOffset = -t * 10;
    line(c, '#caf6ff87', 2.4, 0, tangent, 0, length);
    c.restore();
  }
  c.restore();
}

function planet(c, art, b, t) {
  c.save();
  c.translate(b.x, b.y);
  const r = b.r;
  // Thin orbital graticule, distinct from the solid edges of cover.
  c.setLineDash([2, 7]);
  ring(c, 0, 0, r + 10, '#ffe4ba75');
  c.setLineDash([]);
  c.rotate(-b.angle);
  const planet = r > 75;
  glow(c, 0, -r * .78, r * 1.25, b.art === 'earth' ? '#94d9ff80' : '#ffc16d75');
  if (b.name === 'Pallas') c.scale(-1, 1);
  const side = r / .45;
  c.drawImage(art[b.art], -side / 2, -side / 2, side, side);
  if (planet) {
    c.globalCompositeOperation = 'lighter';
    const x = -.42 * r + .14 * r * Math.sin(t * .35);
    glow(c, x, -Math.sqrt(r * r - x * x), r * .34, '#fff4d480');
  }
  c.restore();
}

function platform(c, body, t) {
  const p = body.dock;
  const start = Math.PI / 2 - body.angle;
  c.save();
  c.setLineDash([4, 4]);
  ring(c, body.x, body.y, p.d, '#ffd379b0', 2, start - p.edge, start + p.edge);
  c.setLineDash([]);
  c.translate(p.x, p.y);
  glow(c, 0, 0, 65, '#ffa32d44');
  ring(c, 0, 0, p.radius, '#130b08', 6);
  ring(c, 0, 0, p.radius, gold, 2);
  ring(c, 0, 0, p.radius - 8, '#ffe6a648');
  c.rotate(t * .38);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    ring(c, 0, 0, p.radius + 4, '#ffeeaf', 4, -.27, .27);
    c.fillStyle = '#805032';
    c.fillRect(p.radius - 2, -7, 11, 14);
    c.fillStyle = gold;
    c.fillRect(p.radius + 1, -6, 6, 12);
  }
  c.restore();
}

function waypoint(c, p, lead, t) {
  c.save();
  const angle = Math.atan2(lead.y - p.y, lead.x - p.x);
  if (distance(p, lead) > 18) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(angle);
    const end = distance(p, lead);
    c.setLineDash([2, 4]);
    line(c, '#bbecffab', 2, 14, 0, end - 4, 0);
    c.setLineDash([]);
    line(c, ice, 1.5, end - 5, -4, end, 0, end - 5, 4);
    c.restore();
  }
  c.translate(p.x, p.y);
  c.rotate(Math.PI / 4);
  const r = 8 + 1.3 * Math.sin(t * 3);
  c.strokeStyle = ice;
  c.lineWidth = 2;
  c.strokeRect(-r, -r, r * 2, r * 2);
  c.fillStyle = '#d9f7ff';
  c.fillRect(-2, -2, 4, 4);
  c.restore();
}

function reticle(c, flight, t) {
  const left = 1 - flight.exposed / LOCK;
  const r = 36 + 24 * left;
  const danger = left < .35;
  c.save();
  c.rotate(t * .2);
  ring(c, 0, 0, r, '#200e07a0', 4);
  ring(c, 0, 0, r, '#ff6c426f', 1.2);
  ring(c, 0, 0, r, danger ? '#ff472e' : '#ffb16f', 3, -Math.PI / 2, -Math.PI / 2 + TAU * left);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    line(c, '#ffe0ad', 2, r - 3, 0, r + 7, 0);
    const edge = r * .81;
    line(c, alarm, 2.5, edge - 9, edge, edge, edge, edge, edge - 9);
  }
  c.restore();
}

function hull(c, art, flight, t, size, settle) {
  const s = flight.ship;
  const shade = flight.shadow;
  const age = flight.time - flight.lastChange;
  c.save();
  c.translate(s.x, s.y);
  if (flight.result === 'delivered') {
    const dock = flight.mars.dock;
    const pull = 1 - (1 - settle) ** 3;
    c.translate((dock.x - s.x) * pull, (dock.y - s.y) * pull);
    glow(c, 0, 0, 85, '#ffad2666');
    ring(c, 0, 0, dock.radius + settle * 39, '#ffd279', 4 * (1 - settle) + .1);
  } else if (!shade) {
    reticle(c, flight, t);
    if (flight.result === 'caught') {
      const spread = 24 + (1 - settle) ** 3 * 250;
      for (const sign of [-1, 1]) {
        const y = spread * sign;
        line(c, '#ff360068', 9, -220, y, 220, y);
        line(c, '#ffb672', 2, -220, y, 220, y);
      }
    }
  }
  if (age < .55) {
    c.globalAlpha = 1 - age / .55;
    ring(c, 0, 0, 26 + age * 98, shade ? ice : '#ffd198', 2);
    c.globalAlpha = 1;
  }
  c.rotate(s.angle);
  c.scale(size / 64, size / 64);
  glow(c, 0, 0, 53, shade ? '#0087ff7a' : '#ff7d1187');
  for (const y of [-10.1, 10.1]) {
    const power = flight.result ? 0 : s.thrust;
    const length = 8 + power * (31 + 5 * Math.sin(t * 73 + y));
    const trail = c.createLinearGradient(-30, 0, -30 - length, 0);
    trail.addColorStop(0, '#efffff');
    trail.addColorStop(.36, '#45d9ffdf');
    trail.addColorStop(1, '#0c85ff00');
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(-30, y - 3);
    c.lineTo(-30 - length, y);
    c.lineTo(-30, y + 3);
    c.fill();
    glow(c, -32, y, 9 + 12 * power, '#42cfffba');
  }
  c.drawImage(shade ? art.cold : art.ship, -32, -15.2, 64, 30.4);
  c.globalCompositeOperation = 'lighter';
  if (!shade) {
    glow(c, 9, -5, 10 + Math.max(0, 1 - age * 3) * 31, '#ffd285bf');
    c.scale(1, .09);
    glow(c, 9, -55, 47, '#ffdf98ad');
  } else {
    glow(c, 15, -3, 6, '#66ceffaf');
  }
  c.restore();
}

function course(c, flight) {
  const { ship: s, target } = flight;
  if (target) {
    c.save();
    c.setLineDash([5, 6]);
    line(c, '#fff8dfbe', 1.2, s.x, s.y, target.x, target.y);
    c.restore();
    ring(c, target.x, target.y, 10, '#fff', 1.5);
    ring(c, target.x, target.y, 3, '#fff', 2);
  }
  const speed = Math.hypot(s.vx, s.vy);
  if (speed < 35) return;
  for (let i = 2; i <= 8; i++) {
    const f = i * .17;
    if (target && distance(s, target) < speed * f + 12) break;
    ring(c, s.x + s.vx * f, s.y + s.vy * f, 1.2, '#fff1caaf', 2);
  }
}

export class Chart {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    if (!this.c) throw Error('Canvas 2D unavailable');
    this.art = art;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.puffs = [];
  }

  label(x, y, text, color = '#fff9e5', size = 12) {
    const { c, view } = this;
    c.save();
    c.translate(x, y);
    if (view.vertical) c.rotate(Math.PI / 2);
    c.font = '500 ' + Math.max(size, 10 / view.scale) + 'px "Chivo Mono", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = '#070d15db';
    c.strokeText(text, 0, 0);
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  }

  space(t) {
    const { c, view: v, art } = this;
    const margin = this.reduced ? 0 : 125;
    const w = v.span + margin;
    const x = v.left - margin * clamp((v.left + 400) / 3600, 0, 1);
    c.drawImage(art.sky, x, v.top, w, v.breadth);
    for (let i = 1; i < 240; i++) {
      const px = ((i * 327.13 + v.span * 10 - v.left * (.07 + i % 6 * .045)) % v.span) + v.left;
      const py = (i * i * 11.57 % v.breadth) + v.top;
      const r = i % 7 ? 1 : 1.8;
      c.fillStyle = i % 3 ? '#ffeacd91' : '#fffefeba';
      c.fillRect(px, py, r, r);
    }
    // The lens picks up the solar limb behind the parallax dust.
    const flareX = x + w * .4;
    const flareY = v.top + v.breadth * .087;
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(c, flareX, flareY, 94 + 9 * Math.sin(t), '#ffe4b65c');
    c.translate(flareX, flareY);
    c.scale(1, .018);
    glow(c, 0, 0, 404, '#fff3cf73');
    c.restore();
  }

  exhaust(flight, t) {
    if (this.reduced) return;
    const { ship: s } = flight;
    const { c, puffs } = this;
    if (s.thrust && (!puffs.length || t - puffs.at(-1).t > .025)) {
      for (const sign of [-1, 1]) {
        const a = s.angle + .28 * sign;
        puffs.push({ x: s.x, y: s.y, t, dx: Math.cos(a), dy: Math.sin(a) });
      }
    }
    while (puffs.length && t - puffs[0].t > .58) puffs.shift();
    for (const puff of puffs) {
      const age = t - puff.t;
      const d = 33 + age * 95;
      c.globalAlpha = .36 * (1 - age / .58);
      glow(c, puff.x - puff.dx * d, puff.y - puff.dy * d, 4 + age * 21, '#83d6ff');
    }
    c.globalAlpha = 1;
  }

  draw(flight, settle = 0) {
    const { canvas, c, art } = this;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w * h)));
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const v = this.view = frame(w, h, flight.ship);
    const t = this.reduced ? 0 : flight.time;
    c.setTransform(width / w, 0, 0, height / h, 0, 0);
    if (v.vertical) {
      c.translate(0, h);
      c.rotate(-Math.PI / 2);
    }
    c.scale(v.scale, v.scale);
    c.translate(-v.left, -v.top);
    this.space(t);
    const future = orbits(flight.level, flight.time + 2.5);
    for (const [i, b] of flight.bodies.entries()) {
      if (b.x < v.left - 220 || b.x > v.left + v.span + 170) continue;
      cone(c, b, t, flight.shadow === b);
      planet(c, art, b, t);
      const label = v.planetLabel(b);
      if (label) this.label(label.x, label.y, b.name.toUpperCase());
      if (b.dock) {
        platform(c, b, t);
        const dock = v.screen(b.aim);
        if (dock.x > 0 && dock.x < w && dock.y > 108 && dock.y < h - 74) {
          const x = v.vertical ? b.aim.x - 65 : b.aim.x;
          const y = v.vertical ? b.aim.y : b.aim.y + 65;
          this.label(x, y, 'DROP ZONE', gold, 14);
        }
      } else if (flight.shadow !== b && b.aim.x > flight.ship.x - 20) {
        waypoint(c, b.aim, future[i].aim, t);
      }
    }
    if (!flight.result) {
      course(c, flight);
      this.exhaust(flight, t);
    }
    const size = clamp(51 / v.scale, 62, 82);
    const s = flight.ship;
    hull(c, art, flight, t, size, settle);
    const age = flight.time - flight.lastChange;
    const show = !flight.shadow || (flight.shadow !== flight.mars && (age < .95 || flight.visited.size === 1));
    if (show) {
      const text = flight.shadow ? (age < .95 ? 'LOCK BROKEN' : 'YOU') :
        'LOCK ' + (Math.ceil((LOCK - flight.exposed) * 10 - 1e-8) / 10).toFixed(1);
      const offset = flight.shadow ? size * .68 : 86;
      const x = v.vertical ? s.x - offset : s.x;
      const y = v.vertical ? s.y : s.y + (s.y > 414 ? -offset : offset);
      this.label(x, y, text, flight.shadow ? ice : '#ff9970', 14);
    }
    if (flight.exposed > 3 || flight.time - flight.bump < .3) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(.37, 'transparent');
      g.addColorStop(1, '#ff3000');
      c.setTransform(width / w, 0, 0, height / h, 0, 0);
      c.globalAlpha = flight.time - flight.bump < .3 ? .28 : (flight.exposed - 3) * (.19 + .05 * Math.sin(t * 10));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }
}
