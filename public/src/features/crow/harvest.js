export const LIMIT = 60;
export const PAR = 20;
export const CAPACITY = 3;
export const BARN = { x: 50, y: 0 };
export const HEIGHT = 74;
export const CORN = [
  { x: 29, y: 19 }, { x: 71, y: 19 },
  { x: 17, y: 42 }, { x: 83, y: 42 },
  { x: 30, y: 65 }, { x: 70, y: 65 },
];
export const PERCHES = [
  { x: 0, y: 22, side: 1, offset: 1.1, period: 5.7 },
  { x: 100, y: 29, side: -1, offset: .67, period: 6.2 },
];
export const GAZE = { radius: 72, halfAngle: .325, sweep: 3.65, turn: .55 };
export const FLIGHT = .55;
export const RETURN = .43;
export const SWOOP = 1.6;
export const PECK = 3.6;
const SPEED = 16;

export const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const fieldPoint = (x, y) => ({ x: clamp(x, 3, 97), y: clamp(y, 0, HEIGHT) });

// Angles are relative to the inward-facing horizontal of each perch.
// The renderer and the freeze test consume the same sweep, including turns.
export function scan(perch, time) {
  const t = time + perch.offset;
  const phase = t % perch.period;
  const sign = Math.floor(t / perch.period) % 2 ? -1 : 1;
  const progress = Math.min(phase / GAZE.sweep, 1);
  const angle = .12 + sign * (progress * 1.92 - .96);
  if (phase < GAZE.sweep) return { mode: 'watch', angle, sign, progress };
  if (perch.period - phase < GAZE.turn) {
    return { mode: 'turn', angle, progress: 1 - (perch.period - phase) / GAZE.turn };
  }
  return { mode: 'away', progress: (phase - GAZE.sweep) / GAZE.turn };
}

export function covers(perch, view, point) {
  if (view.mode !== 'watch' || distance(perch, point) > GAZE.radius) return false;
  const bearing = Math.atan2(point.y - perch.y, (point.x - perch.x) * perch.side);
  return Math.abs(bearing - view.angle) <= GAZE.halfAngle;
}

export function newShift() {
  const state = {
    phase: 'ready', time: 0, player: { x: 50, y: 55 }, facing: 1,
    walking: false, steps: 0, target: null, watchers: [], views: [],
    ears: [...CORN], carried: 0, stored: 0, hat: null, attack: null,
    fleeing: null, throws: 0, events: [],
  };
  updateViews(state);
  return state;
}

function updateViews(s) {
  s.watchers = [];
  s.views = PERCHES.map((p, i) => {
    if (s.attack?.bird === i) return { mode: 'peck' };
    if (s.fleeing?.bird === i) return { mode: 'flee' };
    if (s.hat?.lured.has(i)) return { mode: 'lured' };
    const view = scan(p, s.time);
    if (covers(p, view, s.player)) s.watchers.push(i);
    return view;
  });
}

function closest(points, to) {
  return points.reduce((a, b) => distance(a, to) <= distance(b, to) ? a : b);
}

export function autoAim(s) {
  if (s.watchers.length === PERCHES.length) {
    return { x: 50, y: s.player.y > 25 ? 14 : 37 };
  }
  const p = PERCHES[s.watchers[0]] ?? closest(PERCHES, s.player);
  return { x: p.x + 10 * p.side, y: s.player.y > 35 ? 7 : 64 };
}

export function begin(s) {
  if (s.phase === 'ready') s.phase = 'playing';
}

export function walkTo(s, point) {
  begin(s);
  if (s.phase === 'playing') s.target = fieldPoint(point.x, point.y);
}

export function distracted(to) {
  const near = closest(PERCHES, to);
  const lured = new Set();
  PERCHES.forEach((p, i) => {
    if (p === near || distance(p, to) <= 55) lured.add(i);
  });
  return lured;
}

export function toss(s, point = autoAim(s)) {
  begin(s);
  if (s.phase !== 'playing' || s.hat) return;
  const to = fieldPoint(point.x, point.y);
  s.hat = { from: { ...s.player }, to, age: 0, lured: distracted(to), nextAttack: SWOOP, returning: false };
  s.throws++;
  s.events.push({ type: 'throw' });
  updateViews(s);
}

