import { clamp, radius, ridge, roof, bridges, clearance, lip, limitAt, stacks, contact } from './run.js';

const names = ['skyline', 'road', 'houses', 'chimney', 'lamp', 'bollard', 'pont', 'iron',
  'moon', 'shop', 'pump', 'grip', 'gauge'];
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;

export async function loadArt() {
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function line(c, color, width, x, y, a, b) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}

function oval(c, x, y, a, b, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, tau);
  c.fill();
}

function light(c, x, y, w, h, color) {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function backdrop(c, art, w, h, road, distance, t) {
  const height = Math.max(road * 1.05, w * .44);
  const width = Math.max(height * art.skyline.width / art.skyline.height, w * 1.16);
  const left = (w - width) * .5 - Math.min(width - w, 470) * (clamp(distance / lip) - .5);
  // Cover every pixel to the kerb, including the open stretch beyond the ramp.
  c.drawImage(art.skyline, left - 1, road - height + 3, width + 2, height);
  for (let i = 1; i < 75; i++) {
    const x = ((i * 651.15 - distance * .02) % w + w) % w;
    const y = (i * i * 73.27) % (h * .33);
    const a = Math.sin(t * 2.3 + i * 806);
    c.fillStyle = 'rgba(247,235,204,' + (.4 + .36 * a) + ')';
    c.fillRect(x, y, 1.8, 1.8);
    if (i % 7 === 0 && a > 0) light(c, x, y, 7, 7, '#ffeeba9c');
  }
}

function town(c, art, w, base, road, pan) {
  const facadeHeight = road - base + 20;
  // A continuous street of windows behind a separate, sloping layer of wet tiles.
  c.save();
  c.beginPath();
  c.moveTo(-1, road);
  for (const [x, height] of ridge) c.lineTo(x - pan, base - height);
  c.lineTo(lip - pan, road);
  c.closePath();
  c.clip();
  for (let x = -pan % 1190 - 1190; x < w; x += 1190) {
    c.drawImage(art.houses, x, base - 96, 1191, facadeHeight + 116);
  }
  c.fillStyle = '#0314336e';
  c.fillRect(0, base - 125, w, road - base + 125);
  c.restore();

  for (let i = 1; i < ridge.length; i++) {
    const [x0, y0] = ridge[i - 1];
    const [x1, y1] = ridge[i];
    if (x0 - pan > w || x1 - pan < 0) continue;
    const width = x1 - x0;
    const slope = (y0 - y1) / width;
    c.save();
    c.transform(1, slope, 0, 1, x0 - pan, base - y0);
    c.drawImage(art.houses, Math.abs(x0) % 420, 0, Math.min(width * 2, 1870), 175, 0, 0, width + 1, 82);
    c.fillStyle = slope > 0 ? '#06173569' : '#0d263731';
    c.fillRect(0, 0, width, 82);
    line(c, '#061227', 7, 0, 1, width, 1);
    line(c, '#a8d9ff', 2, 0, -2, width, -2);
    line(c, '#030a19b0', 5, 0, 82, width, 82);
    for (let n = 4; n < width; n += 24) {
      line(c, '#101d35', 1.5, n, 1, n, 6);
      line(c, '#bdd5e68c', 1, n, 1, Math.min(width, n + 14), 1);
    }
    c.restore();
  }
  for (const stack of stacks) {
    const x = stack.x - pan;
    if (x < -40 || x > w + 40) continue;
    const top = base - stack.top;
    light(c, x, top + 66, 67, 26, '#040d23ce');
    c.drawImage(art.chimney, 0, 83, 200, 220, x - 33, top - 2, 66, 74);
    line(c, '#bbd1e4', 1.4, x - 28, top, x + 28, top);
  }
}

function bridge(c, art, gate, x, base, game) {
  const iron = gate.span === 'iron';
  const limit = limitAt(gate, game.spring);
  const gap = radius(limit) * 2;
  const width = iron ? 510 : 480;
  const height = iron ? 295 : 300;
  const top = base - gap - (iron ? .37 : .47) * height - 8;
  const past = game.x > gate.x + clearance;
  const warning = !past && game.pressure > limit;
  c.drawImage(art[gate.span], x - width / 2, top, width, height);
  for (const side of [-1, 1]) {
    const lx = x + width * (iron ? .426 : .414) * side;
    light(c, lx, top + 20, 68, 66, '#ffb045ab');
    light(c, lx, top + 20, 18, 18, '#ffcc81bc');
  }
  const y = top + height * (iron ? .24 : .246);
  c.save();
  c.translate(x, y);
  c.fillStyle = warning ? '#711f1c' : '#12332f';
  c.strokeStyle = '#dba35c';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(-65, -19, 130, 38, 6);
  c.fill();
  c.stroke();
  c.textAlign = 'center';
  c.font = '800 21px "Alegreya SC", serif';
  c.fillStyle = '#ffedbb';
  c.fillText(limit + ' psi', 0, 6);
  for (const side of [-1, 1]) oval(c, side * 54, 0, 2, 2, '#eeb967');
  c.restore();
  if (!past && gate.x - game.x > 60 && game.phase === 'playing') {
    c.save();
    c.setLineDash([6, 9]);
    c.beginPath();
    c.arc(x, base - gap / 2, gap / 2, 0, tau);
    c.strokeStyle = warning ? '#ffdb9ce0' : '#a7f4eec7';
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
  }
}

function moon(c, art, game, mx, my, r, t, flight) {
  const flat = .23 * clamp((12 - game.pressure) / 12);
  const squeeze = game.jammed ? .14 : .08 * game.impact;
  const scale = 1 - flat - squeeze + .043 * game.surge * Math.sin(game.surge * Math.PI);
  light(c, mx, my, r * 2.5, r * 2.5, '#ffcb6a82');
  light(c, mx, my, r * 1.3, r * 1.3, '#ffdf92d9');
  c.save();
  c.translate(mx, my + r * (1 - scale));
  c.scale(1 / scale, scale);
  c.rotate(game.spin + flight * 4);
  c.drawImage(art.moon, -r, -r, 2 * r, 2 * r);
  // A scarlet vulcanised patch, valve stem and pressurised plume.
  c.rotate(-.77);
  c.translate(.87 * r, 0);
  const size = clamp(r * .14, 6, 14);
  oval(c, 0, 0, size * .72, size, '#782e1b');
  oval(c, 1, 0, size * .6, size * .81, '#c54423');
  oval(c, 2, 0, size * .39, size * .45, '#471512');
  line(c, '#694320', size * .51, 2, 0, size, 0);
  line(c, '#ffe6aa', size * .21, 3, -1, size, -1);
  c.translate(size, 0);
  const vent = game.hiss;
  const length = (55 + game.pressure * .55 + 96 * vent) * (1 - flight);
  c.globalAlpha *= (1 - flight) * clamp(game.pressure / 10);
  const vapor = c.createLinearGradient(0, 0, length, 0);
  vapor.addColorStop(0, '#fffde4dc');
  vapor.addColorStop(.32, '#e1f7ff93');
  vapor.addColorStop(1, '#d2eeff00');
  c.strokeStyle = vapor;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(0, 0);
    const curl = (10 + 16 * vent) * Math.cos(i * 1.8 + t * 7);
    c.bezierCurveTo(length * .29, curl * .21, length * .56, -curl, length, curl);
    c.lineWidth = 1.1 + .55 * i + vent;
    c.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const f = (i / 22 + t * (1.2 + vent)) % 1;
    const y = f * (13 + 22 * vent) * Math.sin(i * 43 + t * 7);
    const a = (.32 + vent * .46) * (1 - f);
    light(c, f * length, y, 9 + 17 * f, 4 + f * 12, 'rgba(223,244,255,' + a + ')');
    if (i % 3 === 0) line(c, 'rgba(245,254,255,' + a + ')', 1.5, f * length, y, f * length + 8, y * 1.2);
  }
  c.restore();
}

