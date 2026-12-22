import { bankRadius, track } from './globe.js';
import { deck, halo, landscape } from './landscape.js';

const tau = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => t * t * (3 - 2 * t);
const rand = n => (Math.sin(71.82 * n + .2) * 23451.6 % 1 + 1) % 1;
const powder = Array.from({ length: 360 }, (_, i) => ({
  x: rand(i), y: rand(785 + i), size: rand(2704 + i), drift: rand(8033 + i),
}));

function dot(c, x, y, size, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, size, 0, tau);
  c.fill();
}

function flurry(c, time, wind) {
  for (const p of powder) {
    const d = p.size ** 3;
    const y = (p.y * 1000 + time * (24 + 59 * d) + wind * 120) % 1000;
    const x = p.x * 1000 + Math.cos(time * .83 + p.y * 75) * (19 + d * 45) + wind * 125 * (p.drift - .5);
    if (d > .89) dot(c, x, y, 7, '#e2f6ff2b');
    dot(c, x, y, .85 + 2.7 * d, p.drift > .2 ? '#f9ffffcd' : '#c8ecff70');
    if (d > .81 && Math.sin(time * 2 + 45 * p.x) > .93) {
      c.fillStyle = '#f6ffffcc';
      c.fillRect(x - 7, y - .9, 14, 1.8);
      c.fillRect(x - .9, y - 8, 1.8, 16);
    }
  }
}

function drifts(c, art, heights, bank) {
  // Build each continuous drift out of soft overlapping windrows. Its base
  // contacts the road; extra material only raises the top, never the wheels.
  const y = bank ? 64 : 29;
  for (let i = 0; i < heights.length;) {
    if (!heights[i]) { i++; continue; }
    const first = i;
    while (heights[i]) i++;
    const width = track[i - 1] - track[first] + 8;
    const x = track[first] - 4;
    const deep = bank ? 19 : 41;
    halo(c, x + width / 2, y - 6, width * .69 + 13, 13, '#082550a6');
    c.drawImage(art.driftline, x - 23, y - deep, width + 46, deep);
    // Keep the snow's grain close to its original scale even as the plow
    // cuts into a mound. Overlap the tapered ends of adjoining piles.
    const piles = Math.ceil(width / 172);
    for (let p = 0; p < piles; p++) {
      const j = first + Math.round(p * (i - first) / piles);
      const end = first + Math.round((p + 1) * (i - first) / piles);
      const mean = heights.slice(j, end).reduce((a, b) => a + b) / (end - j);
      const height = Math.min(deep + Math.min(42, mean * (bank ? 3 : 6)), (end - j) * 2 + 31);
      const left = p ? 58 : 27;
      const right = p === piles - 1 ? 27 : 58;
      c.drawImage(art.driftline, track[j] - left - 4, y - height, (end - j) * 8 + left + right, height);
      for (let k = j; k < end; k++) {
        const p = powder[k];
        dot(c, track[k], y - height * (.25 + .59 * p.x), .65 + p.size * 1.5, '#f8ffffb0');
      }
    }
  }
}

function footing(c, art, x, pressure) {
  c.save();
  c.translate(x, 0);
  halo(c, 0, 102, 76, 12, '#143466bc');
  c.drawImage(art.buttress, -59, 47, 118, 62);
  c.drawImage(art.driftline, -85, 88, 157, 29);
  c.drawImage(art.markers, -47, -52, 94, 76);
  if (pressure) {
    halo(c, 0, -25, 81, 110, '#ff311ac2');
    c.fillStyle = '#411f25';
    c.fillRect(-40, -79, 80, 14);
    c.fillStyle = '#fc3936';
    c.fillRect(-38, -77, 76 * clamp(pressure / .85), 10);
  }
  c.restore();
}

function headlights(c, x, y) {
  const beam = c.createLinearGradient(x, y, x + 115, y);
  beam.addColorStop(0, '#ffeface3');
  beam.addColorStop(1, '#ffdc7100');
  c.beginPath();
  c.moveTo(x, y - 4);
  c.lineTo(x + 114, y - 19);
  c.lineTo(x + 125, y + 35);
  c.lineTo(x, y + 5);
  c.fillStyle = beam;
  c.fill();
  halo(c, x + 49, 6, 90, 17, '#ffe39090');
}

