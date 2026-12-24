import { HEIGHT, TAU, WIDTH } from './geometry.js';

export function circle(c, x, y, radius, fill, stroke, width = 1) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

export function line(c, points, color, width = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function glow(c, x, y, radius, inner, outer) {
  const fill = c.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, inner);
  fill.addColorStop(1, outer);
  circle(c, x, y, radius, fill);
}

function grid(c) {
  for (let x = 0; x <= WIDTH; x += 20) {
    line(c, [[x, 0], [x, HEIGHT]], x % 100 ? '#99c2cc16' : '#9ec9d52c');
  }
  for (let y = 0; y <= HEIGHT; y += 20) {
    line(c, [[0, y], [WIDTH, y]], y % 100 ? '#99c2cc16' : '#9ec9d52c');
  }
  for (let x = 100; x < WIDTH; x += 100) {
    for (let y = 100; y < HEIGHT; y += 100) {
      line(c, [[x - 4, y], [x + 4, y]], '#c1e0e04a', 1.4);
      line(c, [[x, y - 4], [x, y + 4]], '#c1e0e04a', 1.4);
    }
  }
}

function ruler(c, w, h) {
  c.font = '500 11px "GC Mono", monospace';
  c.textAlign = 'center';
  c.fillStyle = '#a2bfcb9e';
  for (let i = 20; i <= w - 20; i += 5) {
    const major = i % 100 === 0, mid = i % 20 === 0;
    const length = major ? 15 : mid ? 10 : 5;
    const color = major ? '#c9ebf3a1' : mid ? '#aedce776' : '#85b4be55';
    line(c, [[i, 0], [i, length]], color, major ? 1.6 : 1);
    line(c, [[i, h], [i, h - length]], color, major ? 1.6 : 1);
    if (major) c.fillText(String(i / 10), i, 29);
  }
}

function tracks(c, mine) {
  const { x, y, r, orbit, speed } = mine;
  c.save();
  c.translate(x, y);
  if (!orbit) {
    // Fixed mounts have four separate jaws instead of a circular guide.
    c.rotate(Math.PI / 4);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      line(c, [[r + 3, -8], [r + 3, 8]], '#100e13', 4);
      line(c, [[r + 3, -7], [r + 3, 7]], '#ca7862', 1.6);
      line(c, [[r + 7, 0], [r + 12, 0]], '#ea8975a3', 2);
    }
    c.restore();
    return;
  }
  circle(c, 0, 0, orbit, null, '#060b1280', r * 2);
  for (const edge of [orbit - r, orbit + r]) {
    circle(c, 0, 1.6, edge, null, '#b4d6df38', 1.4);
    circle(c, 0, 0, edge, null, '#060e18cc', 2);
  }
  for (let i = 0; i < 120; i++) {
    c.rotate(TAU / 120);
    const notch = i % 10 === 0;
    line(c, [[orbit + r + 2, 0], [orbit + r + (notch ? 11 : 5), 0]],
      notch ? '#b0d4de80' : '#b0d4de32', notch ? 1.8 : 1);
  }
  circle(c, 0, 0, orbit, null, '#090f17dd', 5);
  c.setLineDash([orbit * TAU / 48 * .59, orbit * TAU / 48 * .41]);
  circle(c, 0, 0, orbit, null, '#a3b9c3bc', 2.2);
  c.setLineDash([]);
  c.scale(1, Math.sign(speed));
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    line(c, [[orbit, -14], [orbit, 12]], '#101d27', 13);
    for (const k of [-5, 3]) {
      line(c, [[orbit - 6, k - 4], [orbit, k + 2], [orbit + 6, k - 4]], '#e1bd87', 2.5);
    }
  }
  circle(c, 0, 0, 11, '#08111965', '#88aec469', 1.2);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    line(c, [[5, 0], [19, 0]], '#8eb8ca8c', 1.4);
  }
  circle(c, 0, 0, 2, '#9dc0c9');
  c.restore();
}

// Engrave the static layer only on a resize or course change.
export function engrave(c, course, slate, tall) {
  const w = tall ? HEIGHT : WIDTH, h = tall ? WIDTH : HEIGHT;
  c.save();
  c.drawImage(slate, 0, 0, WIDTH, HEIGHT);
  grid(c);
  const guides = new Set();
  for (const mine of course.mines) {
    const id = [mine.x, mine.y, mine.orbit].join(':');
    if (!guides.has(id)) tracks(c, mine);
    guides.add(id);
  }
  if (tall) c.transform(0, 1, 1, 0, 0, 0);
  c.save();
  ruler(c, w, h);
  c.translate(0, h);
  c.rotate(-Math.PI / 2);
  ruler(c, h, w);
  c.restore();
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(i & 1 ? w : 0, i & 2 ? h : 0);
    c.scale(i & 1 ? -1 : 1, i & 2 ? -1 : 1);
    line(c, [[9, 32], [9, 9], [32, 9]], '#f4cf8c', 2.5);
    c.restore();
  }
  c.restore();
}
