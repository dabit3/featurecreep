import { clamp, radius } from './dryer.js';

const tau = Math.PI * 2;
const drawingSize = radius * 2;
const art = ['hoodie', 'jeans', 'scarf', 'towel', 'tee', 'mint', 'pink', 'sock', 'sock-joy', 'sock-pressed'];
const red = '#ec3022', cream = '#fff4d6', ink = '#081d2d';

// Bake the soft contact shadows once, not on every tumble.
async function cutout(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url);
  await image.decode();
  const tile = document.createElement('canvas');
  tile.width = tile.height = 368;
  const ctx = tile.getContext('2d');
  const ratio = 300 / Math.max(image.width, image.height);
  const w = image.width * ratio, h = image.height * ratio;
  ctx.shadowColor = '#110917d9';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = -6;
  ctx.shadowOffsetY = 12;
  ctx.drawImage(image, (368 - w) / 2, (368 - h) / 2, w, h);
  return [name, tile];
}

export async function makePorthole(canvas, drum) {
  const sprites = Object.fromEntries(await Promise.all(art.map(cutout)));
  await drum.decode();
  const ctx = canvas.getContext('2d');
  const sparks = [];
  const labels = [];
  let tick = 0;

  function resize() {
    const size = clamp(Math.round(canvas.clientWidth * devicePixelRatio), 600, 1240);
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx.setTransform(size / drawingSize, 0, 0, size / drawingSize, size / 2, size / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = ctx.lineCap = 'round';
  }

  function sprite(name, p, size, tilt, flip = false, stretch = 1) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(tilt);
    ctx.scale((flip ? -1 : 1) / stretch, stretch);
    const width = size * 368 / 300;
    ctx.drawImage(sprites[name], -width / 2, -width / 2, width, width);
    ctx.restore();
  }

  function disc(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ring(x, y, r, color, width = 2) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function halo(x, y, r, color) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'transparent');
    disc(x, y, r, glow);
  }

  function bolt(x, y, endX, endY, seed, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 1; i < 8; i++) {
      const phase = i * 5.1 + seed * 3.2 + Math.floor(tick * 13) * 7;
      ctx.lineTo(x + i * (endX - x) / 8 + Math.sin(phase) * 7,
        y + i * (endY - y) / 8 + Math.cos(phase * 1.71) * 8);
    }
    ctx.lineTo(endX, endY);
    for (const [weight, color] of [[14, '#006aff57'], [6, '#008dff'], [3.7, '#4deaff'], [1.8, '#efffff']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight * width;
      ctx.stroke();
    }
  }

  function crackle(s, heavy) {
    halo(s.x, s.y, 109, '#0089fff7');
    for (let i = 0; i < 5; i++) {
      const dir = s.angle + (i - 2) * .89 + Math.sin(i * 3.9 + Math.floor(tick * 11)) * .26;
      const d = i === 2 ? 62 : 76 + Math.cos(i * 3 + tick * 11) * 18;
      const x = s.x + Math.cos(dir) * d, y = s.y + Math.sin(dir) * d;
      bolt(s.x + Math.cos(dir) * 24, s.y + Math.sin(dir) * 24, x, y, i, heavy ? .59 : .92);
      halo(x, y, 16, '#1bb7ff');
      disc(x, y, 2.4, '#e5ffff');
    }
  }

  function heart(x, y, buried) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(-8, 14);
    ctx.arc(0, -6, 24, 1.95, tau + 1.19);
    ctx.lineTo(0, 26);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#633920';
    ctx.fillStyle = buried ? '#ffd044' : cream;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-30, -11, -8, -25, 0, -12);
    ctx.bezierCurveTo(8, -25, 30, -11, 0, 7);
    ctx.fillStyle = red;
    ctx.fill();
    ctx.restore();
  }

  function marker(mate) {
    const { x, y, buried } = mate;
    if (buried) {
      const pulse = (tick * 1.2) % 1;
      ctx.globalAlpha = 1 - pulse;
      ring(x, y, 42 + pulse * 39, '#ffe579', 4);
      ctx.globalAlpha = 1;
      ring(x, y, 47, '#331c19', 8);
      ctx.setLineDash([11, 6]);
      ring(x, y, 47, '#ffe44f', 5);
      ctx.setLineDash([]);
      for (let i = 0; i < 8; i++) {
        const a = tick + i * 2.4;
        disc(x + Math.sin(a) * 50, y + Math.cos(a) * 54, i % 2 ? 3 : 2, cream);
      }
    }
    heart(x, y - 72 - 4 * Math.sin(tick * 4), buried);
  }

  function words(value, x, y, size, color) {
    ctx.font = '850 ' + size + 'px ClingText, sans-serif';
    ctx.strokeStyle = ink;
    ctx.lineWidth = size * .22;
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function path(game) {
    const { aim, sock, mate } = game;
    if (aim !== null && sock.grip) {
      const x = Math.cos(aim) * 247, y = Math.sin(aim) * 247;
      ring(x, y, 19, '#00135f7a', 6);
      ring(x, y, 19, '#9cffff', 3);
      disc(x, y, 4, '#fff');
    }
    if (!sock.grip || sock.y > -68 || game.phase !== 'playing') return;
    const aligned = game.linedUp;
    const end = aligned ? mate.y - 64 : Math.sqrt(61000 - Math.min(61000, sock.x ** 2));
    ctx.fillStyle = aligned ? '#ffef93' : '#e1feff8f';
    for (let y = sock.y + 67 + (tick * 64 % 21); y < end; y += 21) {
      const x = aligned ? sock.x + (mate.x - sock.x) * (y - sock.y) / (mate.y - sock.y) : sock.x;
      disc(x, y, aligned ? 3.3 : 2.1, ctx.fillStyle);
    }
  }

  function hero(game) {
    const { sock: s, weight, phase, burst } = game;
    const heavy = weight >= 70;
    if (s.grip) crackle(s, heavy);
    else if (burst) {
      halo(s.x, s.y, 103, '#88eaffc2');
      for (let i = -1; i <= 1; i++) bolt(s.x + i * 31, s.y - 29, s.x + i * 40, s.y - 103 + 23 * i, i, .69);
    }
    const tilt = s.grip ? Math.cos(s.angle) * .43 + .095 * s.speed : s.vx / 490;
    const center = s.grip ? { x: s.x * .96, y: s.y * .96 } : s;
    sprite(heavy ? 'sock-pressed' : 'sock', center, 114, tilt, s.x > 0, s.grip ? 1 : 1.07);
    if (phase === 'ready' || (game.time < 2.35 && s.grip)) {
      const y = s.y < -155 ? s.y + 81 : s.y - 81;
      const edge = Math.sqrt(265 ** 2 - y ** 2) - 33;
      const x = clamp(s.x, -edge, edge);
      ctx.beginPath();
      ctx.roundRect(x - 34, y - 17, 68, 34, 10);
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.strokeStyle = '#7ee9ff';
      ctx.lineWidth = 2;
      ctx.stroke();
      words('YOU', x, y + 1, 23, '#ebffff');
    }
  }

  function celebrate(game, reduced) {
    const t = reduced ? 1 : clamp((1.2 - game.celebrate) / .46, 0, 1);
    const f = 1 - (1 - t) ** 3;
    ctx.fillStyle = 'rgba(12,23,38,' + .55 * f + ')';
    ctx.fillRect(-300, -300, drawingSize, drawingSize);
    halo(0, 0, 202, '#ffb32aee');
    for (const [index, p] of [game.sock, game.mate].entries()) {
      const sign = index ? 1 : -1;
      const x = p.x * (1 - f) + sign * 62 * f, y = p.y * (1 - f);
      sprite('sock-joy', { x, y }, 108 + 41 * f, sign * .17, !!index);
    }
    heart(0, -103, false);
    words('Pair ' + game.pairs + ' of 3!', 0, 124, 44, '#ffec9c');
  }

  function event(name, game, reduced) {
    if (['cycle', 'start'].includes(name)) {
      sparks.length = labels.length = 0;
      return;
    }
    if (reduced || !['match', 'slip', 'cling', 'land', 'shake', 'scatter'].includes(name)) return;
    const { x, y } = game.sock;
    const count = name === 'shake' || name === 'match' ? 42 : 12;
    const gold = name === 'match' || name === 'slip';
    for (let i = 0; i < count; i++) {
      const a = i * tau / count, speed = 113 + Math.random() * 310;
      sparks.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 96,
        life: .32 + Math.random() * .41, color: gold ? '#ffd551' : '#4eefff',
      });
    }
    if (name === 'cling' || name === 'slip') {
      const left = x * .49, top = y * .46;
      for (const p of labels) {
        if (Math.abs(p.x - left) < 78 && Math.abs(p.y - top) < 34) p.life = 0;
      }
      labels.push({
        x: left, y: top, life: .78,
        text: name === 'cling' ? '+' + game.attached.at(-1).mass + '%' : 'Slip!',
      });
    }
  }

  function effects(dt) {
    for (const p of sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 460 * dt;
      p.life -= dt;
      ctx.globalAlpha = clamp(p.life * 4, 0, 1);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * .035, p.y - p.vy * .035);
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.color;
      ctx.stroke();
      disc(p.x, p.y, 2.1, '#fff');
    }
    for (const p of labels) {
      p.life -= dt;
      p.y -= dt * 76;
      ctx.globalAlpha = clamp(p.life * 4, 0, 1);
      words(p.text, p.x, p.y, 28, '#fff4a7');
    }
    ctx.globalAlpha = 1;
    for (const list of [labels, sparks]) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].life <= 0) list.splice(i, 1);
    }
  }

  function draw(game, dt, reduced) {
    tick = reduced ? 0 : tick + dt;
    drum.style.transform = 'rotate(' + game.rotation + 'rad)';
    ctx.clearRect(-300, -300, drawingSize, drawingSize);
    if (!reduced) {
      for (let i = 0; i < 35; i++) {
        const a = i * 2.4 + tick * .26;
        disc(Math.cos(a) * (145 + i * 3), Math.sin(a) * (100 + i * 5), 1 + i % 3 * .38, '#ffebaf99');
      }
    }
    const { mate, pile, attached, phase } = game;
    const paired = phase === 'paired' || phase === 'won';
    const drawMate = () => {
      halo(mate.x, mate.y, 94, '#ffd965e6');
      sprite('sock', mate, 104, mate.tilt, true);
    };
    if (!paired && mate.buried) drawMate();
    for (const p of pile) if (!p.stuck) sprite(p.sprite, p, p.size, p.tilt);
    if (!paired && !mate.buried) drawMate();
    if (!paired) path(game);
    for (let i = attached.length - 1; i >= 0; i--) {
      const p = attached[i], leader = attached[i - 1] || game.sock;
      sprite(p.sprite, p, p.size * .94, p.tilt);
      const offset = i % 2 ? 31 : -31;
      bolt(p.x + offset, p.y, leader.x + offset, leader.y, i, .77);
    }
    if (paired) celebrate(game, reduced);
    else {
      marker(mate);
      hero(game);
    }
    if (reduced) sparks.length = labels.length = 0;
    else effects(dt);
  }

  return { draw, event, resize };
}