function water(c, buffer, w, h, y, t, surge, mx, r, power) {
  // Mirror the actual street, lamps and shop, refracting thin horizontal
  // slices differently at each depth. No pixel readback from the canvas.
  const b = buffer.getContext('2d');
  const depth = h - y + 6;
  const rows = buffer.height;
  b.drawImage(c.canvas, 0, (y - depth * 1.28) * power, w * power, depth * 1.28 * power,
    0, 0, buffer.width, rows);
  const edge = new Path2D();
  const wave = x => y + (2.3 + surge * 4) * Math.sin(x * .04 + t * 4) + Math.sin(x * .093 - t * 5);
  edge.moveTo(-2, wave(-2));
  for (let x = 0; x <= w + 7; x += 7) edge.lineTo(x, wave(x));
  c.save();
  c.beginPath();
  const surface = new Path2D(edge);
  surface.lineTo(w + 2, h + 2);
  surface.lineTo(-2, h + 2);
  c.clip(surface);
  c.fillStyle = '#124777';
  c.fillRect(-1, y - 8, w + 2, depth + 8);
  c.globalAlpha = .71;
  for (let i = 0; i < rows; i++) {
    const pct = i / rows;
    const offset = (Math.sin(i * .8 + t * 3) + Math.cos(i * 3.56 - t * 2.3)) * (3 + pct * 18);
    c.drawImage(buffer, 0, rows - i - 1, buffer.width, 1, offset - 46, y - 6 + pct * depth,
      w + 92, depth / rows + 1);
  }
  c.globalAlpha = 1;
  light(c, mx, y, r * 1.45, depth * 1.8, '#ffe4a975');
  const g = c.createLinearGradient(0, y, 0, h);
  g.addColorStop(0, '#78bdff39');
  g.addColorStop(1, '#021328b5');
  c.fillStyle = g;
  c.fillRect(0, y - 7, w, depth + 7);
  for (let i = 0; i < 290; i++) {
    const fraction = (i * .618) % 1;
    const x = (i * 193.8 % w) + 15 * Math.sin(t * 1.5 + i * 4);
    const level = y + fraction * depth + Math.sin(i + t * 3) * 2;
    const shine = Math.abs(x - mx) < r * (1.2 - fraction * .8);
    const len = (shine ? 14 : 8) * (1 + Math.cos(t * 4 + i * 5.8));
    line(c, shine ? '#ffe7bba6' : '#a3cff452', 1 + fraction, x, level, x + len, level - .6);
  }
  for (let i = 0; i < 38; i++) {
    const x = mx + r * .86 * Math.sin(i * 21.2 + t * 1.6);
    const level = y + depth * (i / 38) ** 1.7;
    const len = r * .38 * (.7 + .5 * Math.sin(t * 4 + i));
    line(c, '#ffedb878', 1.7, x - len, level, x + len, level + .5);
  }
  c.restore();
  c.strokeStyle = '#79caff42';
  c.lineWidth = 7 + 8 * surge;
  c.stroke(edge);
  c.strokeStyle = surge > .3 ? '#ddf9ff' : '#b6eafecc';
  c.lineWidth = 1.8 + surge;
  c.stroke(edge);
  if (surge > 0) {
    for (let i = 0; i < 54; i++) {
      const x = (i * 273.65) % w - 12 * surge;
      const height = (19 + 12 * Math.cos(i * 11)) * Math.sin(surge * Math.PI);
      oval(c, x, wave(x) - height, 1.6 * surge, 2.3 * surge, '#d1f2ffbf');
    }
  }
}

