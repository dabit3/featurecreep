import { at, base, bends, gaps, rim } from './straw.js';

const tau = Math.PI * 2;
const clamp = n => Math.min(1, Math.max(0, n));
const wave = Math.sin;
const pearl = '#fffdf0';
const teal = '#004f56';
const red = '#b81b2e';

function circle(c, x, y, r, fill) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
}

function star(c, x, y, r) {
  if (r < 1) return;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(.08 * r, -.08 * r, r, 0);
    c.rotate(Math.PI / 2);
  }
  c.fillStyle = 'white';
  c.fill();
  c.restore();
}

function bubbleArt() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 200;
  const c = canvas.getContext('2d');
  c.translate(100, 100);
  const film = c.createRadialGradient(0, 0, 0, 0, 0, 98);
  for (const [p, color] of [[0, '#e8fcff12'], [.64, '#91fffd38'], [.8, '#21cadb99'],
    [.91, '#a9fffa'], [.95, '#ffffff'], [.98, '#338995'], [1, '#145570']]) film.addColorStop(p, color);
  circle(c, 0, 0, 98, film);
  const halo = c.createLinearGradient(0, -94, 0, 94);
  for (const [p, color] of [[0, '#003857c9'], [.2, '#79eeff75'], [.57, '#e3fffa11'],
    [.85, '#41eac4a6'], [1, '#ffc7f7']]) halo.addColorStop(p, color);
  circle(c, 0, 0, 90, halo);
  c.lineCap = 'round';
  for (const [radius, start, end, width, ink] of [
    [86, 3.44, 4.9, 7, 'white'], [79, .4, 1.65, 6, '#fb87fd'], [83, .5, 1.3, 4, '#fff79a'],
    [89, 1.7, 2.56, 6, '#cafffc'], [94, 2.7, 3.2, 5, '#fffcfb'], [82, 5.2, 5.7, 4, '#b3cffd'],
  ]) {
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.beginPath();
    c.arc(0, 0, radius, start, end);
    c.stroke();
  }
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(-44, -53, 28, 13, -.64, 0, tau);
  c.fill();
  circle(c, -69, -21, 8, '#fff');
  circle(c, 43, 54, 7, '#fff');
  return canvas;
}

export async function loadArt() {
  const [cafe, straw, ice] = await Promise.all(['cafe', 'straw', 'ice'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return image;
  }));
  return { cafe, straw, ice, bubble: bubbleArt() };
}

function surface(canvas, density) {
  canvas.width = Math.round(canvas.clientWidth * density);
  canvas.height = Math.round(canvas.clientHeight * density);
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  return c;
}

// The camera and the transparent straw share a fixed projection. Only stretch
// the unfocused edges of the photograph, never the glass or the silicone.
function background(c, art, left, right, top, bottom) {
  const w = art.cafe.width, h = art.cafe.height;
  const edge = w / h * 500;
  const x = [-edge, -380, 380, edge];
  const dest = [Math.min(left, -edge), -380, 380, Math.max(right, edge)];
  const y = [0, 70, 900, 1000], rows = [Math.min(0, top), 70, 900, Math.max(1000, bottom)];
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      c.drawImage(art.cafe, (x[i] + edge) * h / 1000, y[j] * h / 1000,
        (x[i+1] - x[i]) * h / 1000, (y[j+1] - y[j]) * h / 1000,
        dest[i], rows[j], dest[i+1] - dest[i] + .6, rows[j+1] - rows[j] + .6);
    }
  }
  c.save();
  const density = c.getTransform().a;
  c.shadowOffsetY = 8 * density;
  c.shadowOffsetX = 5 * density;
  c.shadowColor = '#56200d3a';
  c.shadowBlur = 7 * density;
  c.drawImage(art.straw, -220, 0, 440, 800);
  c.restore();
}

