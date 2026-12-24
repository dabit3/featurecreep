import { angle, clamp, height, neighbors, stepsPerTurn } from './lift.js';

export const depth = 62;
const iron = '#183835';
const gold = '#ffdb89';

export function gradient(c, x, y, dx, dy, ...stops) {
  const g = c.createLinearGradient(x, y, x + dx, y + dy);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

function edge(c, x1, y1, x2, y2, width, color) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function panel(c, color, ...points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function screw(c, top, bottom, position) {
  const metal = gradient(c, -24, 0, 48, 0, '#361908', '#b87128', '#ffe198',
    '#ce8129', '#67340d', '#38190c', '#966132');
  c.fillStyle = metal;
  c.fillRect(-24, top, 48, bottom - top);
  const pitch = 39;
  const offset = -position * (8 + pitch / stepsPerTurn);
  for (let y = offset + Math.ceil((top - offset) / pitch) * pitch; y < bottom; y += pitch) {
    edge(c, -24, y + 26, 24, y + 4, 13, '#341f15');
    edge(c, -24, y + 22, 24, y, 10, metal);
    edge(c, -26, y + 19, 24, y - 4, 2, gold);
  }
}

// The same bearing and pitch place the top of a tread and its handrail.
function tread(c, step, radius, light) {
  const { a, y, z, color, lit } = step;
  const u = a - angle * .49;
  const v = a + angle * .49;
  const x1 = Math.sin(u) * radius, x2 = Math.sin(v) * radius;
  const y1 = y + Math.cos(u) * depth, y2 = y + Math.cos(v) * depth;
  const x = Math.sin(a) * radius;
  const outer = y + z * depth;
  const shadow = z < 0 ? '#34180bb0' : '#2c18104a';
  const dx = Math.sin(a) * 21;
  const dy = y + z * 6;

  // Cast iron truss and the painted timber toe and riser.
  edge(c, dx, dy + 44, x * .92, outer + 14, 7, iron);
  edge(c, dx, dy + 42, x * .92, outer + 12, 1.8, '#c29056');
  panel(c, '#361c10', dx, dy + 20, x1, y1 + 20, x2, y2 + 20, dx, dy);
  const face = x1 * x1 > x2 * x2 ? [x1, y1] : [x2, y2];
  panel(c, color, dx, dy, ...face, face[0], face[1] + 16, dx, dy + 16);
  panel(c, shadow, dx, dy, ...face, face[0], face[1] + 16, dx, dy + 16);
  panel(c, color, dx, dy, x1, y1, x2, y2);
  panel(c, lit ? '#fff8a933' : z < 0 ? '#251b1d66' : light, dx, dy, x1, y1, x2, y2);
  edge(c, dx, dy, ...face, lit ? 3 : 1.5, lit ? gold : '#ffe8b284');
  if (z > 0) {
    panel(c, color, x1, y1, x2, y2, x2, y2 + 17, x1, y1 + 17);
    panel(c, light, x1, y1, x2, y2, x2, y2 + 17, x1, y1 + 17);
    edge(c, x1, y1 + 4, x2, y2 + 4, 3, '#3015044a');
    edge(c, x1, y1 + 16, x2, y2 + 16, 3, '#673514');
    edge(c, x1, y1 + 14, x2, y2 + 14, 1.3, '#ffc466');
    edge(c, x1, y1, x2, y2, lit ? 4 : 2, lit ? '#fff6b7' : '#ffe1a4');
    c.fillStyle = gold;
    c.beginPath();
    c.arc((x1 + x2) / 2, (y1 + y2) / 2 + 8, 2.3, 0, 2 * Math.PI);
    c.fill();
  }
}

function rail(c, { a, y, z }, radius) {
  const x = Math.sin(a) * radius;
  const base = y + z * depth;
  const top = base - 76;
  const x2 = Math.sin(a + angle) * radius;
  const y2 = y - 93 + Math.cos(a + angle) * depth;
  edge(c, x, base, x, top, 5.6, '#112520');
  edge(c, x - 1.3, base, x - 1.3, top, 1.5, '#ac965c');
  if (Math.abs(x2 - x) > 21) {
    c.save();
    c.transform((x2 - x) / 100, (y2 - top) / 100, 0, 1, x, top);
    c.beginPath();
    c.moveTo(0, 58);
    c.bezierCurveTo(0, 29, 65, 65, 48, 24);
    c.bezierCurveTo(32, -10, 7, 35, 31, 30);
    c.moveTo(100, 15);
    c.bezierCurveTo(100, 47, 31, 4, 51, 50);
    c.bezierCurveTo(66, 80, 93, 46, 71, 45);
    c.strokeStyle = iron;
    c.lineWidth = 4.5;
    c.stroke();
    c.restore();
  }
  edge(c, x, top, x2, y2, 11, '#3b1c0e');
  edge(c, x, top - 2, x2, y2 - 2, 6, '#985024');
  edge(c, x, top - 4, x2, y2 - 4, 2, z > 0 ? '#ffe095' : '#b57f41');
  c.fillStyle = '#c9954c';
  c.fillRect(x - 4.5, base - 10, 9, 8);
}

export function staircase(c, state, radius, top, bottom) {
  const { position, doors, next } = state;
  const steps = [];
  const start = Math.floor((-bottom - position * 8 - 80) / 17);
  const end = Math.ceil((-top - position * 8 + depth) / 17);
  let match;
  for (let i = start; i <= end; i++) {
    const a = (i - position) * angle;
    const y = -height(i, position);
    const z = Math.cos(a);
    const door = doors.find(d => d.tread === i);
    const paint = neighbors[Math.floor(Math.abs(i) / 2) % neighbors.length];
    const step = {
      a, y, z, color: door?.color ?? (i % 2 ? paint.color : '#b6763e'),
      lit: next && door === next,
    };
    if (step.lit) match = step;
    steps.push(step);
  }
  steps.sort((a, b) => a.z - b.z);
  c.save();
  c.lineCap = 'round';
  c.beginPath();
  c.rect(-radius - 12, top, radius * 2 + 24, bottom - top);
  c.clip();
  const light = gradient(c, -radius, 0, 2 * radius, 0, '#3a1c0c33', '#ffe99e2b', '#22140755', '#ffca791f', '#48250935');
  for (const step of steps) {
    if (step.z >= 0) continue;
    tread(c, step, radius, light);
    rail(c, step, radius);
  }
  screw(c, top, bottom, position);
  for (const step of steps) if (step.z >= 0) tread(c, step, radius, light);
  for (const step of steps) if (step.z >= 0) rail(c, step, radius);
  c.restore();
  if (!match || Math.abs(next.stop - position) > stepsPerTurn / 2) return;
  const glow = clamp(1 - Math.abs(next.stop - position) / 6);
  const x = Math.sin(match.a) * radius;
  const y = match.y + depth * match.z;
  c.save();
  c.globalAlpha = glow;
  edge(c, x * .45, match.y + depth * match.z * .45 + 6, x, y + 6, 22, '#ffe899');
  edge(c, x * .45, match.y + depth * match.z * .45 + 6, x, y + 6, 15, next.color);
  c.restore();
  return { x, y, glow };
}