function bus(c, art, g, side, time) {
  const road = g.roads[side];
  const active = side === g.side;
  const driving = active && ['drive', 'brake'].includes(g.phase);
  const bob = (driving ? 1.2 : .45) * Math.sin(time * (driving ? 19 : 11));
  c.save();
  c.translate(road.bus - 69, 6);
  halo(c, 64, -2, 103, 14, '#11132cf5');
  if (!road.home) headlights(c, 128, -24);
  c.drawImage(art['school-bus'], 0, -73 + bob, 145, 73);
  for (const [x, y] of [[129, -25], [139, -32]]) {
    if (!road.home) {
      halo(c, x, y, 22, 22, '#ffdd65af');
      dot(c, x, y, 4, '#fffee1');
    }
  }
  if (active && g.time - g.hornAt < .56 && time) {
    c.strokeStyle = '#ffdf61';
    c.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(113, -61, 11 + i * 11 + (g.time - g.hornAt) * 21, -1.1, -.12);
      c.stroke();
    }
  }
  if (road.home || (!side && g.sheltered)) {
    if (road.home) {
      halo(c, 73, -127, 81, 68, '#ffcb5fac');
      c.drawImage(art.house, 38, -164, 70, 63);
    }
    dot(c, 73, -95, 22, '#fffcdb');
    dot(c, 73, -95, 18, '#097252');
    c.lineWidth = 5;
    c.strokeStyle = '#fcffef';
    c.beginPath();
    c.moveTo(63, -96);
    c.lineTo(70, -89);
    c.lineTo(83, -102);
    c.stroke();
  }
  c.restore();
}

function plow(c, art, g, time) {
  c.save();
  c.translate(g.blade - 90, 7);
  halo(c, 57, 0, 74, 12, '#17254afc');
  const lit = !time || Math.sin(time * 8) > 0;
  const t = time ? ease(clamp((time - g.liftAt) * 5)) : 1;
  const lift = 27 * (g.raised ? t : 1 - t);
  c.drawImage(art.plow, 0, -64, 104, 64);
  c.strokeStyle = '#344459';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(62, -12);
  c.lineTo(85, -9 - lift);
  c.stroke();
  c.drawImage(art.scoop, 0, -64 - lift, 104, 64);
  if (lift) halo(c, 89, -6, 41, 26, '#6eeaffaa');
  halo(c, 45, -60, 38, 32, lit ? '#ffa81bdf' : '#ff802238');
  halo(c, 69, -24, 17, 18, '#fff7bbaf');
  if (time && g.time - g.scrapeAt < .24) {
    for (let i = 0; i < 43; i++) {
      const p = powder[i];
      const t = (p.x + time * 2.8) % 1;
      dot(c, 111 - t * p.y * 81, -8 - 65 * p.drift * Math.sin(t * Math.PI) + t * 30, 1 + 4 * p.size, '#f4fcffe0');
    }
  }
  c.restore();
}

function chevrons(c, x, y, dir) {
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  for (const offset of [0, 23, 46]) {
    c.moveTo(offset, -13);
    c.lineTo(offset + 12, 0);
    c.lineTo(offset, 13);
  }
  c.strokeStyle = '#133852';
  c.lineWidth = 14;
  c.stroke();
  c.strokeStyle = '#ffce4c';
  c.lineWidth = 7;
  c.stroke();
  c.restore();
}

function village(c, art, g, side, time) {
  const active = side === g.side;
  const { pass, phase } = g;
  if (side) {
    c.translate(1000, 0);
    c.scale(-1, 1);
    const broken = g.result === 'bridge';
    for (const x of pass.banks) {
      if (broken && Math.abs(g.blade - x) < bankRadius + 5) continue;
      footing(c, art, x, active && Math.abs(g.blade - x) < bankRadius + 5 ? g.pressure : 0);
    }
    deck(c, art, pass, broken ? time ? ease(clamp(g.elapsed * 2.6)) : 1 : 0);
  } else {
    for (const x of [pass.shelter - 120, pass.shelter + 120]) {
      const green = g.canPark || g.sheltered || phase === 'brake';
      halo(c, x, -59, 38, 48, green ? '#02ffa9d4' : '#ff8d1c99');
      if (green) dot(c, x, -59, 7, '#7bffc0');
    }
    if (g.canPark) {
      halo(c, pass.shelter, -15, 132, 65, '#8bffd477');
      c.drawImage(art.horn, pass.shelter - 33, -185, 66, 64);
    }
  }
  const road = g.roads[side];
  bus(c, art, g, side, time);
  if (active) {
    drifts(c, art, road.snow, false);
    drifts(c, art, road.verge, true);
  }
  if (active && phase === 'plow') {
    plow(c, art, g, time);
    if (g.atBank && !g.raised) {
      c.translate(g.blade, -71 - 6 * Math.sin(time * 6));
      c.rotate(-Math.PI / 2);
      chevrons(c, 0, 0, 1);
    } else if (!g.moving && !g.pressure) {
      const dir = g.returning ? -1 : 1;
      const offset = dir > 0 ? 37 : 125;
      const x = g.blade + dir * (offset + 6 * Math.sin(time * 4));
      chevrons(c, x, side ? 66 : -6, dir);
    }
  } else if (active && g.result === 'buried') {
    halo(c, road.bus, -23, 125, 67, '#ffffffd9');
    for (const p of powder.slice(0, 94)) {
      dot(c, road.bus + (p.x - .5) * 172, 3 - p.y * 54, 4 + p.size * 11, '#d7edfff5');
    }
  }
}

