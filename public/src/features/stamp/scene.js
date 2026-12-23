import { clamp, shape, place } from './delivery.js';
import { circle, star, rng, stampPrinter, fold } from './print.js';
import { layout, paintPaper, center, itinerary } from './postcard.js';

const PI = Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const smooth = n => n * n * (3 - 2 * n);
const cap = n => clamp(n, 0, 1);

export async function loadArt() {
  const art = {};
  const names = ['harbor', 'alpine', 'night', 'snail', 'title', 'engraving', 'drops',
    'pool-0', 'pool-1', 'pool-2', 'pool-3'];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    art[name] = img;
  }));
  return art;
}

function rain(ctx, board, t) {
  const random = rng(124);
  for (let i = 0; i < board.width * board.height * .23; i++) {
    const x = random() * board.width, y = random() * board.height;
    const p = (t * (1.2 + random()) + random()) % 1;
    const px = x + (1 - p) * .57, py = y - (1 - p) * 3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + .07, py - .36);
    ctx.lineWidth = .023;
    ctx.strokeStyle = 'rgba(255,255,255,' + (.08 + .36 * Math.sin(p * PI)) + ')';
    ctx.stroke();
    if (p < .32) {
      ctx.beginPath();
      ctx.ellipse(x, y, .31 * p, .23 * p, 0, 0, 2 * PI);
      ctx.strokeStyle = 'rgba(255,255,255,' + (.8 - 2.5 * p) + ')';
      ctx.stroke();
    }
  }
}

function ripple(ctx, g, t, n) {
  const p = (t * .63 + n * .37 + g.cy) % 1;
  const x = g.cx + Math.sin(n * 2 + g.cx) * g.w * .24;
  const y = g.cy + Math.cos(n * 3.57 + g.cy) * 1.22;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, .72);
  ctx.globalAlpha = (1 - p) * .72;
  const r = .49 * Math.sqrt(p);
  circle(ctx, 0, 0, r + .019, null, '#0c586a91', .032);
  circle(ctx, 0, 0, r, null, '#fff', .02);
  if (r > .12) circle(ctx, 0, 0, r - .1, null, '#fff9', .018);
  if (p < .15) circle(ctx, 0, -.18 * Math.sin(p * 21), .06, '#e9fbfc');
  ctx.restore();
}

function numbered(ctx, g, n) {
  circle(ctx, g.cx, g.cy, .353, '#143d50c7', '#ffefd5ec', .025);
  ctx.fillStyle = '#fff6e4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold .49px "Stamp Slab", Georgia';
  ctx.fillText(String(n + 1), g.cx, g.cy);
}

function pin(ctx, [x, y], lit) {
  circle(ctx, x, y, .167, lit ? '#1d8863' : '#724219', '#402812', .025);
  circle(ctx, x, y, .144, null, '#ffd68a', .04);
  circle(ctx, x, y, .079, lit ? '#dbffac' : '#efb447');
  circle(ctx, x - .039, y - .045, .035, '#fffbd3');
}

function slots(ctx, g, gap, hint, ids, tick) {
  ctx.save();
  ctx.fillStyle = '#0c446e61';
  ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.beginPath();
  for (let i = 0; i <= g.w; i++) {
    ctx.moveTo(g.x + i, g.y);
    ctx.lineTo(g.x + i, g.y + g.h);
  }
  for (let i = 0; i <= g.h; i++) {
    ctx.moveTo(g.x, g.y + i);
    ctx.lineTo(g.x + g.w, g.y + i);
  }
  ctx.lineWidth = .092;
  ctx.strokeStyle = '#093c5ed4';
  ctx.stroke();
  ctx.setLineDash([.13, .07]);
  ctx.lineWidth = .057;
  ctx.strokeStyle = '#fffdd6';
  ctx.stroke();
  ctx.setLineDash([]);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const cx = g.x + x, cy = g.y + y;
      const tile = gap.rows[y][x];
      if (tile === '*') star(ctx, cx + .5, cy + .5, .29);
      if (tile === '#') {
        circle(ctx, cx + .5, cy + .5, .34, '#112535e8', '#e7f6ee', .024);
        ctx.beginPath();
        ctx.moveTo(cx + .37, cy + .37);
        ctx.lineTo(cx + .63, cy + .63);
        ctx.moveTo(cx + .37, cy + .63);
        ctx.lineTo(cx + .63, cy + .37);
        ctx.lineWidth = .064;
        ctx.strokeStyle = '#ffe3ac';
        ctx.stroke();
      }
    }
  }
  if (hint?.pose) {
    for (const c of place(ids, hint.pose)) {
      ctx.fillStyle = '#f8ea798c';
      ctx.fillRect(g.x + c.x, g.y + c.y, 1, 1);
      ctx.strokeStyle = '#fff182';
      ctx.lineWidth = .062 + .02 * Math.sin(tick * 4);
      ctx.strokeRect(g.x + c.x + .03, g.y + c.y + .03, .94, .94);
    }
  }
  ctx.restore();
}

