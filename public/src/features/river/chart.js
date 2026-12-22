import { at, clamp, course, distance } from './voyage.js';
import { fountainPen, line, oval, ripple, river, tau, trail } from './ink.js';

export const nibGrabRadius = 32;

export async function loadArt() {
  const names = ['rabbit', 'rabbit-wet', 'pen', 'landing', 'wax', 'shoal', 'ink', 'galleon', 'lighthouse', 'grove'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    return [name, img];
  })));
}

function stamp(c, img, x, y, width, anchorX = .5, anchorY = .5) {
  const height = width * img.height / img.width;
  c.drawImage(img, x - width * anchorX, y - height * anchorY, width, height);
}

function drop(c, p, r, time) {
  c.save();
  c.translate(p.x, p.y - 2 * Math.sin(time * 2 + p.x));
  c.scale(r / 15, r / 15);
  const glow = c.createRadialGradient(0, 0, 2, 0, 0, 32);
  glow.addColorStop(0, '#ffd753eb');
  glow.addColorStop(1, '#fbbb2e00');
  oval(c, 0, 0, 32, 32, glow);
  oval(c, 2, 15, 10, 3.5, '#67390860');
  const resin = new Path2D('M0 -19 C-2 -12 -12 -3 -12 4 A12 12 0 0 0 12 4 C12 -3 3 -11 0 -19Z');
  const shine = c.createRadialGradient(-5, -4, 1, 1, 4, 16);
  ['#fff8b8', '#ffdb51', '#fca616', '#a35109', '#ffda54'].forEach((v, i) => shine.addColorStop(i / 4, v));
  c.fillStyle = shine;
  c.fill(resin);
  line(c, resin, '#8a4c16', 1.1);
  oval(c, -4, -2, 2.1, 4.3, '#fffff8');
  line(c, new Path2D('M-6 11Q3 17 9 8'), '#ffee95', 1.8);
  c.restore();
}

function caution(c, p, size, bright) {
  c.save();
  c.translate(p.x, p.y);
  c.scale(size, size);
  oval(c, 0, 0, 10, 10, '#fff8de');
  oval(c, 0, 0, 8, 8, bright ? '#b73719' : '#207867');
  line(c, new Path2D(bright ? 'M0 -4V1M0 4v.3' : 'M-4 0l3 3 5-6'), '#fffcdb', 2.3);
  c.restore();
}

function bow(c, a, b) {
  const p = new Path2D();
  p.moveTo(a.x, a.y);
  p.quadraticCurveTo(b.x, a.y, b.x, b.y);
  p.lineTo(b.x + 4, b.y + 7);
  p.moveTo(b.x, b.y);
  p.lineTo(b.x - 5, b.y + 6);
  line(c, p, '#193f5f', 1.5);
}

function pip(c, art, pos, size, angle, flip, t, wet, grounded, steady) {
  const img = art[wet ? 'rabbit-wet' : 'rabbit'];
  c.save();
  c.translate(pos.x, pos.y);
  c.scale(flip ? -1 : 1, 1);
  oval(c, 4, size * .01, size * .44, size * .083, grounded ? '#68412366' : '#031a35b5');
  const bob = grounded ? 0 : Math.sin(t * 3.6);
  c.translate(0, size * (.03 + .014 * bob));
  c.rotate((grounded ? .19 : wet ? -.24 : angle) + bob * (steady ? .009 : .028));
  c.scale(size / 672, size / 672);
  // Keep the hull rigid. The head nods, and the tips of his ears lag behind.
  const lift = Math.sin(t * 3.6 - .7) * 7 + (steady ? -17 : 0);
  c.drawImage(img, 0, 340, 672, 252, -336, -248, 672, 252);
  c.drawImage(img, 0, 172, 672, 168, -336, -416 - lift, 672, 168 + lift);
  c.drawImage(img, 0, 0, 672, 172, -336, -588 - lift - 10 * bob, 672, 172 + 10 * bob);
  if (!wet && t % 4.4 > 4.24) {
    c.translate(60, -348 - lift);
    oval(c, 0, 0, 24, 21, '#d1a070');
    line(c, new Path2D('M-21 -4 q19 20 42 0'), '#392317', 6);
  }
  c.restore();
}

