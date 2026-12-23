import { foot, pose, reach, sector, stride, tip } from './physics.js';

export const gems = ['#a42933', '#227154', '#275b91', '#884184', '#9c520f', '#117176'];
export const art = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const tau = 2 * Math.PI;
const flames = {
  table: [[.13, .23], [.21, .32], [.87, .15], [.92, .29]],
  spread: [[.052, .23], [.11, .18], [.135, .3], [.83, .2], [.88, .25], [.905, .16], [.952, .12]],
  feast: [[.74, .35], [.776, .25], [.94, .46], [.98, .39]],
  portrait: [[.08, .49], [.82, .53], [.88, .43], [.94, .37]],
  'portrait-spread': [[.15, .39], [.235, .54], [.62, .38], [.78, .46], [.93, .45]],
  'portrait-feast': [[.31, .34], [.38, .38], [.66, .46], [.71, .43], [.99, .43]],
};

export async function loadPieces() {
  const pieces = {};
  await Promise.all(['valencia', 'clove', 'ring-back', 'ring-front', 'glazed', 'crumb', 'saucer'].map(async name => {
    const image = new Image();
    image.src = art(name);
    await image.decode();
    pieces[name] = image;
  }));
  return pieces;
}

function oval(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, tau);
  ctx.fill();
}

function shadow(ctx, x, y, w, h, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(46, 15, 2, ' + opacity + ')');
  shade.addColorStop(1, '#3c180000');
  oval(ctx, 0, 0, 1, 1, shade);
  ctx.restore();
}

