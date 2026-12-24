import { leapTime, warningTime } from './shuffle.js';
import { decorate, drawPaper, layout, shoppingList } from './kitchen.js';

const tau = Math.PI * 2;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => clamp(v) ** 2 * (3 - 2 * clamp(v));
const letters = 'ABCDEFGHIJKLMNOPRSTUXY';

// Position follows the simulation with a short, critically damped snap.
function follow(pos, axis, end, elapsed) {
  const speed = axis === 'x' ? 'vx' : 'vy';
  const delta = pos[axis] - end;
  const velocity = (pos[speed] + 36 * delta) * elapsed;
  const damping = Math.exp(-36 * elapsed);
  pos[axis] = end + (delta + velocity) * damping;
  pos[speed] = (pos[speed] - 36 * velocity) * damping;
}

function ring(ctx, x, y, radius, color, width, fraction = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, -tau / 4, (fraction - .25) * tau);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function rays(ctx, x, y, radius, progress, count, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = radius * .09 * (1 - progress);
  for (let i = 0; i < count; i++) {
    ctx.rotate(tau / count);
    const from = radius * (.82 + progress * .82);
    ctx.beginPath();
    ctx.moveTo(from, 0);
    ctx.lineTo(from + radius * (i % 2 ? .27 : .4) * (1 - progress), 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLetter(ctx, image, m, point, size, time, reduced, lifted, target, urgent) {
  const { x, y } = point;
  const energy = m.wobble;
  const wobble = reduced ? 0 : Math.sin(time * 24 + m.id) * energy;
  if (energy || target) {
    const color = target ? urgent ? '#dd341c' : '#ffb400' : '#ffefa1';
    const r = size * (.462 + Math.abs(wobble) * .018);
    ctx.lineCap = 'round';
    ring(ctx, x, y, r, '#fffde7ce', size * (target ? .075 : .027));
    ring(ctx, x, y, r, color, size * (target ? .049 : .034), clamp(energy));
    if (target) rays(ctx, x, y, size * .66, .08, 8, '#fffad2');
  }
  const variant = (m.id + m.letter.charCodeAt(0)) % 2;
  const slot = letters.indexOf(m.letter) + variant * letters.length;
  const scale = size * (lifted ? 1.23 : 1.095);
  ctx.save();
  ctx.translate(x + wobble * size * .04, y - (lifted ? size * .055 : 0));
  ctx.rotate((m.word ? 0 : Math.sin(m.id * 3.78 + .8) * .135) + wobble * .173);
  ctx.drawImage(image, slot % 8 * 224, Math.floor(slot / 8) * 224, 224, 224,
    -scale / 2, -scale / 2, scale, scale);
  ctx.restore();
}

function drawCursor(ctx, { x, y }, size, active) {
  ctx.beginPath();
  ctx.roundRect(x - size * .49, y - size * .49, size * .98, size * .98, size * .19);
  ctx.lineWidth = Math.max(3, size * .082);
  ctx.strokeStyle = '#fffbec';
  ctx.stroke();
  ctx.strokeStyle = active ? '#b92310' : '#045a54';
  ctx.lineWidth *= .55;
  ctx.stroke();
}

function guide(ctx, frame, game) {
  const hint = [{ x: 2, y: 1 }, { x: 1, y: 1 }, { x: 4, y: 1 }][game.index];
  const { x, y } = frame.point(hint);
  const s = frame.size;
  ctx.save();
  ctx.translate(x, y - frame.dy * .71);
  ctx.scale(s, s);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, .14);
  ctx.lineTo(0, -.17);
  ctx.moveTo(-.15, -.02);
  ctx.lineTo(0, -.17);
  ctx.lineTo(.15, -.02);
  ctx.lineWidth = .112;
  ctx.strokeStyle = '#fff4cb';
  ctx.stroke();
  ctx.lineWidth = .064;
  ctx.strokeStyle = '#16615c';
  ctx.stroke();
  ctx.restore();
}

export class Board {
  constructor(canvas, still, cat, art, drawCat) {
    this.ctx = canvas.getContext('2d');
    this.still = still.getContext('2d');
    this.cat = cat.getContext('2d');
    this.art = art;
    this.drawCat = drawCat;
  }

  reset(game) {
    this.game = game;
    this.time = 0;
    this.hit = -10;
    this.landed = -10;
    this.contact = null;
    this.effects = [];
    this.paper = shoppingList(this.art, game);
    this.positions = new Map(game.magnets.map(m => [m, { x: m.x, y: m.y, vx: 0, vy: 0 }]));
    this.resize();
  }

  resize() {
    const { width, height } = this.still.canvas.getBoundingClientRect();
    this.frame = layout(width, height);
    for (const ctx of [this.still, this.ctx]) {
      const limit = ctx === this.still ? 2400 : 1800;
      const ratio = Math.min(2, devicePixelRatio, limit / Math.max(width, height));
      ctx.canvas.width = Math.round(width * ratio);
      ctx.canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    // Give the animated cat its own small backing store. A blink shouldn't
    // invalidate a whole fridge worth of enamel, paper shadows and letters.
    const unit = this.frame.cat.height;
    const scale = Math.min(2, devicePixelRatio, 430 / unit);
    const cat = this.cat.canvas;
    cat.width = Math.ceil(2 * unit * scale);
    cat.height = Math.ceil(1.3 * unit * scale);
    cat.style.width = 2 * unit + 'px';
    cat.style.height = 1.3 * unit + 'px';
    this.cat.setTransform(scale, 0, 0, scale, 0, 0);
    this.paperDirty = this.dirty = true;
    this.transform = '';
    this.idlePose = null;
  }

  react(event, info) {
    this.dirty = true;
    if (event === 'check' || (event === 'strike' && info.hit)) {
      this.paper = shoppingList(this.art, this.game);
      this.paperDirty = true;
    }
    if (event === 'strike') {
      this.landed = this.time;
      this.contact = info.contact;
      if (info.hit) this.hit = this.time;
      if (info.slam) this.effect('slam', info.slam);
    }
    if (event === 'check' || event === 'pack') {
      for (const m of info.line) this.effect(event, m);
    }
    if (event === 'slide' || event === 'bump') {
      for (const m of info.moving) {
        const pos = this.positions.get(m);
        pos.vx += info.dx * 11 * info.energy;
        pos.vy += info.dy * 11 * info.energy;
      }
    }
  }

  effect(type, m) {
    this.effects.push({ type, start: this.time, m: { ...m } });
  }

  drawEffects(ctx, reduced) {
    const { size, note, point } = this.frame;
    this.effects = this.effects.filter(e => this.time - e.start < .58);
    if (reduced) return;
    for (const { type, start, m } of this.effects) {
      const u = (this.time - start) / .58;
      let { x, y } = point(m);
      if (type === 'check') {
        rays(ctx, x, y, size * .54, u, 9, '#ffffc9');
      } else {
        x += (note.x - x) * smooth(u);
        y += (note.y + note.width * .54 - y) * smooth(u) - Math.sin(u * Math.PI) * size * .7;
        ctx.save();
        ctx.globalAlpha = (1 - u) * .84;
        drawLetter(ctx, this.art.alphabet, { ...m, wobble: 0 }, { x, y }, size * (1 - u * .45), 0);
        ctx.restore();
      }
    }
  }

  drawCatPose(reduced) {
    const { time, game, frame } = this;
    const ctx = this.cat;
    const { cat, note, point, w, portrait } = frame;
    const age = time - this.landed;
    const alert = game.phase === 'playing' ? clamp(1 - (game.remaining - leapTime) / warningTime) : 0;
    const target = game.finished ? null : game.target;
    const paper = { x: note.x - note.width * .34, y: note.y + note.width * 1.14 };
    const watching = target ? point(target) : game.phase === 'ready' ? point({ x: 2, y: 1 }) : paper;
    const aim = game.leap ? watching : this.contact ? point(this.contact) : paper;
    const lunge = game.leap ? smooth((1 - game.remaining / leapTime) * 1.09) : 1 - smooth((age - .09) / .45);
    const travel = reduced ? 0 : lunge;
    // Turn on the counter, not halfway through the leap across a phone.
    const mirror = portrait && aim.x > w * .65 && travel > .02 ? -1 : 1;
    const height = cat.height * (1 - travel * .07);
    const reach = Math.max(.34, Math.min(.78, (cat.y - aim.y) / height));
    const x = cat.x + (aim.x + mirror * height * .76 - cat.x) * travel;
    const y = cat.y + (aim.y + height * reach - cat.y) * travel -
      Math.sin(travel * Math.PI) * height * .28;
    const gaze = lunge > .45 ? aim : watching;
    const idle = this.idlePose;
    if (!alert && !lunge && idle && gaze.x === idle.x && gaze.y === idle.y &&
        reduced === idle.reduced && (reduced || time - idle.time < .032)) return { aim, alert };
    this.idlePose = alert || lunge ? null : { ...gaze, reduced, time };
    const vx = gaze.x - x, vy = gaze.y - y + height * .59;
    const length = Math.max(1, Math.hypot(vx, vy));
    const transform = 'translate(' + (x - cat.height) + 'px,' + (y - cat.height * 1.2) + 'px)';
    if (transform !== this.transform) {
      ctx.canvas.style.transform = transform;
      this.transform = transform;
    }
    ctx.clearRect(0, 0, 2 * cat.height + 1, 1.3 * cat.height + 1);
    ctx.save();
    ctx.translate(cat.height, cat.height * 1.2);
    ctx.scale(mirror, 1);
    this.drawCat(ctx, {
      x: 0, y: 0, height, lookX: mirror * vx / length, lookY: vy / length,
      alert, reach, swat: reduced ? (lunge > .66 ? 1 : 0) : lunge,
      time, reduced,
    });
    ctx.restore();
    return { aim, alert };
  }

  render(elapsed, { cursor, selected, drag, hover, reduced }) {
    const { game, frame, ctx } = this;
    const { w, h, size, point, note } = frame;
    this.time += elapsed;
    const { aim, alert } = this.drawCatPose(reduced);
    const target = game.finished ? null : game.target;
    const active = drag?.m || selected;
    const age = this.time - this.landed;
    const hitAge = this.time - this.hit;
    const slipping = !reduced && hitAge < 1;
    if (this.paperDirty || slipping !== this.slipping) {
      decorate(this.still, this.art, frame, game);
      if (!slipping) drawPaper(this.still, this.art, frame, game, this.paper, hitAge, true);
      this.slipping = slipping;
      this.paperDirty = false;
      this.dirty = true;
    }
    const redraw = !!(cursor || active || target || this.effects.length || age < .6 || alert || slipping);
    if (!redraw && !this.dirty && hover === this.hover) return;
    this.dirty = redraw;
    this.hover = hover;
    ctx.clearRect(0, 0, w, h);
    if (slipping) drawPaper(ctx, this.art, frame, game, this.paper, hitAge, false);
    if (alert > .3 && !target) {
      ring(ctx, note.x, note.y, note.width * .162, '#fffae3', size * .05);
      ring(ctx, note.x, note.y, note.width * .162, '#dc3318', size * .034, alert);
    }
    for (const m of game.magnets) {
      const p = this.positions.get(m);
      const offset = drag?.m === m && !reduced;
      if (reduced) { p.x = m.x; p.y = m.y; p.vx = p.vy = 0; }
      else {
        follow(p, 'x', m.x + (offset ? drag.ox : 0), elapsed);
        follow(p, 'y', m.y + (offset ? drag.oy : 0), elapsed);
      }
      if (m.word) {
        const { x, y } = point(p);
        ctx.fillStyle = '#ffffdc7a';
        ctx.beginPath();
        ctx.roundRect(x - frame.dx * .49, y - size * .47, frame.dx * .98, size * .98, size * .16);
        ctx.fill();
        ctx.fillStyle = '#0e7d56';
        ctx.fillRect(x - frame.dx * .51, y + size * .45, frame.dx * 1.02, size * .047);
      }
    }
    if (cursor) drawCursor(ctx, point(selected || cursor), size, !!selected);
    if (game.phase === 'ready' && !cursor && !drag) guide(ctx, frame, game);
    const draw = m => drawLetter(ctx, this.art.alphabet, m, point(this.positions.get(m)), size,
      this.time, reduced, m === active || m === hover, m === target, game.remaining < warningTime);
    for (const m of game.magnets) if (m !== active) draw(m);
    if (active && game.magnets.includes(active)) draw(active);
    this.drawEffects(ctx, reduced);
    if (age < .4) rays(ctx, aim.x, aim.y, size * .69, reduced ? .2 : age / .4, 11, '#fff3a4');
  }
}
