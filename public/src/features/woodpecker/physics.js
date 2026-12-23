export const WIDTH = 720, HEIGHT = 864, LIMIT = 5;
export const BALL = 20, BUMPER = 32, STEP = 1 / 180;
export const SHOOTER = { x: 575, y: 616 };
const GRAVITY = 195, EJECT = 466;
const LEFT = 88, RIGHT = 632, TOP = 52;

const rail = (x, y, x2, y2, r = 15, flipper = false) => ({
  x, y, x2, y2, r, flipper, dx: x2 - x, dy: y2 - y,
});
const frame = [
  rail(464, 72, 614, 194), rail(516, 312, 516, 786, 12),
  rail(107, 614, 236, 700, 21, true), rail(492, 614, 363, 700, 21, true),
];
const star = (x, y, r = 34) => ({ x, y, r });

export const tables = [
  {
    name: 'The Hollow Oak', banks: 0, nest: { x: 296, y: 119 },
    rails: [...frame, rail(108, 188, 195, 81)],
    stars: [star(161, 365), star(426, 470)],
  },
  {
    name: 'Brass Rail Ricochet', banks: 1, nest: { x: 217, y: 122 },
    rails: [...frame, rail(307, 199, 307, 422, 17), rail(105, 465, 183, 535)],
    stars: [star(198, 298), star(426, 543)],
  },
  {
    name: 'The Grand Canopy', banks: 2, nest: { x: 345, y: 119 },
    rails: [...frame, rail(119, 206, 215, 274), rail(323, 239, 375, 325),
      rail(233, 422, 233, 539), rail(411, 516, 502, 441)],
    stars: [star(175, 123, 31), star(145, 393, 30), star(345, 579, 30)],
  },
];

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function newRun(index) {
  return {
    table: tables[index], phase: 'ready', holes: [], banks: 0,
    ball: { ...SHOOTER, vx: 0, vy: 0, spin: 0 },
    source: -1, clear: true, angle: 0, ticks: 0,
  };
}

export function copy(run) {
  return { ...run, ball: { ...run.ball }, holes: run.holes.map(h => ({ ...h })) };
}