function glint(ctx, x, y, size, angle = 0) {
  if (size <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.fillStyle = '#fffbd4';
  ctx.beginPath();
  ctx.moveTo(0, -1);
  for (let n = 0; n < 4; n++) {
    ctx.quadraticCurveTo(0, 0, 1, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function number(ctx, x, y, radius, index, active) {
  if (active) {
    oval(ctx, x, y, radius + 4, radius + 4, '#fff9bd');
    oval(ctx, x, y, radius + 2, radius + 2, '#643311');
  }
  oval(ctx, x, y + 1, radius + 1, radius + 1, '#47160ad9');
  oval(ctx, x, y, radius, radius, '#ffdda3');
  oval(ctx, x, y, radius - 1.5, radius - 1.5, gems[index]);
  ctx.font = '700 ' + radius * 1.48 + 'px "Afacad Flux", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8e3';
  ctx.fillText(index + 1, x, y);
}

function fruit(ctx, pieces, game, body, r) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.save();
  ctx.rotate(body.angle);
  ctx.drawImage(pieces.valencia, -r, -r, 2 * r, 2 * r);
  ctx.restore();
  const light = ctx.createRadialGradient(-.44 * r, -.46 * r, .05 * r, 0, 0, r);
  light.addColorStop(0, '#fff7a82f');
  light.addColorStop(.52, '#ff991100');
  light.addColorStop(.9, '#91350732');
  light.addColorStop(1, '#54170666');
  oval(ctx, 0, 0, .99 * r, .99 * r, light);
  game.pins.forEach((pin, i) => {
    ctx.save();
    ctx.rotate(body.angle - (i + 1) * sector + Math.PI);
    oval(ctx, 0, -.953 * r, .093 * r, .045 * r, '#67240990');
    const height = (reach[pin] - .93) * r;
    const width = .32 * r;
    const spice = pieces.clove;
    ctx.drawImage(spice, 0, 0, spice.width, height * spice.width / width,
      -width / 2, -reach[pin] * r, width, height);
    ctx.restore();
  });
  if (game.phase === 'ready') {
    const size = clamp(8.5, r * .136, 19);
    game.pins.forEach((_, i) => {
      const p = tip(body, i, .716);
      number(ctx, (p.x - body.x) * r, (body.y - p.y) * r, size, i, i === game.selected);
    });
  }
  ctx.restore();
}

function decoration(ctx, x, ground, r, time, step) {
  // Seed the scatter by location so each crystal stays put as the camera follows.
  for (let i = 1; i <= 10; i++) {
    const seed = step * 11 + i;
    const sx = x + Math.sin(seed * 52.79) * .7 * r;
    const sy = ground - (.43 + Math.cos(seed * 7.37) * .59) * r;
    const s = (.007 + (seed % 4) * .004) * r;
    oval(ctx, sx + s, sy + s, s * 1.4, s, '#47150058');
    oval(ctx, sx, sy, s * 1.3, s, seed % 3 ? '#fff5cece' : '#854019e0');
    if (i === 2) glint(ctx, sx, sy, .063 * r * Math.sin(time * 2 + seed) ** 16);
  }
}

function ruler(ctx, game, body, origin, ground, r, w, h, fits) {
  const { finish, obstacles } = game.course;
  const space = h - ground;
  const y = ground + space * (fits ? .55 : .65);
  const gap = fits ? stride * r : (w - 42) / finish;
  const start = fits ? origin : 21;
  const radius = Math.min(clamp(8, space * .17, 16), gap * .4);
  const guide = game.guide?.hit.obstacle.step;
  ctx.save();
  ctx.lineWidth = Math.max(1, radius * .12);
  ctx.setLineDash([radius * .32, radius * .35]);
  ctx.strokeStyle = '#622c10b3';
  ctx.beginPath();
  ctx.moveTo(start, y);
  ctx.lineTo(start + gap * finish, y);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let step = 0; step <= finish; step++) {
    const x = start + step * gap;
    const active = game.phase !== 'ready' && step === body.pivot;
    if (step === guide || active) {
      oval(ctx, x, y, radius + 4, radius + 4, '#fff5bb');
      if (step === guide) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#8f210d';
        ctx.beginPath();
        ctx.moveTo(x, y - radius - 3);
        ctx.lineTo(x, ground + 3);
        ctx.stroke();
      }
    }
    if (!fits) {
      const obstacle = obstacles.find(o => o.step === step);
      if (obstacle) {
        const top = y - radius - 7;
        if (obstacle.kind === 'ring') {
          oval(ctx, x, top, 4.2, 5.4, '#4c3831');
          oval(ctx, x, top, 3, 4.6, '#fff4df');
          oval(ctx, x, top, 1.6, 3.5, '#694930');
        } else {
          oval(ctx, x, top + 2, 5, 2.8, '#76300f');
          oval(ctx, x, top - 1, 2.6, 2.5, '#87330d');
        }
      }
    }
    if (!step) {
      oval(ctx, x, y, radius * .36, radius * .36, '#65270e');
    } else if (step === finish) {
      oval(ctx, x, y, radius, radius, '#622614');
      glint(ctx, x, y, radius * .92);
    } else {
      const i = foot(step);
      if (step === guide || active) number(ctx, x, y, radius, i, false);
      else {
        oval(ctx, x, y, radius, radius, '#fbd9a691');
        ctx.fillStyle = '#522408';
        ctx.font = '700 ' + (radius * 1.48) + 'px "Afacad Flux", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i + 1, x, y);
      }
    }
  }
  ctx.restore();
}

function contactMark(ctx, game, x, y, r, reduced) {
  const { hit } = game.guide;
  const { kind } = hit.obstacle;
  const burst = !reduced && game.phase === 'caught';
  ctx.save();
  if (game.phase === 'ready') {
    const p = pose(game.pins, hit.beat);
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff4c5e3';
    ctx.beginPath();
    ctx.arc(x + (p.x - hit.obstacle.step * stride) * r, y + (hit.obstacle.height - p.y) * r, r, 0, tau);
    ctx.stroke();
  }
  oval(ctx, x, y, 8, 8, '#802108');
  oval(ctx, x, y, 5, 5, '#fff5d4');
  if (burst) {
    const t = Math.min(1, game.age * 1.6);
    for (let i = 0; i < 13; i++) {
      const dx = x + Math.cos(4 * i) * t * r;
      const dy = y - r * (t * (2.5 + Math.sin(i * 15)) - 2.4 * t * t);
      const size = (1 - t) * r;
      if (kind === 'ring') glint(ctx, dx, dy, .16 * size, i);
      else oval(ctx, dx, dy, .05 * size, .036 * size, i % 2 ? '#efbd72' : '#8c4117');
    }
  }
  ctx.restore();
}

export class Diorama {
  constructor(canvas, pieces) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pieces = pieces;
    this.table = canvas.parentElement;
  }

  measure(course) {
    const { width, height, top } = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = width;
    this.height = height;
    const portrait = width < height * 1.18;
    const backdrop = course.scene === 'table' ? 'portrait' : 'portrait-' + course.scene;
    const scene = portrait ? backdrop : course.scene;
    this.table.style.backgroundImage = 'url("' + art(scene) + '")';
    this.flames = flames[scene];
    const ceiling = this.table.querySelector('button').getBoundingClientRect().bottom - top;
    this.ground = height - clamp(32, height * .155, 125);
    const room = (this.ground - ceiling - 6) / 3.16;
    this.r = Math.max(22, Math.min(width / (portrait ? 5.84 : 13.42), room));
  }

  draw(game, time, reduced) {
    const { ctx, pieces, width: w, height: h, r, ground } = this;
    const { obstacles, finish } = game.course;
    const body = pose(game.pins, game.beat);
    const distance = finish * stride * r;
    const fits = distance + 3.76 * r <= w;
    const margin = 1.88 * r;
    const offset = clamp(0, body.x * r - (w * .36 - margin), distance + 2 * margin - w);
    const origin = fits ? (w - distance) / 2 : margin - offset;
    const cx = origin + body.x * r;
    const cy = ground - body.y * r;
    const end = origin + distance;
    const wobble = reduced || game.phase !== 'caught' ? 0 : Math.sin(game.age * 34) * .09 * Math.exp(-6 * game.age);
    this.center = { x: cx + wobble * r, y: cy, angle: body.angle + wobble };
    ctx.clearRect(0, 0, w, h);
    if (!reduced) {
      this.flames.forEach(([x, y], i) => {
        const size = h * (.11 + .017 * Math.sin(time * 6 + i) + .008 * Math.cos(time * 11 - i));
        const light = ctx.createRadialGradient(w * x, h * y, 0, w * x, h * y, size);
        light.addColorStop(0, '#ffca5240');
        light.addColorStop(1, '#ffb63100');
        oval(ctx, w * x, h * y, size, size, light);
      });
    }
    for (let step = 0; step <= finish; step++) {
      const x = origin + step * stride * r;
      if (x > -r && x < w + r) decoration(ctx, x, ground, r, reduced ? 0 : time, step);
    }
    shadow(ctx, end + .09 * r, ground + .09 * r, 1.83 * r, .33 * r, .61);
    shadow(ctx, end, ground + .09 * r, 1.34 * r, .24 * r, .74);
    ctx.drawImage(pieces.saucer, end - 1.47 * r, ground - .435 * r, 2.94 * r, .785 * r);
    if (!reduced) glint(ctx, end - 1.13 * r, ground - .25 * r, .14 * r * Math.sin(time * 1.7) ** 12);
    const rings = [];
    for (const obstacle of obstacles) {
      const x = origin + obstacle.step * stride * r;
      if (x < -2 * r || x > w + 2 * r) continue;
      if (obstacle.kind === 'ring') {
        const scale = obstacle.height * r / 804;
        const bounds = [x - 320 * scale, ground - 847 * scale, 640 * scale, 864 * scale];
        shadow(ctx, x + .15 * r, ground + .04 * r, 1.34 * r, .24 * r, .64);
        shadow(ctx, x, ground, .86 * r, .115 * r, .83);
        ctx.drawImage(pieces['ring-back'], ...bounds);
        rings.push(bounds);
      } else {
        const image = obstacle.glazed ? pieces.glazed : pieces.crumb;
        const height = (obstacle.height + .058) * r;
        const width = height * image.width / image.height;
        shadow(ctx, x + .05 * r, ground + .036 * r, width * .71, .12 * r, .8);
        ctx.drawImage(image, x - width / 2, ground - obstacle.height * r, width, height);
      }
    }
    shadow(ctx, cx + .18 * r, ground, 1.48 * r, .31 * r, .62);
    shadow(ctx, cx, ground, .85 * r, .15 * r, 1.34 - .55 * body.y);
    const base = tip(body, foot(body.pivot), reach[game.pins[foot(body.pivot)]]);
    shadow(ctx, origin + base.x * r, ground, .26 * r, .072 * r, .95);
    fruit(ctx, pieces, game, this.center, r);
    for (const bounds of rings) ctx.drawImage(pieces['ring-front'], ...bounds);
    ruler(ctx, game, body, origin, ground, r, w, h, fits);
    if (game.guide) {
      const { step, height } = game.guide.hit.obstacle;
      contactMark(ctx, game, origin + step * stride * r, ground - height * r, r, reduced);
    }
    if (game.phase === 'won' && !reduced) {
      for (let i = 1; i <= 23; i++) {
        const t = (game.age * .62 + i * .42) % 1;
        const x = cx + Math.cos(i * 19) * r * (1.25 + t);
        glint(ctx, x, ground - r * (.25 + t * 3.3), r * .14 * Math.sin(t * Math.PI), t);
      }
    }
  }

  handle(x, y, pins) {
    const dx = x - this.center.x, dy = y - this.center.y;
    const i = (Math.round((Math.atan2(dx, dy) + this.center.angle) / sector) + 5) % 6;
    const angle = (i + 1) * sector - this.center.angle;
    const ux = Math.sin(angle), uy = Math.cos(angle);
    const along = dx * ux + dy * uy;
    const across = Math.abs(dx * uy - dy * ux);
    const tolerance = Math.max(17, this.r * .27);
    if (along < .4 * this.r || along > reach[pins[i]] * this.r + tolerance || across > tolerance) return null;
    return { i, ux, uy, step: Math.max(14, .19 * this.r) };
  }
}