export function painter(photo, canvas, art) {
  const c = canvas.getContext('2d');
  const drops = [];
  const sparkles = [[-216, 331], [132, 76], [92, 377], [-124, 453], [205, 800],
    [-207, 699], [152, 559], [-151, 209], [10, 567], [167, 423], [-62, 794], [27, 127]];
  let time = 0, scale = 1, clock = 0, stream = 0, transfer = 0, flash = 0, drip = 0;
  let splash = false;
  let source;

  function resize() {
    const density = Math.min(2, devicePixelRatio);
    const rect = canvas.getBoundingClientRect();
    scale = rect.height / 1000;
    const cx = rect.left + rect.width / 2;
    const bg = surface(photo, density);
    bg.setTransform(density * scale, 0, 0, density * scale, cx * density, rect.top * density);
    background(bg, art, -cx / scale, (photo.clientWidth - cx) / scale,
      -rect.top / scale, (photo.clientHeight - rect.top) / scale);
    surface(canvas, density);
    const factor = canvas.height / 1000;
    c.setTransform(factor, 0, 0, factor, canvas.width / 2, 0);
  }

  function gapAt(x, y) {
    const box = canvas.getBoundingClientRect();
    const px = (x - box.left - box.width / 2) / scale;
    const py = (y - box.top) / scale;
    return gaps.find(g => {
      const p = at(g.s);
      return Math.hypot(p.x - px, p.y + 29 - py) < Math.max(42, 19 / scale);
    });
  }

  function burst(x, y, n, energy, warm = false) {
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * tau;
      const v = (.3 + Math.random() * .7) * energy;
      drops.push({ x, y, dx: Math.cos(angle) * v, dy: wave(angle) * v - energy * .5,
        size: 1.4 + Math.random() * 5, age: 0, life: .3 + Math.random() * .53, warm });
    }
  }

  function event(kind, s) {
    if (kind === 'reset') {
      drops.length = 0;
      splash = false;
      clock = flash = transfer = stream = 0;
    } else if (kind === 'wrap') {
      source = at(s);
      transfer = .24;
    } else if (kind === 'win' || kind === 'drop') {
      clock = 0;
      if (kind === 'win') burst(at(rim).x, at(rim).y, 64, 235);
    } else if (kind === 'pop' || kind === 'seal' || kind === 'bend' || kind === 'skim') {
      const p = at(s);
      burst(p.x, p.y + (kind === 'seal' ? 28 : 0), kind === 'pop' ? 22 : 10, 90);
      flash = .4;
    }
  }

  function air(x, y, radius, stretch = 1, bright = false) {
    c.save();
    c.translate(x, y);
    c.scale(stretch, 1 / stretch);
    if (bright) {
      c.shadowColor = '#07899c';
      c.shadowBlur = 8;
      circle(c, 0, 0, radius * .96, '#20fff270');
      c.shadowBlur = 0;
    }
    c.drawImage(art.bubble, -radius, -radius, radius * 2, radius * 2);
    c.restore();
  }

  function fizz() {
    c.globalAlpha = .77;
    for (let i = 0; i < 96; i++) {
      const h = (i * 167.42 + time * (20 + i % 39)) % 386;
      const x = (i * 99.76) % 418 - 209 + 3 * wave(i + h * .074);
      const y = 767 - h;
      const r = (.65 + (i * 6.41) % 4.1) * clamp(h / 40);
      c.drawImage(art.bubble, x - r, y - r, 2*r, 2*r);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 57; i++) {
      const s = (i * 117.31 + stream + time * (6 + i % 17)) % rim;
      const p = at(s);
      const off = wave(i * 6.18 + time * .7) * 21;
      const x = p.x - wave(p.angle) * off;
      const y = p.y + Math.cos(p.angle) * off;
      const r = 1.6 + i % 4;
      c.drawImage(art.bubble, x - r, y - r, 2*r, 2*r);
    }
    for (let i = 0; i < sparkles.length; i++) {
      const [x, y] = sparkles[i];
      star(c, x, y, 17 * Math.max(0, wave(i * 21 + time * 2.1)) ** 18);
    }
  }

  function flow(g) {
    if (!g.pressure || g.result) return;
    for (let i = 0; i < 7; i++) {
      const s = g.s + 42 + (stream * .72 + i * 24) % 168;
      if (s > rim) continue;
      const p = at(s);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.angle);
      c.strokeStyle = '#fffbe7be';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-8, i % 2 ? -17 : 18);
      c.lineTo(6, i % 2 ? -16 : 19);
      c.stroke();
      c.restore();
    }
  }

  function crystal(g, dt, reduced) {
    const p = at(g.s);
    const turn = bends.find(b => Math.abs(b.s - g.s) < 62);
    const squeeze = turn ? 1 - Math.abs(turn.s - g.s) / 62 : 0;
    const radius = 37 * (.1 + .9 * g.ice / 100);
    const t = reduced ? 0 : time;
    const due = g.gap && !g.covered ? clamp(1 - (g.gap.s - g.s) / 45) : 0;
    let x = p.x + (g.stuck ? wave(t * 34) * 1.45 : 0);
    let y = p.y + due * due * (g.danger ? 18 : 6) + 1.5 * wave(t * 3.1);
    let angle = p.angle + Math.PI / 2 + .12 * wave(t * 3);
    if (g.result === 'drop') {
      const target = Math.max(381, p.y + 95);
      const hit = Math.sqrt((target - p.y - 18) / 780);
      const after = Math.max(clock - hit, 0);
      x += Math.min(clock, 1.1) * 103;
      y = p.y + 18 + Math.min(clock, hit) ** 2 * 780 + Math.min(85, after * 129);
      angle += clock * 4.5;
      if (after > 0 && !splash) {
        splash = true;
        burst(x, target, 55, 258, true);
      }
    } else if (g.result === 'win') {
      const k = Math.min(clock, .96);
      x += k * 146;
      y += k * (265 * k - 197);
      angle += k * 5;
      if (!reduced) star(c, x - 14, y - 14, 18 + 10 * wave(clock * 15));
    }
    if (g.sheltering) {
      const f = transfer / .24;
      air(x + ((source?.x ?? x) - x) * f, y + ((source?.y ?? y) - y) * f,
        Math.max(36, radius + 13), 1 + .04 * wave(t * 6), true);
    }
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(1 - .16 * squeeze, 1 + .24 * squeeze);
    const r = radius;
    const round = r * (.18 + (100 - g.ice) * .008 + squeeze * .18);
    c.beginPath();
    c.roundRect(-r, -r, r * 2, r * 2, round);
    c.shadowColor = '#063063a8';
    c.shadowBlur = 7;
    c.shadowOffsetY = 2;
    c.fillStyle = '#68e8ffb0';
    c.fill();
    c.shadowOffsetY = c.shadowBlur = 0;
    c.clip();
    c.drawImage(art.ice, -r * 1.07, -r * 1.07, r * 2.14, r * 2.14);
    const shine = c.createLinearGradient(-r, -r, r, r);
    const gloss = .1 + .8 * (.5 + .5 * wave(t * 2));
    shine.addColorStop(gloss - .1, '#ffffff00');
    shine.addColorStop(gloss, '#ffffffaf');
    shine.addColorStop(gloss + .1, '#ffffff00');
    c.fillStyle = shine;
    c.fillRect(-r, -r, r * 2, r * 2);
    // A wet meniscus thickens as the corners thaw.
    c.lineWidth = 1.6 + 3.5 * (1 - g.ice / 100);
    c.strokeStyle = '#ebffffb8';
    c.stroke();
    c.restore();
    if (!g.result && !reduced) {
      const shine = .5 + .5 * wave(t * 2.8);
      star(c, x + r * .64, y + r * .33, 15 * shine ** 3);
    }
    if (g.melting && !g.result) {
      drip -= dt;
      if (drip <= 0) {
        burst(x, y + radius * .6, 2, 42);
        drip = .075;
      }
    }
    if (flash > 0 || g.melting || g.s === base) {
      star(c, x - r * .6, y - r * .64, 12 + flash * 31 + wave(5*t) * 7);
    }
  }

  function flag(point, text, ink, side, offset) {
    const factor = Math.min(1.65, Math.max(.9, .79 / scale));
    const x = 270 * side, y = point.y + offset;
    c.save();
    c.font = '800 ' + 20 * factor + 'px SipPrint, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + 27 * factor;
    c.lineWidth = 4 * factor;
    c.strokeStyle = pearl;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(point.x, point.y);
    c.lineTo(point.x + side * 46, y);
    c.lineTo(x, y);
    c.stroke();
    c.lineWidth = 1.8 * factor;
    c.strokeStyle = ink;
    c.stroke();
    circle(c, point.x, point.y, 6 * factor, pearl);
    circle(c, point.x, point.y, 4 * factor, ink);
    c.beginPath();
    c.roundRect(x - w/2, y - 19 * factor, w, 38 * factor, 20 * factor);
    c.fillStyle = ink;
    c.shadowColor = '#38150945';
    c.shadowBlur = 7;
    c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = pearl;
    c.stroke();
    c.fillStyle = pearl;
    c.fillText(text, x, y);
    c.restore();
  }

  function cue(g) {
    if (g.result) return;
    const bend = g.bend;
    if (bend && g.obstacle === bend) {
      const p = at(bend.s);
      const side = Math.sign(p.x);
      flag({ x: p.x + 36 * side, y: p.y }, g.fits ? 'Fits!' : '≤ ' + bend.size + '%',
        g.fits ? teal : red, side, -14);
    } else if (g.gap) {
      const p = at(g.gap.s);
      const covered = g.covered;
      const side = g.passed % 2 ? -1 : 1;
      flag({ x: p.x + side * 22, y: p.y + 38 }, covered ? 'Safe!' : '≥ ' + g.gap.size + '%',
        g.danger ? red : teal, side, 25);
    } else {
      const p = at(rim);
      flag({ x: p.x - 44, y: p.y - 6 }, 'Exit', teal, -1, 30);
    }
  }

  function paint(g, dt, cover, reduced) {
    c.clearRect(-405, 0, 810, 1000);
    if (!reduced) {
      time += dt;
      stream += (g.velocity + (g.pressure ? 40 : 0)) * dt;
      fizz();
      flow(g);
    }
    if (g.result) clock += dt;
    flash = Math.max(0, flash - dt);
    transfer = Math.max(0, transfer - dt);
    for (const gap of gaps) {
      const p = at(gap.s);
      if (g.plugs.has(gap)) {
        air(p.x, p.y + 31, 35, 1.18 + .035 * wave(time * 8), true);
      } else if (!cover && gap === g.gap && !g.result && !g.covered) {
        c.beginPath();
        c.arc(p.x, p.y + 29, 32 + 6 * wave(time * 6), 0, tau);
        c.setLineDash([7, 6]);
        c.lineWidth = 3;
        c.strokeStyle = g.danger ? red : pearl;
        c.stroke();
        c.setLineDash([]);
      }
    }
    if (cover) {
      for (const s of [115, 548, 889, 1328]) {
        const p = at(s + 15 * wave(time * 1.4 + s));
        air(p.x, p.y, s === 115 ? 26 : 18, 1 + .04 * wave(time * 3));
      }
    }
    if (g.bubble && !g.result) {
      const p = at(g.bubble.s);
      air(p.x, p.y, 27, 1 + .06 * wave(time * 5), true);
    }
    for (const b of g.flying) {
      const p = at(b.s);
      air(p.x, p.y + 28 * clamp(1 - Math.abs(b.target.s - b.s) / 74), 27, .96, true);
    }
    crystal(g, dt, reduced);
    if (!cover) cue(g);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age >= d.life || reduced) {
        drops.splice(i, 1);
        continue;
      }
      d.x += d.dx * dt;
      d.dy += 485 * dt;
      d.y += d.dy * dt;
      const r = d.size * (1 - (d.age / d.life) ** 3);
      circle(c, d.x, d.y, r, d.warm ? '#ffc339e0' : '#ccf9ffd0');
      circle(c, d.x - r * .3, d.y - r * .37, r * .45, 'white');
    }
  }
  return { resize, paint, event, gapAt, get splashed() { return splash; } };
}