function shoo(s) {
  if (!s.attack) return;
  s.events.push({ type: 'shoo', ...s.attack });
  s.fleeing = { ...s.attack, start: s.time };
  s.attack = null;
}

export function recall(s) {
  if (s.phase !== 'playing' || !s.hat || s.hat.returning) return;
  shoo(s);
  s.hat.returning = true;
  s.hat.calledAt = s.hat.age;
  s.events.push({ type: 'recall' });
  updateViews(s);
}

function guardCorn(s) {
  const h = s.hat;
  if (!h) return;
  if (h.returning) {
    if (h.age - h.calledAt >= RETURN) s.hat = null;
    return;
  }
  if (h.age >= FLIGHT && distance(s.player, h.to) < 5.3) {
    shoo(s);
    s.hat = null;
    s.events.push({ type: 'pickup' });
    return;
  }
  if (!s.attack && h.age >= h.nextAttack && s.ears.length) {
    // The bird that wasn't distracted breaks for its nearest unpicked ear.
    // If both followed the hat, the more distant one loses interest first.
    const bird = distance(PERCHES[0], h.to) > distance(PERCHES[1], h.to) ? 0 : 1;
    s.attack = { bird, ear: closest(s.ears, PERCHES[bird]), at: s.time };
    s.events.push({ type: 'warning', ...s.attack });
  }
  if (s.attack && s.time - s.attack.at >= PECK) {
    s.ears.splice(s.ears.indexOf(s.attack.ear), 1);
    finish(s, 'stolen');
  }
}

function harvest(s) {
  const ear = s.ears.find(p => distance(p, s.player) <= 5.8);
  if (ear && s.carried < CAPACITY) {
    s.ears.splice(s.ears.indexOf(ear), 1);
    s.carried++;
    s.events.push({ type: 'harvest', ear });
    if (s.attack?.ear === ear) {
      shoo(s);
      s.hat.nextAttack = s.hat.age + SWOOP;
    }
  }
  if (s.carried && distance(s.player, BARN) <= 8) {
    s.stored += s.carried;
    s.events.push({ type: 'deposit', amount: s.carried });
    s.carried = 0;
    if (s.stored === CORN.length) finish(s, 'won');
  }
}

function finish(s, result) {
  s.phase = result;
  s.walking = false;
  s.target = null;
  s.events.push({ type: result });
}

function move(s, axis, dt) {
  s.walking = false;
  if (s.watchers.length) return;
  const p = s.player;
  const dx = s.target ? s.target.x - p.x : axis.x;
  const dy = s.target ? s.target.y - p.y : axis.y;
  const length = Math.hypot(dx, dy);
  if (!length) {
    s.target = null;
    return;
  }
  const step = Math.min(SPEED * dt, length);
  const next = fieldPoint(p.x + dx / length * step, p.y + dy / length * step);
  if (s.target && step === length) s.target = null;
  if (distance(p, next) < .00001) return;
  s.walking = true;
  if (Math.abs(dx) > .01) s.facing = Math.sign(dx);
  s.player = next;
  s.steps += step;
}

export function advance(s, seconds, axis = { x: 0, y: 0 }) {
  if (axis.x || axis.y) {
    begin(s);
    s.target = null;
  }
  // Substeps keep a slow frame from skipping a cone edge, a pickup or the gate.
  while (s.phase === 'playing' && seconds > 0) {
    const dt = Math.min(seconds, 1 / 90);
    seconds -= dt;
    s.time += dt;
    if (s.time >= LIMIT) {
      s.time = LIMIT;
      finish(s, 'late');
      break;
    }
    const frozen = s.watchers.length > 0;
    const previous = s.views;
    if (s.fleeing && s.time - s.fleeing.start >= RETURN) s.fleeing = null;
    if (s.hat) s.hat.age += dt;
    updateViews(s);
    move(s, axis, dt);
    harvest(s);
    if (s.phase === 'won') break;
    guardCorn(s);
    updateViews(s);
    if (s.watchers.length) s.walking = false;
    if (!!s.watchers.length !== frozen) s.events.push({ type: frozen ? 'free' : 'freeze' });
    s.views.forEach((view, bird) => {
      if (view.mode === 'turn' && previous[bird].mode !== 'turn') {
        s.events.push({ type: 'turn', bird });
      }
    });
  }
}
