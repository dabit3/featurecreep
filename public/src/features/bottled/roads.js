import { extent, surface, clamp } from './crossing.js';
import { glow, oval, sparkle } from './landscape.js';

function stroke(c, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function ribbon(c, road, length, end, amplitude, scale, time) {
  const { color, ink } = road.sound;
  const count = Math.ceil(length * end / 4);
  const path = (offset, ripple, phase) => {
    c.beginPath();
    for (let i = 0; i <= count; i++) {
      const u = i / count * end;
      const wave = Math.sin(phase + u * 23 - time * 3.6) * Math.sin(Math.PI * u);
      c.lineTo(length * u, -surface(road, u) * amplitude + scale * (offset + ripple * wave));
    }
  };
  c.lineJoin = 'round';
  c.lineCap = 'round';
  path(5, 0, 0);
  stroke(c, ink + '44', scale * 28);
  stroke(c, ink + 'b8', scale * 15);
  stroke(c, color + '99', scale * 10);
  for (let line = 0; line < 5; line++) {
    path(6 + 2 * line, 5 + line * 4, line * .82);
    stroke(c, color + (line % 2 ? 'de' : '92'), scale * (line % 2 ? 1.8 : 1));
  }
  c.beginPath();
  for (let x = scale * 2; x < length * end; x += 4 * scale) {
    const u = x / length;
    const y = -surface(road, u) * amplitude;
    const envelope = Math.sin(u * 25 - time * 3) ** 2;
    const a = (7 + envelope * (10 + 18 * Math.abs(Math.cos(x * 71 + time * 2)))) * scale;
    c.moveTo(x, y + 4 * scale);
    c.lineTo(x, y + a);
  }
  stroke(c, color + 'ac', 1.6 * scale);
  path(-2, 1, 0);
  stroke(c, color, 8 * scale);
  stroke(c, '#f2ffff', 3.4 * scale);
  path(6, 0, 0);
  stroke(c, '#ffffffaf', 1.2 * scale);
  for (let i = 0; i < 22; i++) {
    const u = (i * .488 + time * .17) % 1;
    if (u > end) continue;
    const y = -surface(road, u) * amplitude + (6 + 12 * Math.cos(i * 93 + time * 3)) * scale;
    sparkle(c, length * u, y, scale * (2 + 3 * Math.sin(i * 9 + time * 2) ** 2), '#fffbde');
  }
}

function stairs(c, road, length, end, sy, scale, time) {
  const { color, ink } = road.sound;
  for (let i = 0; i < 7; i++) {
    if (end < i / 7) break;
    const x = i * length / 7;
    const y = -surface(road, (i + .5) / 7) * sy;
    const width = length / 7 * Math.min(1, end * 7 - i);
    const g = c.createLinearGradient(x, y, x, y + 26 * scale);
    g.addColorStop(0, color);
    g.addColorStop(.28, ink);
    g.addColorStop(1, ink + '00');
    c.fillStyle = g;
    c.fillRect(x, y, width + 1, 26 * scale);
    oval(c, x + width * .5, y, width * .56, 4 * scale, '#fff0da');
    for (let j = 1; j <= 3; j++) {
      c.beginPath();
      c.moveTo(x + width * j / 4, y + scale * 6);
      c.lineTo(x + width * j / 4, y + scale * (17 + 7 * Math.sin(time * 6 + i * 3 + j)));
      stroke(c, color, 2 * scale);
    }
    sparkle(c, x + width * .5, y - 5, (3 + 2 * Math.sin(i + time * 3)) * scale, '#fffdd4');
  }
}

function spring(c, road, width, y, scale, time) {
  const { color, ink } = road.sound;
  const radius = width * .5;
  glow(c, radius, y, width * .7, ink, .65);
  oval(c, radius, y + 3 * scale, radius, 8 * scale, ink);
  for (let i = 0; i < 6; i++) {
    const u = (time * 1.3 + i / 6) % 1;
    c.beginPath();
    c.ellipse(radius, y + 32 * u * scale, radius * (1 - u * .35), scale * 7, 0, 0, Math.PI * 2);
    stroke(c, color, (1 - u) * 4 * scale);
  }
  oval(c, radius, y, radius, scale * 6, '#f8f3ff');
  for (let j = 0; j < 2; j++) {
    const top = y - scale * (19 + j * 10 + Math.sin(time * 6) * 3);
    c.beginPath();
    c.moveTo(radius - scale * 10, top + scale * 6);
    c.lineTo(radius, top);
    c.lineTo(radius + scale * 10, top + scale * 6);
    stroke(c, ink, 6 * scale);
    stroke(c, '#ffffff', 3 * scale);
  }
}

export function roads(c, art, f, game, time) {
  const scale = clamp(f.size / 87, .55, 1.65);
  for (const road of game.roads) {
    const end = extent(road);
    const left = road.life - road.age;
    if (!end || left <= 0) continue;
    c.save();
    c.translate(f.lip + f.sx * road.x, f.floor);
    const length = road.sound.length * f.sx;
    const y = -road.y * f.sy;
    c.globalAlpha = clamp(left * 3) * (left < 1.4 ? .72 + .28 * Math.cos(time * 16) : 1);
    if (road.kind === 'door') {
      const width = length * end;
      const h = Math.min(scale * 54, length * .23);
      const bounce = 8 * scale * Math.sin(end * Math.PI);
      glow(c, width / 2, y, width * .72, '#ffa52e', .42);
      c.drawImage(art.slab, -1, y - h * .38 - bounce, width + 2, h);
      c.fillStyle = '#fff4bd';
      c.fillRect(0, y - h * .34 - bounce, width, 2 * scale);
    } else if (road.kind === 'bird') {
      stairs(c, road, length, end, f.sy, scale, time);
    } else if (road.kind === 'bell') {
      spring(c, road, length * end, y, scale, time);
    } else {
      ribbon(c, road, length, end, f.sy, scale, time);
    }
    if (end < 1) {
      const front = -surface(road, end) * f.sy;
      glow(c, length * end, front, 52 * scale, road.sound.color, .95);
      sparkle(c, length * end, front, 17 * scale, '#fffcec');
    }
    c.restore();
  }
}

export function treble(c, x, y, size, time) {
  c.save();
  c.translate(x, y + size * .09 * Math.sin(3 * time));
  c.scale(size / 36, size / 36);
  glow(c, 0, 0, 39, '#ffc02f', .87);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-1, 5);
  c.lineTo(-1, -17);
  c.bezierCurveTo(2, -10, 18, -11, 10, 3);
  c.quadraticCurveTo(10, -3, 4, -4);
  c.lineTo(4, 9);
  c.bezierCurveTo(2, 21, -16, 18, -11, 10);
  c.quadraticCurveTo(-8, 4, -1, 5);
  stroke(c, '#683616', 5);
  stroke(c, '#fff5bb', 2);
  c.fillStyle = '#ffca32';
  c.fill();
  sparkle(c, 12, -14, 6 + 3 * Math.sin(5 * time), '#ffffdc');
  c.restore();
}
