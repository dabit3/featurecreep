export const HZ = 120;
export const GRIP = 1.46;
export const QUARTER = Math.PI / 2;
export const SILL = 0.3;
export const BAY = 2.8;
export const GOLD = -1;
export const DEVIN = 1;
const dt = 1 / HZ;
const speed = 2.7;
const turnTime = 0.88;
// Signed centre on the carrying bar, half length, half width. The forks
// overlap the sofa's footprint; both narrower chassis still have to clear.
const parts = [[0, 1.1, 0.46], [GOLD * GRIP, 0.33, 0.395], [DEVIN * GRIP, 0.33, 0.395]];

export function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(x, hi));
}

function wall(kind, x, y, width, depth) {
  return { kind, x: x + width / 2, y: y + depth / 2, w: width / 2, h: depth / 2 };
}

export function barriers({ width, depth, gap, door, fixtures }) {
  return [
    wall('jamb', -1, -SILL, door - gap / 2 + 1, SILL),
    wall('jamb', door + gap / 2, -SILL, width - door - gap / 2 + 1, SILL),
    wall('ship', door - BAY / 2 - 1, -5, 1, 5 - SILL),
    wall('ship', door + BAY / 2, -5, 1, 5 - SILL),
    wall('ship', door - BAY / 2, -5.8, BAY, 1),
    wall('wall', -1, 0, 1, depth),
    wall('wall', width, 0, 1, depth),
    wall('wall', -1, depth, width + 2, 1),
    ...fixtures.map(fixture => wall(...fixture)),
  ];
}

export function startMove(plan) {
  return {
    plan, walls: barriers(plan), x: plan.start[0], y: plan.start[1], angle: 0,
    pin: DEVIN, pivot: null, vx: 0, vy: 0, ticks: 0, dings: 0,
    moving: false, phase: 'ready', impact: null, guiding: false,
  };
}

export function grip({ x, y, angle }, end) {
  return { x: x + Math.cos(angle) * end * GRIP, y: y + Math.sin(angle) * end * GRIP };
}

// Separating axes of each moving rectangle and each axis-aligned wall.
// Test both jambs, not just the endpoints or the pose after a quarter turn.
export function contact(walls, x, y, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const ac = Math.abs(c), as = Math.abs(s);
  for (const [offset, w, h] of parts) {
    const px = x + c * offset, py = y + s * offset;
    for (const b of walls) {
      const dx = px - b.x, dy = py - b.y;
      if (Math.abs(dx) >= b.w + w * ac + h * as - 1e-8 ||
          Math.abs(dy) >= b.h + w * as + h * ac - 1e-8 ||
          Math.abs(dx * c + dy * s) >= w + b.w * ac + b.h * as - 1e-8 ||
          Math.abs(dy * c - dx * s) >= h + b.w * as + b.h * ac - 1e-8) continue;
      return {
        kind: b.kind, end: Math.sign(offset),
        x: b.x + clamp(dx, -b.w, b.w), y: b.y + clamp(dy, -b.h, b.h),
      };
    }
  }
  return null;
}

export function remaining(move) {
  return Math.max(0, move.plan.seconds - move.ticks / HZ);
}

export function awards(move) {
  if (move.phase !== 'loaded') return 0;
  return 1 + Number(!move.dings) + Number(remaining(move) >= move.plan.seconds / 2);
}

export function swap(move) {
  if (move.pivot || !['ready', 'carry'].includes(move.phase)) return false;
  move.pin *= -1;
  return true;
}

export function turn(move, direction) {
  if (move.pivot || !['ready', 'carry'].includes(move.phase)) return false;
  move.phase = 'carry';
  move.vx = move.vy = 0;
  move.pivot = {
    at: grip(move, move.pin), from: move.angle, direction,
    progress: 0, reversing: false,
  };
  return true;
}

function bump(move, hit) {
  if (move.impact && move.ticks - move.impact.tick < HZ * 0.45) return;
  move.impact = { ...hit, tick: move.ticks };
  move.dings++;
}

