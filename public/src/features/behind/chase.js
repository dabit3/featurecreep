export const HZ = 120;
export const DELAY = 5 * HZ;
export const WIDTH = 16;
export const HEIGHT = 10;
export const CAT = 0.38;
export const WARNING = HZ;
const SPEED = 4.5;
const HISTORY = DELAY + 1;

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Save the resolved pose, including stops, slides and gait. Replaying inputs
// instead would make the double diverge when new dolls land on the floor.
export function poseAt(run, tick) {
  return tick < 0 || tick > run.tick || tick < run.tick - DELAY
    ? null : run.poses[tick % HISTORY];
}

function place(random, margin, accepts) {
  for (let i = 0; i < 80; i++) {
    const p = {
      x: margin + (WIDTH - 2 * margin) * random(),
      y: margin + (HEIGHT - 2 * margin) * random(),
    };
    if (accepts(p)) return p;
  }
  // Even a crowded board or a constant random source must terminate.
  for (let y = margin; y <= HEIGHT - margin; y += 0.5) {
    for (let x = margin; x <= WIDTH - margin; x += 0.5) {
      if (accepts({ x, y })) return { x, y };
    }
  }
  return null;
}

function coinFor(run) {
  return place(run.random, 0.82, p =>
    distance(p, run.cat) > 3.5 &&
    (!run.shadow || distance(p, run.shadow) > 1.45) &&
    run.dolls.every(d => distance(p, d) > d.r + 0.92));
}

function clearRoute(run, p, radius) {
  // Check the upcoming path of the shadow, including the space between samples.
  for (let i = run.tick; i >= Math.max(0, run.tick - DELAY); i -= 10) {
    if (distance(p, poseAt(run, i)) < radius + CAT + 0.4) return false;
  }
  return true;
}

function addDoll(run, initial = false) {
  const r = 0.6 + 0.18 * run.random();
  const p = place(run.random, r + 1.1, p =>
    distance(run.cat, p) > 2.35 && distance(run.coin, p) > r + 1.05 &&
    (!initial || segmentDistance(p, run.cat, run.coin) > r + CAT + 0.3) &&
    // Leave a cat-sized lane between any two dolls and around the perimeter.
    run.dolls.every(d => distance(p, d) > d.r + r + 1.13) &&
    clearRoute(run, p, r));
  if (!p) return;
  const lands = initial ? -HZ : run.tick + WARNING;
  run.dolls.push({ ...p, r, lands, hit: -HZ, solid: initial });
}

export function newRun(random = Math.random) {
  const cat = { x: WIDTH / 2, y: HEIGHT / 2, angle: Math.PI / 2, stride: 0, moving: false };
  const run = {
    random, cat, tick: 0, shadow: null, score: 0, lost: null, dolls: [],
    poses: Array.from({ length: HISTORY }, () => ({ ...cat })),
    marks: [], nextPrint: 0.3, nextDoll: 2 * HZ,
  };
  run.coin = coinFor(run);
  for (let i = 0; i < 3; i++) addDoll(run, true);
  return run;
}

function updateDolls(run, emit) {
  for (const d of run.dolls) {
    if (run.tick !== d.lands) continue;
    if (clearRoute(run, d, d.r)) {
      d.solid = true;
      emit('land', d);
    } else {
      // Crossing the warning clears it; never materialize on either cat.
      run.dolls.splice(run.dolls.indexOf(d), 1);
    }
    break;
  }
  if (run.tick >= run.nextDoll) {
    if (run.dolls.length >= 9) emit('vanish', run.dolls.shift());
    addDoll(run);
    run.nextDoll += Math.round(HZ * (Math.max(1.5, 2.9 - run.score * 0.07) + run.random()));
  }
}

function move(run, input, emit) {
  const c = run.cat;
  const dx = input.to ? input.to.x - c.x : input.x;
  const dy = input.to ? input.to.y - c.y : input.y;
  const length = Math.hypot(dx, dy);
  c.moving = false;
  if (length < 0.001) return;
  const speed = input.to ? Math.min(SPEED / HZ, length) : SPEED / HZ;
  let x = c.x + dx * speed / length;
  let y = c.y + dy * speed / length;
  for (const d of run.dolls) {
    if (!d.solid) continue;
    const gap = Math.hypot(x - d.x, y - d.y);
    if (gap >= d.r + CAT) continue;
    x = d.x + (x - d.x) * (d.r + CAT) / gap;
    y = d.y + (y - d.y) * (d.r + CAT) / gap;
    if (run.tick - d.hit > HZ / 2) {
      d.hit = run.tick;
      emit('bump', d);
    }
  }
  x = clamp(x, CAT, WIDTH - CAT);
  y = clamp(y, CAT, HEIGHT - CAT);
  const delta = Math.hypot(x - c.x, y - c.y);
  const turn = Math.atan2(dy, dx) - c.angle;
  c.angle += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.29, 0.29);
  c.moving = delta > 0.001;
  c.stride += delta;
  c.x = x;
  c.y = y;
  if (c.stride >= run.nextPrint) {
    const mark = { x, y, tick: run.tick, angle: c.angle, side: run.marks.at(-1)?.side === 1 ? -1 : 1 };
    run.marks.push(mark);
    run.nextPrint += 0.54;
    emit('step', mark);
  }
}

function segmentDistance(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  const t = squared ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / squared, 0, 1) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function step(run, input, emit = () => {}) {
  if (run.lost) return;
  const before = poseAt(run, run.tick);
  // The oldest slot will become this tick's pose. Keep the relative
  // position first so a grazing pass between samples still registers.
  const separation = run.shadow && { x: before.x - run.shadow.x, y: before.y - run.shadow.y };
  run.tick++;
  move(run, input, emit);
  const { cat, tick } = run;
  Object.assign(run.poses[tick % HISTORY], cat);
  run.shadow = poseAt(run, tick - DELAY);
  if (run.marks.length && tick - run.marks[0].tick >= DELAY) run.marks.shift();
  if (run.shadow) {
    if (!separation) emit('awaken', run.shadow);
    const gap = separation
      ? segmentDistance({ x: 0, y: 0 }, separation, { x: cat.x - run.shadow.x, y: cat.y - run.shadow.y })
      : distance(cat, run.shadow);
    if (gap <= CAT * 2) {
      const toward = (cat.x - before.x) * (run.shadow.x - before.x) +
        (cat.y - before.y) * (run.shadow.y - before.y);
      run.lost = toward > 0.001 ? 'crossed' : 'caught';
      emit(run.lost, cat);
      return;
    }
  }
  if (segmentDistance(run.coin, before, cat) <= CAT + 0.43) {
    const grabbed = run.coin;
    run.score++;
    run.coin = coinFor(run);
    emit('coin', grabbed);
  }
  updateDolls(run, emit);
}
