import { ground, runner, stride } from './journey.js';

// Atlas rectangles and pivot points in the hand's rest pose.
const sleeve = [0, 0, 610, 380, 565, 120];
const palm = [0, 380, 490, 260, 435, 65];
const middle = {
  base: [3, 33], lengths: [111, 121], angles: [.568, 1.751],
  upper: [620, 150, 162, 132, 38, 38], lower: [928, 0, 90, 180, 57, 33],
};
const index = {
  base: [0, 0], lengths: [120, 124], angles: [.359, 1.096],
  upper: [620, 0, 170, 140, 25, 65], lower: [800, 0, 120, 180, 37, 37],
};

function piece(ctx, atlas, [u, v, w, h, px, py], x, y, angle, length = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(length, 1);
  ctx.drawImage(atlas, 1.5 * u, 1.5 * v, 1.5 * w, 1.5 * h, -px, -py, w, h);
  ctx.restore();
}

function finger(ctx, atlas, digit, x, y) {
  const [bx, by] = digit.base;
  const [a, b] = digit.lengths;
  const dx = x - bx, dy = y - by;
  const reach = Math.hypot(dx, dy);
  // Solve the two moving joints from the planted pad back to the knuckle.
  const scale = Math.max(1, reach / (a + b - 1));
  const d = reach / scale;
  const bend = Math.acos(Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  const angle = Math.atan2(dy, dx) - bend;
  const kx = a * Math.cos(angle), ky = a * Math.sin(angle);
  const curl = Math.atan2(dy / scale - ky, dx / scale - kx);
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(scale, scale);
  piece(ctx, atlas, digit.lower, kx, ky, curl - digit.angles[1]);
  piece(ctx, atlas, digit.upper, 0, 0, angle - digit.angles[0]);
  ctx.restore();
}

export function drawHand(ctx, atlas, run, body) {
  const { tips, jump, arc, bounce } = body;
  const cycle = run.distance * 2 * Math.PI / stride;
  const size = .475;
  const x = runner - 40 + 22 * arc + 2 * Math.sin(cycle);
  const y = ground - 103 - jump + bounce + run.power * 6;
  const tilt = .02 + .026 * Math.sin(cycle * 2) - .17 * arc;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  function drawDigit(digit, tip) {
    const dx = (tip.x - x) / size, dy = (tip.y - y) / size;
    finger(ctx, atlas, digit, c * dx + s * dy, c * dy - s * dx);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(size, size);
  ctx.fillStyle = '#17202a';
  ctx.beginPath();
  ctx.ellipse(-303, 26, 25, 96, -.11 - .19 * arc, 0, 2 * Math.PI);
  ctx.fill();
  drawDigit(middle, tips[0]);
  piece(ctx, atlas, palm, 0, 0, 0);
  drawDigit(index, tips[1]);
  piece(ctx, atlas, sleeve, -309, 17 - 7 * arc, -.045 - .207 * arc - tilt, 1.65);
  ctx.restore();
}