function arrow(ctx, [x, y], g) {
  const direction = g.reverse ? -1 : 1;
  const tx = g.cx - direction * (g.w * .5 + .23);
  const ty = g.cy + .65;
  if (Math.hypot(tx - x, ty - y) < 1.3) return;
  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(direction, 1);
  ctx.strokeStyle = '#913d27';
  ctx.lineWidth = .051;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-.85, .14);
  ctx.quadraticCurveTo(-.53, -.12, -.04, .03);
  ctx.moveTo(-.23, -.16);
  ctx.lineTo(0, .04);
  ctx.lineTo(-.26, .11);
  ctx.stroke();
  ctx.restore();
}

function along(points, p) {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let distance = lengths.reduce((a, b) => a + b, 0) * smooth(p);
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i]) return between(points[i], points[i + 1], distance / lengths[i]);
    distance -= lengths[i];
  }
  return points.at(-1);
}

function snail(ctx, art, pos, reverse, t, sliding, small) {
  ctx.save();
  ctx.translate(...pos);
  ctx.scale(reverse ? -1 : 1, 1);
  const wave = Math.sin(t * (sliding ? 15 : 3));
  const size = (small ? 1.85 : 2.26) * (1 + wave * (sliding ? .037 : .008));
  const h = size * art.snail.height / art.snail.width;
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * .52);
  shadow.addColorStop(0, '#321902b8');
  shadow.addColorStop(.54, '#35180566');
  shadow.addColorStop(1, '#34200800');
  ctx.save();
  ctx.translate(.035, .38);
  ctx.scale(1, .18);
  ctx.fillStyle = shadow;
  ctx.fillRect(-size * .55, -size * .55, size * 1.1, size * 1.1);
  ctx.restore();
  ctx.rotate(wave * (sliding ? .04 : .014));
  ctx.drawImage(art.snail, -size / 2, .39 - h, size, h);
  ctx.restore();
}