function flourish(c, p, radius, time, color) {
  for (let i = 0; i < 38; i++) {
    const t = time * 1.25 - (i % 9) * .035;
    if (t <= 0 || t >= 1) continue;
    const x = Math.sin(i * 42) * radius * t;
    const y = radius * (t * t - t * (.9 + .56 * Math.cos(i * 17)));
    const size = Math.min(1, t * 7) * (1 - t) * radius * (.017 + .012 * (i % 3));
    oval(c, p.x + x, p.y + y, size, size * 1.25, color);
    oval(c, p.x + x, p.y + y - size * .46, size * .45, size * .22, '#fff7bb');
  }
}

export class Chart {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.art = art;
    this.water = this.c.createPattern(art.ink, 'repeat');
    this.resize();
  }

  resize() {
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    this.w = w;
    this.h = h;
    this.vertical = h > w * .94;
    this.unit = Math.sqrt(w * h / 480000);
    const ratio = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.c.lineCap = this.c.lineJoin = 'round';
    this.signHeight = Math.min(h, w * .73);
  }

  project = ({ x, y }) => this.vertical ?
    { x: y * this.w / 480, y: (1 - x / 1000 * .94) * this.h } :
    { x: x * this.w / 1000, y: y * this.h / 480 };

  letter = ({ x, y }) => ({
    x: x * this.w / 1000,
    y: this.h / 2 + (y / 480 - .5) * this.signHeight,
  });

  coords(event, game, offset) {
    const box = this.canvas.getBoundingClientRect();
    const u = (event.clientX - box.left) / box.width;
    const v = (event.clientY - box.top) / box.height;
    if (game.phase === 'write') return {
      x: clamp(u * 1000, 59, 942),
      y: clamp(240 + (v - .5) * this.h * 480 / this.signHeight, 86, 426),
    };
    const point = this.vertical ? { x: (1 - v) * 1000 / .94, y: u * 480 } : { x: u * 1000, y: v * 480 };
    const { home, scale } = this.landing(game);
    const dx = u * this.w - home.x, dy = v * this.h - home.y;
    if (dx >= -.13 * scale && dx < .87 * scale && dy > -.91 * scale && dy < .25 * scale) {
      const [x, y] = game.chart.pier;
      // A press targets the cottage unless grabbing the pen. A passing stroke can skim the roof.
      const fromNib = distance(point, game.nib);
      const assist = event.type === 'pointerdown' ? fromNib >= nibGrabRadius : game.nearDock;
      if (assist || distance(point, { x, y }) <= fromNib) return { x, y };
    }
    return offset ? { x: point.x + offset.x, y: point.y + offset.y } : point;
  }

  landing(game) {
    const [x, y] = game.chart.pier;
    const home = this.project({ x, y });
    const scale = this.vertical ? Math.min(home.y * 1.04, this.w * .32) :
      Math.min((this.w - home.x - 3) * 1.11, home.y * 1.07, this.unit * 184);
    return { home, scale };
  }

  coast(game, time) {
    const { c, art, unit, w, h, vertical, project } = this;
    const { chart, gold } = game;
    const { home, scale } = this.landing(game);
    c.save();
    c.globalAlpha = .34;
    const vignette = [art.galleon, art.lighthouse, art.grove][game.index];
    if (vertical) stamp(c, vignette, w * .21, h * .14, w * .26);
    else stamp(c, vignette, w * .725, h * .88, Math.min(w * .13, h * .34));
    c.restore();
    const waypoints = course(chart).map(([x, y]) => project({ x, y }));
    const route = new Path2D();
    route.moveTo(waypoints[0].x, waypoints[0].y);
    for (let i = 1; i < waypoints.length; i++) {
      const a = waypoints[i - 1], b = waypoints[i];
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      if (vertical) route.bezierCurveTo(a.x, y, b.x, y, b.x, b.y);
      else route.bezierCurveTo(x, a.y, x, b.y, b.x, b.y);
    }
    c.save();
    c.setLineDash([3 * unit, 9 * unit]);
    line(c, route, '#67472bae', Math.max(1.35, 2 * unit));
    c.restore();

    for (const [x, y, radius, type] of chart.shoals) {
      const p = project({ x, y });
      c.save();
      c.translate(p.x, p.y);
      c.shadowColor = '#512b116e';
      c.shadowBlur = 5 * unit;
      c.shadowOffsetX = 3 * unit;
      c.shadowOffsetY = 6 * unit;
      const wax = type === 'wax';
      const r = radius * unit;
      c.rotate(wax ? -.21 : .02);
      stamp(c, art[type], 0, 0, r * (wax ? 2.12 : 2.37), .5, wax ? .5 : .58);
      c.restore();
    }
    for (const [i, [x, y]] of chart.drops.entries()) {
      if (!gold.has(i)) drop(c, project({ x, y }), Math.max(10, 14 * unit), time);
    }
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, '#4d301789');
    shade.addColorStop(1, '#4d301700');
    c.save();
    c.translate(home.x + scale * .28, home.y + 4);
    c.scale(scale * .59, scale * .13);
    oval(c, 0, 0, 1, 1, shade);
    c.restore();
    c.save();
    c.shadowBlur = 6 * unit;
    c.shadowColor = '#44321ab3';
    c.shadowOffsetX = unit * 3;
    c.shadowOffsetY = unit * 4;
    stamp(c, art.landing, home.x, home.y, scale, .13, .94);
    c.restore();
    if (!game.landed) this.label('Home', home.x + scale * .27, home.y + scale * .25, true);
  }

  label(text, x, y, strong = false) {
    const { c, unit } = this;
    c.save();
    c.font = 'italic ' + (strong ? 680 : 550) + ' ' + clamp(23 * unit, 15, 34) + 'px "Crimson Pro", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = '#fff5dbbe';
    c.lineWidth = 4;
    c.strokeText(text, x, y);
    c.fillStyle = '#123b60';
    c.fillText(text, x, y);
    c.restore();
  }

  autograph(game, draft, preview) {
    const { c, letter, w, unit } = this;
    if (game.phase === 'sail') {
      const progress = game.bend.boat / game.bend.points.at(-1).s;
      const y = this.h * .84;
      if (game.bend.points.every(p => letter(p).y < y - 17 * unit)) {
        this.label('Sailing your signature', w * .5, y, true);
      }
      const extent = Math.min(w * .48, unit * 256);
      const start = w * .5 - extent / 2;
      const base = this.h * .94;
      c.fillStyle = '#93682e5e';
      c.fillRect(start, base, extent, 3);
      c.fillStyle = '#164c7d';
      c.fillRect(start, base, extent * progress, 3);
      oval(c, start + extent * progress, base + 1.5, 4, 4, '#a76817');
      return;
    }
    const base = letter({ x: 0, y: 351 }).y;
    c.save();
    c.setLineDash([6, 5]);
    const rule = new Path2D();
    rule.moveTo(w * .07, base);
    rule.lineTo(w * .93, base);
    line(c, rule, '#76553287', 1.3);
    c.restore();
    if (game.phase === 'write') {
      if (preview) {
        line(c, trail(preview.points, letter), '#1746754d', 12 * unit);
        line(c, trail(preview.points, letter), '#072d59', Math.max(3, 6.5 * unit));
        for (const p of preview.hazards) caution(c, letter(p), Math.max(.68, .9 * unit), true);
      } else {
        for (const stroke of draft) line(c, trail(stroke, letter), '#113f68', Math.max(3, 6.5 * unit));
      }
      const pen = draft.at(-1)?.at(-1);
      if (pen && !preview) {
        const point = letter(pen);
        fountainPen(c, this.art.pen, point, Math.min(185 * unit, 1.45 * point.y), game.level, -.66);
      }
    }
  }

  paint(game, { draft, preview, steady, time, burst, still }) {
    const { c, w, h, unit, vertical, art } = this;
    if (!w || !h) return;
    const { track, phase, bend } = game;
    const t = still ? 0 : time;
    c.clearRect(0, 0, w, h);
    if (bend || phase === 'write') this.autograph(game, draft, preview);
    else this.coast(game, t);
    if (phase === 'write') return;
    const project = bend ? this.letter : this.project;
    const pos = project(at(track.points, track.boat));
    const before = project(at(track.points, track.boat - 19));
    const after = project(at(track.points, track.boat + 19));
    const heading = Math.atan2(after.y - before.y, after.x - before.x);
    const size = bend ? Math.min(98 * unit, w * .19, h * .29) :
      Math.min(143 * unit, w * (vertical ? .244 : .158), h * .4);
    if (!bend) {
      for (const sig of game.signatures) {
        const anchor = project(sig);
        const mark = trail(sig.points, p => ({
          x: anchor.x + (p.x - 500) * unit * .155,
          y: anchor.y + ((p.y - 240) * .17 + (anchor.y > h / 2 ? -56 : 56)) * unit,
        }));
        line(c, mark, '#12396ed4', Math.max(1.3, 2 * unit));
      }
    }
    river(c, this.water, track, project, unit, t, !!bend);
    if (bend) {
      for (let i = game.nextHazard; i < bend.hazards.length; i++) {
        const p = bend.hazards[i];
        caution(c, project(p), Math.max(.72, unit) * (i === game.nextHazard ? 1.4 : .88), !steady);
      }
    }
    if (game.impact && !game.ended) caution(c, project(game.nib), Math.max(.9, unit * 1.4), true);
    const wet = phase === 'wet';
    const boat = { x: clamp(pos.x, size * .44, w - size * .45), y: Math.max(pos.y, size * .7) };
    const flip = Math.cos(heading) < -.28;
    if (!bend && !game.landed && !game.impact) this.pen(game);
    pip(c, art, boat, size, still ? 0 : Math.sin(heading) * (flip ? -.13 : .13),
      flip, t, wet, game.stalled && !bend, steady);
    if (!game.stalled && !wet) ripple(c, boat.x, boat.y, size * .31, t + .6);
    if (burst && !still) flourish(c, burst.p, size * 1.35, time - burst.time, burst.color);
  }

  pen(game) {
    const { c, w, h, unit, vertical, art, project } = this;
    const nib = project(game.nib);
    const length = Math.min(w * (vertical ? .48 : .27), h * .84, unit * 320);
    const elevation = w < 530 ? 1.22 : game.index === 0 ? .8 : 1.12;
    const angle = vertical ? (nib.x > w * .68 ? -2.83 : -.32) :
      (nib.y < h * .34 ? elevation : -elevation);
    if (game.canDraw) {
      const dot = new Path2D();
      dot.arc(nib.x, nib.y, 12 * unit, 0, tau);
      line(c, dot, '#ffefc5', 2 * unit);
    }
    const room = vertical ? (nib.x > w * .68 ? nib.x : w - nib.x) :
      (angle < 0 ? nib.y : h - nib.y) / (Math.sin(elevation) + .06);
    fountainPen(c, art.pen, nib, Math.min(length, room), game.level, angle);
    if (game.phase === 'ready' && !game.index && (vertical || w >= 530)) {
      if (vertical) {
        const label = { x: nib.x - w * .33, y: nib.y + 21 * unit };
        this.label('Draw here', label.x, label.y);
        bow(c, { x: label.x + 38, y: label.y }, { x: nib.x - 42, y: nib.y - 11 });
      } else {
        const label = { x: nib.x + 95 * unit, y: nib.y + 77 * unit };
        this.label('Draw here', label.x, label.y);
        bow(c, { x: label.x - Math.max(36, 54 * unit), y: label.y }, { x: nib.x + 5, y: nib.y + 36 * unit });
      }
    }
  }
}
