import { rhythms, staff, travelTime } from './protocol.js';

const xs = [381, 699];
const base = 674;
const pitch = 105;
const pi = Math.PI;
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

function fill(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function oval(c, color, x, y, w, h = w) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2 * pi);
  c.fillStyle = color;
  c.fill();
}

function gradient(c, x, y, dx, dy, ...colors) {
  const g = c.createLinearGradient(x, y, x + dx, y + dy);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function gold(c, x, y, w, h) {
  return gradient(c, x, y, w, h, '#734722', '#ffe6a4', '#9c6127', '#ffefc0', '#b47e40', '#62380f');
}

function glow(c, x, y, radius, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  oval(c, g, x, y, radius);
}

function label(c, text, color, x, y, size, deco = false) {
  c.fillStyle = color;
  c.font = deco ? size + 'px Federo, sans-serif' : '750 ' + size + 'px Urbanist, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y);
}

function dial(c, game, still) {
  c.save();
  c.translate(540, 92);
  const elapsed = game.time - game.changedAt;
  const t = still ? 1 : clamp(elapsed / .56);
  const weight = mix(game.previousLimit, game.limit, 1 - (1 - t) ** 3 * Math.cos(t * 9));
  const low = game.limit < game.required;
  const brass = gold(c, -91, -72, 165, 144);
  c.beginPath();
  c.arc(0, 0, 89, pi, 2 * pi);
  c.lineTo(89, 67);
  c.lineTo(-89, 67);
  c.closePath();
  c.fillStyle = brass;
  c.fill();
  c.clip();
  c.beginPath();
  c.arc(0, 0, 82, pi, 2 * pi);
  c.lineTo(82, 60);
  c.lineTo(-82, 60);
  c.closePath();
  c.fillStyle = '#111612';
  c.fill();
  c.strokeStyle = '#bf9655';
  c.lineWidth = 2;
  c.stroke();
  for (let n = 80; n <= 120; n += 2) {
    c.save();
    c.rotate((n - 100) * pi / 43);
    fill(c, n < game.required ? '#f75d34' : '#ffda90', -1.5, -76, 3, n % 10 ? 8 : 15);
    c.restore();
  }
  label(c, 'LIMIT', '#f6db99', 0, 11, 21);
  c.save();
  c.translate(0, -11);
  c.rotate((weight - 100) * pi / 43);
  c.beginPath();
  c.moveTo(-4, 3);
  c.lineTo(0, -64);
  c.lineTo(4, 3);
  c.fillStyle = '#ff6b45';
  c.shadowBlur = 4;
  c.shadowColor = '#e43b12';
  c.fill();
  c.restore();
  oval(c, brass, 0, -11, 8);
  fill(c, gradient(c, 0, -73, 0, 70, '#fff5dc44', '#fff5dc08', '#fff0'), -85, -82, 170, 90);
  label(c, game.limit + ' kg', low ? '#ff8466' : '#ffe3a2', 0, 40, 33);
  if (t < 1) glow(c, 0, 28, 110 * (1 - t), '#ff943f91');
  c.restore();
}

function indicators(c, game, still) {
  const echo = game.chime;
  const age = echo ? game.time - echo.at : Infinity;
  const cars = game.aboard ? 'AB' : staff[game.guest].cars;
  const signal = game.lastTest ? echo.signal : cars.includes('A') ? game.signal : null;
  const ringing = signal === echo?.signal && age < 1.55;
  const lamp = game.lamp;
  const floor = game.lastTest ? lamp.floor : cars.includes('B') ? game.floor : null;
  const lit = lamp && lamp.floor === floor && game.time - lamp.at < 1.45;
  for (const [i, x] of [337, 743].entries()) {
    const brass = gold(c, x - 100, 57, 200, 50);
    fill(c, brass, x - 106, 50, 212, 67);
    fill(c, '#0c1716', x - 102, 54, 204, 59);
    fill(c, '#65431c', x - 37, 58, 2, 51);
    label(c, i ? 'B' : 'A', '#ffdc8a', x - 68, 86, 43, true);
  }
  const rhythm = rhythms[signal];
  if (rhythm) {
    for (const offset of rhythm) {
      const x = 370 + (offset - rhythm.at(-1) / 2) * 152;
      const dt = age - offset;
      const active = ringing && dt >= 0 && dt < .31;
      if (active) glow(c, x, 84, 51, '#ffb100');
      oval(c, '#aa671d', x, 84, 12);
      oval(c, active ? '#fff' : '#ffdc81', x, 84, 9);
      if (!still && ringing && dt >= 0 && dt < .54) {
        c.save();
        c.globalAlpha = 1 - dt / .54;
        c.strokeStyle = '#ffecac';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(x, 84, 12 + dt * 88, 0, 2 * pi);
        c.stroke();
        c.restore();
      }
    }
  } else label(c, '—', '#957b4a', 370, 85, 38);
  if (lit) glow(c, 774, 84, 77, '#ff9900b0');
  label(c, floor ?? '—', floor ? '#ffe7a5' : '#957b4a', 774, 85, 47, true);
  dial(c, game, still);
}

// Length and pitch are measured in the 1080 × 870 elevation of the hotel.
function position(game, i, still) {
  const from = game.levels[i];
  if (!['riding', 'descending', 'correcting'].includes(game.phase)) return from;
  const distance = game.targets[i] - from;
  if (!distance) return from;
  const t = clamp(game.elapsed / travelTime(distance));
  if (still) return t < .5 ? from : from + distance;
  return from + distance * ease(t) + .014 * Math.sin(t * pi * 13) * t ** 9 * Math.sign(distance);
}

function hoist(c, x, y, i) {
  const offset = base - y;
  const weight = base - pitch * 4 + offset;
  const wx = x + (i ? -81 : 81);
  const cable = gold(c, x - 5, 0, 15, 0);
  for (let j = -2; j <= 2; j++) {
    fill(c, cable, x + j * 7, 191, 3, y - 191);
    fill(c, '#bb9c62', wx + j * 3, 191, 1, weight - 191);
    if (j % 2 === 0) {
      for (let tick = y - 65; tick > 190; tick -= 25) {
        fill(c, '#463525', x + j * 7, tick, 3, 5);
      }
    }
  }
  fill(c, gold(c, wx - 5, 0, 11, 0), wx - 6, weight - 45, 12, 90);
  for (let k = -4; k <= 4; k++) fill(c, '#231709', wx - 6, weight + 10 * k, 12, 2);
  fill(c, gold(c, x - 24, 0, 50, 0), x - 24, y - 57, 48, 12);
  for (let n = 0; n <= 4; n++) {
    const lamp = i ? 808 : 272;
    const stop = base - n * pitch;
    const lit = Math.abs(y - stop) < pitch / 2;
    if (lit) glow(c, lamp, stop, 66, '#dd790056');
    oval(c, gold(c, lamp - 23, stop - 17, 40, 44), lamp, stop, 24);
    oval(c, lit ? '#8f3913' : '#110e0a', lamp, stop, 21);
    if (lit) glow(c, lamp, stop, 25, '#ffbc4b');
    label(c, n || 'L', lit ? '#fff8cd' : '#d8be84', lamp, stop + 2, 32, true);
  }
}

function person(c, image, x, feet, height) {
  const width = image.width * height / image.height;
  oval(c, '#0806086e', x, feet - 1, width * .64, height * .045);
  oval(c, '#04010385', x, feet - 1, width * .36, height * .025);
  c.drawImage(image, x - width / 2, feet - height, width, height);
}

function luggage(c, x, y) {
  fill(c, '#3e1d0e', x - 8, y - 39, 16, 9);
  fill(c, '#ba803f', x - 5, y - 36, 10, 6);
  fill(c, gold(c, x - 27, y, 54, -27), x - 27, y - 33, 54, 33);
  fill(c, gradient(c, 0, y - 31, 0, 30, '#a6561d', '#491d09'), x - 25, y - 31, 50, 29);
  for (const side of [-1, 1]) fill(c, '#ffd476', x + side * 14 - 1.5, y - 33, 3, 33);
}

function aperture(game) {
  switch (game.phase) {
    case 'closing':
    case 'returning': return 1 - ease(game.progress);
    case 'reading':
    case 'unloading':
    case 'leaving':
    case 'opening': return ease(clamp(game.elapsed / .46));
    case 'lobby':
    case 'boarding':
    case 'won':
    case 'lost': return 1;
    default: return 0;
  }
}

function cabin(c, art, game, i, still) {
  const x = xs[i];
  const y = base - position(game, i, still) * pitch;
  const left = i ? 607 : 243;
  c.save();
  c.beginPath();
  c.rect(left, 193, 230, 534);
  c.clip();
  hoist(c, x, y, i);
  const door = aperture(game);
  glow(c, x, y, 142, '#ffb14d60');
  c.drawImage(art.cab, x - 72.5, y - 50, 145, 100);
  const walking = onCarpet(game);
  if (!walking) {
    if (game.aboard) {
      const exits = i && (game.phase === 'leaving' || game.failure);
      const t = exits ? (game.failure ? 1 : ease(clamp((game.elapsed - .28) / .7))) : 0;
      c.globalAlpha = 1 - t;
      person(c, i ? art['envoy-b'] : art['envoy-a'], x + t * 59, y + 36 + t * 14, 72 + t * 18);
      c.globalAlpha = 1;
    } else if (i && game.guest === 'porter') luggage(c, x, y + 36);
    else if (staff[game.guest].cars.includes(i ? 'B' : 'A')) person(c, art[game.guest], x, y + 36, 68);
  }
  if (door < 1) {
    c.beginPath();
    c.rect(x - 60, y - 38, 120, 80);
    c.clip();
    const w = art.gate.width / 2;
    for (const j of [0, 1]) {
      const offset = j ? door : -1 - door;
      c.drawImage(art.gate, w * j, 0, w, art.gate.height, x + offset * 60, y - 38, 60, 80);
    }
    const highlight = 34 * Math.sin(y * pi / pitch);
    fill(c, gradient(c, x - 65, y - 38 + highlight, 110, 80, '#fff0', '#fff4', '#fff0', '#fff0'), x - 60, y - 38, 120, 80);
  }
  c.restore();
}

function onCarpet(game) {
  return ['lobby', 'boarding'].includes(game.phase) ||
    (game.phase === 'unloading' && game.elapsed >= .4) || (game.failure && !game.levels[0]);
}

function carpet(c, art, game, edge, still) {
  const walking = onCarpet(game);
  const t = game.phase === 'boarding' ? game.progress :
    game.phase === 'unloading' ? clamp((.92 - game.elapsed) / .52) : 0;
  function walk(image, x, feet, h, selected, i) {
    const k = selected ? ease(still ? Math.round(t) : t) : 0;
    if (k && !still) feet -= 4 * Math.abs(Math.sin(4 * pi * t));
    if (selected && game.phase === 'lobby') {
      glow(c, x, feet - 18, 107, '#ffc5427a');
      const y = feet - h - 14;
      c.fillStyle = '#ffe49b';
      c.beginPath();
      c.moveTo(x - 13, y - 15);
      c.lineTo(x + 13, y - 15);
      c.lineTo(x, y);
      c.fill();
    }
    if (!k) {
      c.save();
      c.translate(x, feet);
      c.scale(1, -.75);
      c.globalAlpha = .17;
      person(c, image, 0, 0, h);
      c.restore();
    }
    person(c, image, mix(x, xs[i], k), mix(feet, base + 36, k), mix(h, game.aboard ? 72 : 68, k));
  }
  if (!game.aboard || walking) {
    const x = Math.max(edge + 58, 151);
    walk(art['envoy-a'], x, 793, 225, game.aboard, 0);
    walk(art['envoy-b'], 1080 - x, 793, 233, game.aboard, 1);
  }
  for (const [j, guest] of Object.keys(staff).entries()) {
    const selected = !game.aboard && game.guest === guest;
    if (selected && !walking) continue;
    const x = 540 + (j - 1) * 98;
    walk(art[guest], x, 847, j === 2 ? 156 : 150, selected, guest === 'clerk' ? 1 : 0);
    if (selected && guest === 'porter' && t) luggage(c, mix(x, xs[1], t), mix(847, base + 36, t));
  }
}

function reveal(c, game, edge) {
  if (game.stop !== 2) return;
  let t = 0;
  if (game.phase === 'matched') t = .64 * game.progress;
  if (game.phase === 'opening') t = .64 + .36 * game.progress;
  if (game.phase === 'won') t = 1;
  if (!t) return;
  const zoom = mix(1, Math.max(1, (1080 - 2 * edge) / 636), ease(t));
  const pan = game.levels[0] < 3 ? base - game.levels[0] * pitch - 230 : 0;
  c.translate(540 * (1 - zoom), -Math.min(870 * (zoom - 1), pan * ease(t) * zoom));
  c.scale(zoom, zoom);
}

function leafGold(c, time) {
  c.save();
  for (let j = 0; j < 95; j++) {
    const t = (time - (j * 37 % 67) / 100) / 2;
    if (t < 0 || t > 1) continue;
    const x = 240 + (j * 97) % 600 + Math.sin(8 * t + j) * 38;
    const y = (j * 433) % 300 + t * (280 + j * 47 % 250);
    c.globalAlpha = Math.sin(t * pi) * .9;
    oval(c, j % 2 ? '#fff6bf' : '#ffc355', x, y, 3.2 * Math.abs(Math.sin(j + 15 * t)), 2);
  }
  c.restore();
}

// Static frames need no continuous RAF paint, even while awaiting a call.
export async function createBank(canvas) {
  const art = {};
  await Promise.all(['bank', 'cab', 'gate', 'page', 'clerk', 'porter', 'envoy-a', 'envoy-b'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  const c = canvas.getContext('2d', { alpha: false });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio, 1800 / canvas.clientHeight);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
  }
  function draw(game) {
    const sy = canvas.height / 870;
    const sx = Math.max(sy * .88, canvas.width / 1080);
    const edge = (1080 - canvas.width / sx) / 2;
    c.setTransform(sx, 0, 0, sy, -edge * sx, 0);
    if (!reduce.matches) reveal(c, game, edge);
    c.drawImage(art.bank, 0, 0, 1080, 870);
    indicators(c, game, reduce.matches);
    for (const i of [0, 1]) cabin(c, art, game, i, reduce.matches);
    carpet(c, art, game, edge, reduce.matches);
    if (game.phase === 'won' && !reduce.matches) leafGold(c, game.elapsed);
  }
  return { resize, draw, reduce };
}