function fibres(ctx, g, s, dx, dy, p) {
  const gone = place(s.ids, s).find(c => c.id === s.selected);
  const random = rng(13);
  ctx.save();
  ctx.lineWidth = .02;
  ctx.strokeStyle = '#fffbee';
  ctx.beginPath();
  for (const c of place(s.ids, s)) {
    if (Math.abs(c.x - gone.x) + Math.abs(c.y - gone.y) !== 1) continue;
    for (let i = 0; i < 21; i++) {
      const x = g.x + (gone.x + c.x) / 2 + (c.x === gone.x ? random() : .5);
      const y = g.y + (gone.y + c.y) / 2 + (c.y === gone.y ? random() : .5);
      const snap = random() * .39;
      const len = p < snap ? 1 : random() * .2;
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * len + random() * .045, y + dy * len);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function delivered(ctx, [x, y], p, small) {
  ctx.save();
  ctx.translate(x - .05, y + .91);
  ctx.rotate(-.17);
  const size = (small ? .86 : 1) * (1 + .38 * Math.pow(1 - p, 3));
  ctx.scale(size, size);
  ctx.fillStyle = '#ffefcb';
  ctx.fillRect(-1.28, -.34, 2.56, .68);
  ctx.lineWidth = .052;
  ctx.strokeStyle = '#ac2b1b';
  ctx.strokeRect(-1.26, -.31, 2.52, .62);
  ctx.fillStyle = '#a42319';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold .4px "Stamp Slab", Georgia';
  ctx.fillText('DELIVERED', 0, 0, 2.36);
  ctx.restore();
}

export class Scene {
  constructor(paper, canvas, art) {
    this.paper = paper;
    this.canvas = canvas;
    this.art = art;
    this.print = stampPrinter(art.engraving);
    this.ctx = canvas.getContext('2d');
  }

  resize(card, step) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const mode = getComputedStyle(this.canvas).getPropertyValue('--stamp-mode').trim();
    const board = this.board = layout(mode, card, step);
    for (const canvas of [this.canvas, this.paper]) {
      const staticLayer = canvas === this.paper;
      const ratio = Math.min(2, devicePixelRatio, (staticLayer ? 2560 : 1500) / w);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const ctx = canvas.getContext('2d');
      ctx.scale(canvas.width / board.width, canvas.height / board.height);
      ctx.imageSmoothingQuality = staticLayer ? 'high' : 'low';
      ctx.lineJoin = 'round';
    }
    paintPaper(this.paper.getContext('2d'), this.art, board, card, step);
  }

  point(event) {
    return [event.offsetX / this.canvas.clientWidth * this.board.width,
      event.offsetY / this.canvas.clientHeight * this.board.height];
  }

  draw(game, time, still, motion, drag, hint) {
    const ctx = this.ctx, board = this.board;
    const t = still ? 0 : time;
    const state = motion?.from ?? game.state;
    const { phase, ids, step, rotation, parked } = state;
    const { width, height, gaps, islands, rests, close, portrait } = board;
    const g = gaps[step], starred = game.card.art !== 'harbor';
    const p = motion ? cap((time - motion.start) / motion.duration) : 1;
    const sliding = motion?.kind === 'cross';
    const peeling = motion?.kind === 'peel';
    const piece = shape(ids, rotation);
    const active = phase === 'place' && (!motion || motion.kind === 'rotate') && !game.blocked;
    const ready = active && !!game.path;
    ctx.clearRect(0, 0, width, height);
    for (const [i, pool] of gaps.entries()) {
      if (close && i !== step) continue;
      if (!still) for (let n = 0; n < 4; n++) ripple(ctx, pool, t, n);
      if (i === step + 1 && phase === 'peel') {
        ctx.globalAlpha = .7;
        slots(ctx, pool, game.card.gaps[i], null, [], t);
        ctx.globalAlpha = 1;
      } else if (i > step) numbered(ctx, pool, i);
      if (i >= step && phase !== 'won') {
        if (i === step && active) slots(ctx, pool, game.gap, hint, ids, t);
        pin(ctx, pool.start, i === step && ready);
        pin(ctx, pool.end, i === step && ready);
      }
      const scrap = state.scraps[i];
      if (scrap) {
        ctx.globalAlpha = .76;
        this.print(ctx, [scrap.id], scrap.rotation, pool.x + scrap.x + .5, pool.y + scrap.y + .5, starred);
        ctx.globalAlpha = 1;
      }
    }
    let pos = islands[step];
    let reverse = g.reverse;
    if (sliding) {
      pos = along(itinerary(board, state, motion.path), p);
    } else if (phase === 'peel' || phase === 'won') {
      pos = islands[step + 1];
      reverse = gaps[step + 1]?.reverse ?? reverse;
    }
    const [x, y] = parked ? rests[step] : center(g, state, piece);
    if (peeling) {
      const gone = game.state.scraps[step];
      this.print(ctx, [gone.id], rotation, g.x + gone.x + .5, g.y + gone.y + .5, starred);
      const next = shape(game.state.ids, rotation);
      const cells = place(ids, state).filter(c => c.id !== gone.id);
      const sx = g.x + Math.min(...cells.map(c => c.x)) + next.width / 2;
      const sy = g.y + Math.min(...cells.map(c => c.y)) + next.height / 2;
      const [tx, ty] = between([sx, sy], rests[step + 1], smooth(p));
      const lift = Math.sin(p * PI);
      const high = ty - lift * 1.63;
      if (p < .45) fibres(ctx, g, state, tx - sx, high - sy, p);
      this.print(ctx, game.state.ids, rotation, tx, high, starred, lift + p * .6,
        lift * .26 - p * .1, 1 + .13 * lift);
    } else if (ids.length) {
      const free = parked || drag;
      const where = drag?.point ?? [x, y];
      const floating = free ? .68 + Math.sin(t * 2.8) * .12 : active ? .26 : 0;
      if (active && !parked) {
        ctx.lineWidth = .1;
        ctx.strokeStyle = ready ? '#7bf2ad' : '#b82210';
        for (const c of game.cells) ctx.strokeRect(g.x + c.x, g.y + c.y, 1, 1);
      } else if (active && !drag && step === 0 && !close) {
        arrow(ctx, rests[step], g);
      }
      const pop = motion?.kind === 'stick' ? .08 * Math.sin(p * PI) : 0;
      const spin = motion?.kind === 'rotate' ? -motion.dir * PI / 2 * (1 - smooth(p)) : 0;
      this.print(ctx, ids, rotation, ...where, starred, floating, (free ? -.095 : 0) + spin, 1 - pop);
      if (phase === 'peel') {
        const selected = piece.cells.find(c => c.id === state.selected);
        fold(ctx, selected, g.x + state.x + selected.x + .5, g.y + state.y + selected.y + .5,
          .3 + .12 * Math.sin(t * 5));
        if (hint?.id != null && hint.id !== state.selected) {
          const c = piece.cells.find(c => c.id === hint.id);
          circle(ctx, g.x + state.x + c.x + .5, g.y + state.y + c.y + .5, .24, '#fff8bfcc', '#774d10', .045);
        }
      }
    }
    snail(ctx, this.art, pos, reverse, t, sliding, portrait || close);
    if (phase === 'won') delivered(ctx, pos, motion?.kind === 'win' ? p : 1, close || portrait);
    if (!still) rain(ctx, board, t);
  }
}