// Rail end caps are round. The two flipper bats taper towards the drain.
function nearest(p, bar) {
  const { x, y, dx, dy, r, flipper } = bar;
  const t = clamp(((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy), 0, 1);
  return { x: x + t * dx, y: y + t * dy, r: flipper ? r - 10 * t : r };
}

export function canPeck(run, p) {
  const { table, holes } = run;
  if (holes.length >= LIMIT || run.phase === 'won' || run.phase === 'lost') return false;
  if (p.x < LEFT + 34 || p.x > RIGHT - 34 || p.y < TOP + 34 || p.y > 681) return false;
  if ((p.x > 516 && p.y > 264) || distance(p, table.nest) < 102) return false;
  return table.rails.every(bar => {
    const q = nearest(p, bar);
    return distance(q, p) >= q.r + 36;
  }) && table.stars.every(s => distance(s, p) >= s.r + 40) &&
    holes.every(h => distance(h, p) >= 76);
}

export function peck(run, p) {
  if (!canPeck(run, p)) return false;
  run.holes.push({ x: p.x, y: p.y, caught: false, lit: false });
  return true;
}

export function shoot(run) {
  if (run.phase === 'ready') {
    run.ball.vy = -548;
  } else if (run.phase === 'caught') {
    run.ball.vx = EJECT * Math.cos(run.angle);
    run.ball.vy = EJECT * Math.sin(run.angle);
    run.clear = false;
  } else return false;
  run.phase = 'rolling';
  run.ticks = 0;
  return true;
}

export function nestOpen(run) {
  return run.source !== -1 && run.banks >= run.table.banks;
}

// Low arc through the pointer, including the fall of the acorn under gravity.
export function angleTo(ball, p) {
  const x = p.x - ball.x, y = p.y - ball.y;
  const v2 = EJECT * EJECT;
  const disc = v2 * v2 - GRAVITY * (GRAVITY * x * x - 2 * y * v2);
  if (disc < 0) return Math.atan2(y, x);
  const time2 = 2 * (x * x + y * y) / (v2 + GRAVITY * y + Math.sqrt(disc));
  return Math.atan2(y - GRAVITY * time2 / 2, x);
}

function rebound(ball, p, radius, spring = false) {
  const x = ball.x - p.x, y = ball.y - p.y;
  const reach = BALL + radius;
  if (x * x + y * y >= reach * reach) return false;
  const length = Math.hypot(x, y) || 1;
  const nx = x / length, ny = y / length;
  ball.x = p.x + nx * reach;
  ball.y = p.y + ny * reach;
  const normal = ball.vx * nx + ball.vy * ny;
  if (normal >= 0) return false;
  const impulse = (spring ? Math.max(340, -normal * 1.08) : -normal * .89) - normal;
  ball.vx += impulse * nx;
  ball.vy += impulse * ny;
  if (spring) {
    const scale = Math.min(1, 575 / Math.hypot(ball.vx, ball.vy));
    ball.vx *= scale;
    ball.vy *= scale;
  }
  return spring || normal < -32;
}

function walls(b) {
  let hit = false;
  if (b.x < LEFT + BALL || b.x > RIGHT - BALL) {
    b.x = clamp(b.x, LEFT + BALL, RIGHT - BALL);
    hit = Math.abs(b.vx) > 32;
    b.vx *= -.91;
  }
  if (b.y < TOP + BALL) {
    b.y = TOP + BALL;
    hit = true;
    b.vy = Math.abs(b.vy) * .91;
  }
  if (b.x > 516 && b.y > SHOOTER.y) {
    b.y = SHOOTER.y;
    b.vy = -548;
    hit = true;
  }
  return hit;
}

// One fixed tick for both the live ball and the dotted forecast. Each tick
// moves less than a fifth of a radius, even after a spring impact.
export function step(run, onEvent) {
  if (run.phase !== 'rolling') return;
  const { ball: b, table, holes } = run;
  run.ticks++;
  b.vy += GRAVITY * STEP;
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;
  b.spin += (b.vx + b.vy * .56) * STEP / BALL;
  if (b.y >= 763 || run.ticks >= 14 / STEP) {
    run.phase = 'lost';
    onEvent?.('lost', b);
    return;
  }
  if (walls(b)) onEvent?.('rail', b);
  for (const bar of table.rails) {
    const q = nearest(b, bar);
    if (rebound(b, q, q.r)) onEvent?.('rail', b);
  }
  for (const s of table.stars) {
    if (rebound(b, s, s.r, true)) onEvent?.('star', s);
  }
  for (const [i, hole] of holes.entries()) {
    if (!hole.caught) {
      if (distance(b, hole) > 34) continue;
      run.source = i;
      run.phase = 'caught';
      hole.caught = true;
      Object.assign(b, { x: hole.x, y: hole.y, vx: 0, vy: 0 });
      run.angle = b.x < 300 ? -.86 : -2.28;
      onEvent?.('catch', hole);
      return;
    }
    // The new cap rises underneath the departing acorn, not in front of it.
    if (i === run.source && !run.clear) {
      run.clear = distance(b, hole) > BALL + BUMPER;
      continue;
    }
    if (!rebound(b, hole, BUMPER, true)) continue;
    if (i !== run.source && !hole.lit) {
      hole.lit = true;
      run.banks++;
      onEvent?.('bank', hole);
    } else onEvent?.('bump', hole);
  }
  if (nestOpen(run)) {
    if (distance(b, table.nest) <= 43) {
      run.phase = 'won';
      Object.assign(b, table.nest, { vx: 0, vy: 0 });
      onEvent?.('won', b);
    }
  } else if (rebound(b, table.nest, 42)) onEvent?.('locked', b);
}

export function forecast(run, seconds = 3.2) {
  const sim = copy(run);
  if (sim.phase !== 'rolling') shoot(sim);
  const points = [{ ...sim.ball }];
  let bounces = 0;
  const mark = type => {
    if (sim.phase === 'rolling') bounces++;
    points.push({ ...sim.ball, type });
  };
  for (let i = 0; i < seconds / STEP && sim.phase === 'rolling' && bounces < 4; i++) {
    step(sim, mark);
    if (distance(points.at(-1), sim.ball) >= 17) points.push({ ...sim.ball });
  }
  return { points, phase: sim.phase };
}