function rotate(move) {
  const p = move.pivot;
  const t = clamp(p.progress + (p.reversing ? -1 : 1) * dt / turnTime, 0, 1);
  const angle = p.from + p.direction * QUARTER * t * t * (3 - 2 * t);
  const x = p.at.x - move.pin * GRIP * Math.cos(angle);
  const y = p.at.y - move.pin * GRIP * Math.sin(angle);
  const hit = contact(move.walls, x, y, angle);
  if (hit && !p.reversing) {
    // Retrace the clear arc with the same brake held. A tight corner can
    // never strand the crew partway through a turn.
    p.reversing = true;
    bump(move, hit);
    return;
  }
  move.angle = angle;
  move.x = x;
  move.y = y;
  p.progress = t;
  if (t === 1 || t === 0) {
    move.angle = Math.round(angle / QUARTER) % 4 * QUARTER;
    move.pivot = null;
  }
}

// Preview the same swept path a real turn will take, including the forks
// swinging past a corner even when both perpendicular poses would fit.
export function preview(move, direction) {
  const trial = { ...move };
  if (!turn(trial, direction)) return null;
  const points = [grip(trial, -trial.pin)];
  while (trial.pivot) {
    rotate(trial);
    if (trial.pivot?.reversing) return { points, clear: false };
    points.push(grip(trial, -trial.pin));
  }
  return { points, clear: true };
}

// Evaluate both buttons once per resting pose. A brake swap can change
// the entire swept area even though the furniture hasn't moved.
export function paths(move, previous) {
  if (move.moving || move.pivot || !['ready', 'carry'].includes(move.phase)) return null;
  const { plan, x, y, angle, pin } = move;
  if (previous && previous.plan === plan && previous.x === x && previous.y === y &&
      previous.angle === angle && previous.pin === pin) return previous;
  const left = preview(move, -1), right = preview(move, 1);
  const other = { ...move, pin: -pin };
  const swapClear = !left.clear && !right.clear &&
    (preview(other, -1).clear || preview(other, 1).clear);
  return { plan, x, y, angle, pin, left, right, swapClear };
}

function drive(move, input) {
  const { door, gap } = move.plan;
  const scale = speed / Math.max(1, Math.hypot(input.x, input.y));
  const delta = door - move.x;
  const lengthwise = Math.abs(Math.cos(move.angle)) < 0.01;
  // Devin can ease the far end into the frame once the player has turned
  // lengthwise and lined it up. Sideways input always overrides the assist.
  move.guiding = input.y < 0 && Math.abs(input.x) < 0.12 && lengthwise &&
    move.y < 3.1 && Math.abs(delta) < gap / 2 - 0.12;
  const accel = 20 * dt;
  const targetX = move.guiding ? clamp(delta * 12, -1.85, 1.85) : input.x * scale;
  const wait = move.guiding && move.y < 2 && Math.abs(delta) > Math.max(0.002, gap / 2 - 0.475);
  move.vx += clamp(targetX - move.vx, -accel, accel);
  move.vy += clamp((wait ? 0 : input.y * scale) - move.vy, -accel, accel);
  const nx = move.x + move.vx * dt;
  const ny = move.y + move.vy * dt;
  const xHit = move.vx && contact(move.walls, nx, move.y, move.angle);
  if (xHit) move.vx = 0;
  else move.x = nx;
  const yHit = move.vy && contact(move.walls, move.x, ny, move.angle);
  if (yHit) move.vy = 0;
  else move.y = ny;
  const hit = xHit || yHit;
  if (hit && !move.blocked && !wait) bump(move, hit);
  move.blocked = !!hit;
}

function aboard(move) {
  const c = Math.abs(Math.cos(move.angle)), s = Math.abs(Math.sin(move.angle));
  return parts.every(([offset, w, h]) =>
    move.y + (Math.abs(offset) + w) * s + h * c <= -SILL);
}

export function step(move, input) {
  if (move.phase === 'ready' && (input.x || input.y)) move.phase = 'carry';
  if (move.phase !== 'carry') return;
  move.ticks++;
  if (move.ticks >= move.plan.seconds * HZ) {
    move.phase = 'dawn';
    return;
  }
  if (move.pivot) {
    move.guiding = move.blocked = false;
    rotate(move);
  } else {
    drive(move, input);
  }
  move.moving = !!move.pivot || Math.hypot(move.vx, move.vy) > 0.01;
  if (aboard(move)) move.phase = 'loaded';
}