function shop(c, art, left, bottom, width, angle) {
  const height = width * art.shop.height / art.shop.width;
  light(c, left + width / 2, bottom, width * .76, width * .13, '#02091b');
  c.save();
  c.translate(left + width / 2, bottom);
  c.rotate(angle);
  c.drawImage(art.shop, -width / 2, -height, width, height);
  light(c, width * .313, -height * .411, 32, 32, '#ffc05890');
  light(c, -width * .16, -height * .26, width * .37, height * .22, '#ffbd5b3a');
  c.restore();
}

function pump(c, art, x, bottom, height, stroke) {
  const s = height / 660;
  light(c, x, bottom, 240 * s, 46 * s, '#010517');
  c.save();
  c.translate(x - s * 160, bottom - height);
  c.scale(s, s);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(83, 572);
  c.bezierCurveTo(-110, 530, 86, 795, -620, 595);
  c.strokeStyle = '#130d10';
  c.lineWidth = 17;
  c.stroke();
  c.translate(0, -4);
  c.strokeStyle = '#84654e';
  c.lineWidth = 4;
  c.stroke();
  c.translate(0, 4);
  c.drawImage(art.grip, 0, 178 * Math.sin(Math.PI * stroke), 320, 274);
  c.drawImage(art.pump, 18, 266, 284, 394);
  c.restore();
}