function tumble(c, art, g, progress) {
  const fallen = track.map(() => 0);
  const mirrored = g.turn.safe !== Boolean(g.side);
  for (const { i, to, mass } of g.turn.flights) {
    const destination = g.turn.safe ? to : i;
    const from = g.side ? 1000 - track[i] : track[i];
    const toX = mirrored ? 1000 - track[destination] : track[destination];
    const t = clamp((progress - powder[i].x * .22) / .78);
    const arc = Math.sin(t * Math.PI);
    if (t >= .95) fallen[destination] += mass;
    if (t >= 1) continue;
    const x = from + (toX - from) * t - 145 * Math.sin(t * tau) - 142 * arc * Math.sin(i * .215);
    const y = 738 - (348 + powder[i].drift * 284) * arc;
    for (let k = 0; k < mass; k++) {
      const p = powder[(i * 5 + k) % powder.length];
      const px = x + (p.x - .5) * (32 + 274 * arc);
      const py = y - 28 + (p.y - .5) * (44 + 265 * arc);
      const r = 2 + 9 * p.size;
      dot(c, px, py, r * 1.8, '#d8efff68');
      dot(c, px, py - 3, r, '#f9ffffec');
      dot(c, px - 26 * p.y, py - 21 * p.x, r * .4, '#deefffaf');
    }
  }
  if (progress > .7) {
    c.save();
    if (mirrored) {
      c.translate(1000, 0);
      c.scale(-1, 1);
    }
    c.translate(0, 717);
    drifts(c, art, fallen, false);
    c.restore();
  }
}

export function createScene(canvas, art) {
  const c = canvas.getContext('2d', { alpha: false });
  let passIndex, plates, size;
  const observer = new ResizeObserver(() => { size = null; });
  observer.observe(canvas);

  function interior(g, side, angle, time) {
    c.save();
    c.translate(500, 500);
    c.rotate(angle);
    c.translate(-500, -500);
    c.drawImage(plates[side], 0, 0, 1000, 1000);
    for (const villageId of [0, 1]) {
      c.save();
      c.translate(0, villageId === side ? 717 : 353);
      village(c, art, g, villageId, time);
      c.restore();
    }
    c.restore();
  }

  return (g, reduced) => {
    size ??= Math.min(1600, Math.round(canvas.clientWidth * Math.max(1.5, devicePixelRatio)));
    if (canvas.width !== size || passIndex !== g.index) {
      canvas.width = canvas.height = size;
      c.scale(size / 1000, size / 1000);
      passIndex = g.index;
      plates = [0, 1].map(side => landscape(art, g.index, g.pass, side, size));
    }
    const time = reduced ? 0 : g.time;
    const progress = g.turn && !reduced ? clamp(g.elapsed / g.turn.duration) : 0;
    if (!progress) {
      interior(g, g.side, 0, time);
    } else {
      // Roll the whole diorama, then expose the upright back face of each
      // shelf through a cloud of snow. The glass stays in its brass socket.
      const roll = g.turn.safe ? ease(clamp(progress / .79)) : .43 * Math.sin(progress * Math.PI);
      const cross = ease(clamp((roll - .36) / .28));
      if (cross < 1) interior(g, g.side, Math.PI * roll, time);
      if (cross > 0) {
        c.globalAlpha = cross;
        interior(g, 1 - g.side, Math.PI * (roll - 1), time);
        c.globalAlpha = 1;
      }
      halo(c, 500, 500, 740, 750, '#ccedff' + Math.round(175 * Math.sin(roll * Math.PI)).toString(16).padStart(2, '0'));
      tumble(c, art, g, progress);
    }
    flurry(c, time, Math.sin(progress * tau));
  };
}