export function createScene(canvas, art) {
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw new Error('Canvas 2D unavailable');
  const reflection = document.createElement('canvas');
  reflection.width = 740;
  reflection.height = 82;
  let w, h, power, portrait;
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2100000 / (width * height)));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    portrait = width <= height * 1.1;
    // Leave space above the highest bounce for the second row of portrait controls.
    h = portrait ? Math.max(1250, 640 * height / width) : 820;
    w = h * width / height;
    power = canvas.height / h;
    c.setTransform(power, 0, 0, power, 0, 0);
  }

  function paint(game, t, still) {
    if (!w) return;
    const won = game.phase === 'won';
    const lost = game.phase === 'lost';
    const flight = won ? clamp(game.finish / 2.3) : 0;
    const drift = lost ? clamp(game.finish / 3.6) : 0;
    const anchor = w * (portrait ? .365 : .407);
    const arc = 1 - (1 - flight) ** 2;
    const pan = game.x - anchor + (still ? 0 : 155 * arc);
    const approach = clamp((game.x - lip + 470) / 470);
    const base = h * (portrait ? .474 : .527) + 43 * approach * approach * (3 - 2 * approach);
    const road = h * (portrait ? .61 : .703);
    const waterline = h * (portrait ? .81 : .926) - h * (portrait ? .202 : .282) * game.tide / 100;
    const shopW = portrait ? Math.min(w * .455, h * .298) : clamp(w * .239, 246, 355);
    const sx = w * .012;
    const sy = h * (portrait ? .735 : .827);
    const mx = anchor + w * .28 * flight;
    const size = radius(game.pressure);
    const floor = base - contact(game.x, size);
    const initial = floor - game.lift - size;
    const r = size * (1 - flight * .62);
    const my = Math.max(r + h * .04, mix(initial, h * .17, arc) - Math.sin(flight * Math.PI) * h * .033);
    const surge = still ? 0 : game.surge;

    backdrop(c, art, w, h, road, game.x, t);
    for (let i = -1; i < 4; i++) {
      for (const [dx, size] of [[190, 69], [548, 43], [849, 54]]) {
        const x = i * 1400 + dx;
        if (x > lip || x - pan < -80 || x - pan > w + 80) continue;
        c.drawImage(art.chimney, x - pan - size / 2, base - roof(x) - size * 1.29, size, size * 1.76);
      }
    }
    for (const gate of bridges) {
      const x = gate.x - pan;
      if (x > -275 && x < w + 275) bridge(c, art, gate, x, base, game);
    }
    town(c, art, w, base, road, pan);
    if (lip - pan < w) {
      const tip = base - roof(lip);
      line(c, '#11182a', 9, lip - pan, tip, lip - pan, road);
      line(c, '#64748c', 2, lip - pan + 2, tip, lip - pan + 2, road);
      line(c, '#ffc764', 4, lip - pan - 90, base - roof(lip - 90), lip - pan, tip);
      for (let i = 1; i <= 4; i++) {
        const x = lip - pan + i * 34;
        const y = tip - 10 - i * 26;
        light(c, x, y, 28, 28, '#ffcb51a3');
        line(c, '#fff2bc', 3, x - 8, y, x + 5, y - 9);
        line(c, '#fff2bc', 3, x + 5, y - 9, x + 6, y + 6);
      }
    }
    if (!won && !lost) {
      light(c, mx, floor + 9, r * 1.65, 45, '#ffcf858c');
      light(c, mx, floor, r * .83, 10, '#3b1d18c0');
      if (!still && game.impact > 0) {
        for (let i = 0; i < 22; i++) {
          const dx = Math.sin(i * 7) * 122 * (1 - game.impact);
          const dy = (23 + 22 * Math.cos(i * 31)) * Math.sin(game.impact * Math.PI);
          const y = base - contact(game.x + dx, r) - dy;
          line(c, '#fff7cbaa', 1.6 * game.impact, mx + dx, y, mx + dx * 1.08, y + 2);
        }
      }
    }
    if (!lost || game.finish < 1.8) {
      const sink = lost ? clamp(game.finish / 1.8) : 0;
      c.save();
      c.globalAlpha = 1 - sink;
      moon(c, art, game, mx, my + sink * r, r * (1 - sink * .9), t, flight);
      c.restore();
    }
    if (won) {
      for (let i = 0; i < 60; i++) {
        const a = i * 2.399;
        const d = (40 + (i % 7) * 24) * flight;
        const x = mx + d * Math.cos(a) - (i % 5) * 55 * flight;
        const y = my + d * Math.sin(a) + (i % 5) * 17 * flight;
        light(c, x, y, 4 + 2 * Math.sin(t * 3 + i), 6, '#ffe194cf');
        oval(c, x, y, 1.1, 1.1, '#fff8c4');
      }
    }

    c.drawImage(art.road, -1, road, w + 2, h - road + 1);
    light(c, mx, road + 9, r * 1.8, (h - road) * .96, '#ffe0ab50');
    const lampX = w * .94;
    const lampH = portrait ? 234 : 269;
    c.drawImage(art.lamp, lampX - lampH * .104, road - lampH + 23, lampH * .208, lampH);
    light(c, lampX, road - lampH * .802 + 23, 104, 107, '#ffb44890');
    light(c, lampX, road + 20, 95, 37, '#ffb45442');
    for (const x of [.34, .61, .806]) {
      c.drawImage(art.bollard, x * w - 19, road - 37, 38, 59);
    }
    const angle = !still && (lost || game.tide > 78) ? Math.sin(t * 4) * (lost ? .08 : .014) : 0;
    const bottom = mix(sy, waterline + 21, clamp(game.finish * 1.6) * Number(lost));
    shop(c, art, sx + drift * (w * .61 - shopW * .55), bottom, shopW, angle - .08 * drift);
    water(c, reflection, w, h, waterline, t, surge, mx, r, power);
    if (game.phase === 'playing' || game.phase === 'ready') {
      const pumpH = portrait ? Math.min(h * .205, w * .34) : h * .30;
      pump(c, art, w * (portrait ? .831 : .889), h * (portrait ? .736 : .867), pumpH, surge);
    }
  }
  return { resize, paint };
}
