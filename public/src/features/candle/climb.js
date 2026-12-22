export const stages = ['The Tiered Cake', 'The Tea Service', 'The Window Ledge'];

// World units, measured up from the first layer of icing. The same lips support
// the character, anchor the poured steps and position the artwork.
export const ledges = [
  { kind: 'base',    left: -260, right:  196, y:   0, stage: 0 },
  { kind: 'middle',  left:  196, right:  490, y: 148, stage: 0, dome: 336 },
  { kind: 'top',     left:  490, right:  774, y: 232, stage: 0 },
  { kind: 'stand',   left:  862, right: 1130, y: 306, stage: 1 },
  { kind: 'sugar',   left: 1210, right: 1420, y: 442, stage: 1 },
  { kind: 'cup',     left: 1602, right: 1820, y: 491, stage: 1 },
  { kind: 'saucer',  left: 1900, right: 2160, y: 564, stage: 1, dome: 2025 },
  { kind: 'stand',   left: 2240, right: 2500, y: 625, stage: 2, dome: 2360 },
  { kind: 'cup',     left: 2675, right: 2860, y: 743, stage: 2 },
  { kind: 'macaron', left: 2940, right: 3090, y: 797, stage: 2 },
  { kind: 'window',  left: 3180, right: 3690, y: 910, stage: 2 },
];
export const DOME_RADIUS = 92;
export const STAIR_COST = 8;
export const POUR_TIME = .44;
export const AIR_SECONDS = 4;
export const SONG_TIME = 45;
const GRAVITY = 1350;
const SPEED = 260;
const STAIR_RISE = 57;
const MELT = .68;
const DRAFT = 6;
const RADIUS = 14;

export const height = wax => 15 + .83 * wax;
export const reach = wax => 24 + height(wax);
export const finished = s => s.phase !== 'ready' && s.phase !== 'playing';

function spot(index) {
  const floor = ledges[index];
  const next = ledges[index + 1];
  if (!next) return null;
  const right = floor.right + Math.min(72, next.left - floor.right);
  return { left: right - 86, right, y: floor.y + STAIR_RISE, kind: 'wax', index };
}

export function newRun() {
  return {
    phase: 'ready', time: 0, wax: 100, air: 1, saved: 0,
    x: 0, y: 0, facing: 1, vx: 0, vy: 0, grounded: true, duck: false,
    stage: 0, index: 0, onStep: false, stairs: [], pour: null,
    jumpBuffer: 0, landed: 0, notice: '', noticeUntil: 0, lastSafe: null,
    history: [], checkpoint: null,
  };
}

function snapshot(s) {
  const { history, ...state } = s;
  return { ...state, vx: 0, duck: false, jumpBuffer: 0, notice: '', noticeUntil: 0 };
}

function remember(s) {
  s.history.push(snapshot(s));
  if (s.history.length > 32) s.history.shift();
}

export function undo(s) {
  if (!s.history.length) return false;
  Object.assign(s, s.history.pop(), { phase: 'ready' });
  return true;
}

export function retry(s) {
  const checkpoint = s.checkpoint;
  Object.assign(s, newRun(), checkpoint, { phase: 'ready', checkpoint });
}

const stairAt = (s, index) => s.stairs.find(b => b.index === index);
export const floorAt = s => s.onStep ? stairAt(s, s.index) : ledges[s.index];
export const inDome = s => s.grounded && !s.onStep &&
  Math.abs(s.x - ledges[s.index].dome) < DOME_RADIUS - 12;
export const sheltered = s => s.duck && inDome(s);

export function nextStep(s) {
  return s.onStep || stairAt(s, s.index) ? null : spot(s.index);
}

function edgeOf(s, { right } = floorAt(s)) {
  return right - (ledges[s.index + 1]?.left === right ? RADIUS : 3);
}

// A tall wall stops horizontal motion until the feet rise past its lip.
// Both the dots and the hint use the remaining flight from that point.
function trajectory(s, x, floor = floorAt(s), wax = s.wax) {
  const next = ledges[s.index + 1];
  const lift = reach(wax);
  const spare = lift - (next.y - floor.y);
  if (spare < 0) return null;
  const peak = Math.sqrt(2 * lift / GRAVITY);
  const half = Math.sqrt(2 * spare / GRAVITY);
  const rise = Math.max(0, peak - half);
  const duration = peak + half;
  const wall = next.left - RADIUS;
  const at = t => Math.min(x + SPEED * t, wall + SPEED * Math.max(0, t - rise), next.right - 3);
  if (at(duration) < next.left - 2) return null;
  return { at, duration, peak };
}

export function canClear(s) {
  return !ledges[s.index + 1] || !!trajectory(s, edgeOf(s));
}

export function canClearWithStair(s) {
  const block = nextStep(s);
  if (!block || reach(s.wax - STAIR_COST) < STAIR_RISE) return false;
  // Pouring at the lip lifts us to the center of the new step, not its edge.
  const edge = edgeOf(s, block);
  const walkTime = (edge - (block.left + block.right) / 2) / SPEED;
  const wax = s.wax - STAIR_COST - MELT * (POUR_TIME + walkTime);
  return !!trajectory(s, edge, block, wax);
}

export function arc(s) {
  const points = [];
  const path = ledges[s.index + 1] && trajectory(s, s.x);
  if (!path) return points;
  for (let t = .05; t < path.duration; t += .05)
    points.push({ x: path.at(t), y: s.y + GRAVITY * t * (path.peak - .5 * t) });
  return points;
}

function tell(s, notice) {
  s.notice = notice;
  s.noticeUntil = s.time + 1.5;
}

export function hint(s) {
  if (s.phase === 'won') return 'You kept your flame!';
  if (s.phase === 'blown') return 'The last note!';
  if (s.phase === 'air') return 'Out of air!';
  if (s.phase === 'melted') return 'Out of wax!';
  if (s.time >= SONG_TIME - 3) return 'Everyone inhales…';
  if (s.pour) return 'Pouring a wax stair…';
  if (sheltered(s)) return s.air < .32 ? 'Let go! You need air.' : 'Wax safe · Keep moving under glass';
  if (s.notice && s.noticeUntil > s.time) return s.notice;
  if (s.phase === 'ready' && !s.time) return 'Move right to the frosting wall';
  if (!s.grounded) return 'Aim for the next ledge';
  if (inDome(s)) return 'Hot draft! Hold Duck to save wax';
  if (!s.onStep && stairAt(s, s.index)) return 'Move right to step onto your wax';
  if (!canClear(s)) {
    if (!canClearWithStair(s)) return 'Too short! Undo or retry the stage';
    return ledges[s.index + 1].y - s.y > reach(s.wax)
      ? 'Too high · Pour a wax stair' : 'Wide gap · Pour a wax stair';
  }
  if (s.facing > 0 && (s.onStep || floorAt(s).right - s.x < 48) && trajectory(s, s.x))
    return s.index === ledges.length - 2 ? 'Jump to the window!' : 'Jump right to the next ledge';
  return 'Move right to the edge';
}

function launch(s, events) {
  remember(s);
  s.lastSafe = { x: s.x, y: s.y };
  s.grounded = false;
  s.duck = false;
  s.jumpBuffer = 0;
  s.vx = SPEED * s.facing;
  s.vy = Math.sqrt(2 * GRAVITY * reach(s.wax));
  s.notice = '';
  events.push('jump');
}

export function act(s, action) {
  const events = [];
  if (finished(s)) return events;
  s.phase = 'playing';
  if (action === 'jump') {
    if (s.grounded && !s.pour) launch(s, events);
    else s.jumpBuffer = .15;
  }
  if (action === 'pour') {
    if (!s.grounded || s.pour) return events;
    const block = nextStep(s);
    if (!block) {
      tell(s, canClear(s) ? 'Stair poured · Jump right' : 'One stair per ledge · Try Undo');
      return events;
    }
    if (s.wax <= STAIR_COST) {
      tell(s, 'Not enough wax · Undo or retry');
      return events;
    }
    remember(s);
    s.pour = { block, start: s.time, x: s.x, y: s.y,
      underfoot: s.x >= block.left - RADIUS && reach(s.wax - STAIR_COST) >= STAIR_RISE };
    s.facing = 1;
    s.duck = false;
    s.vx = 0;
    s.notice = '';
    s.wax -= STAIR_COST;
    events.push('pour');
  }
  return events;
}

function land(s, index, step, events) {
  s.index = index;
  s.onStep = step;
  s.y = floorAt(s).y;
  s.grounded = true;
  s.lastSafe = null;
  s.vy = s.vx = 0;
  s.landed = s.time;
  if (index === ledges.length - 1) {
    s.phase = 'won';
    events.push('won');
  } else if (ledges[index].stage > s.stage) {
    s.stage = ledges[index].stage;
    s.checkpoint = snapshot(s);
    events.push('stage');
  } else {
    events.push('land');
  }
}

function pour(s, events) {
  const { block, x, y, start, underfoot } = s.pour;
  const t = Math.min(1, (s.time - start) / POUR_TIME);
  const lift = Math.max(0, (t - .46) / .54);
  if (underfoot) {
    s.x = x + ((block.left + block.right) / 2 - x) * lift;
    s.y = y + STAIR_RISE * (1 - (1 - lift) ** 2);
  }
  if (t < 1) return;
  s.pour = null;
  s.stairs = [...s.stairs, block];
  if (underfoot) land(s, s.index, true, events);
  else if (s.x > block.left - RADIUS) s.x = block.left - RADIUS;
}

function walk(s, direction, events) {
  const floor = floorAt(s);
  const block = !s.onStep && stairAt(s, s.index);
  if (block && s.x >= block.left - RADIUS) {
    s.x = block.left - RADIUS;
    if (direction > 0 && reach(s.wax) >= STAIR_RISE) {
      launch(s, events);
      // A low hop at the toe of a stair puts both feet on the wax.
      s.vy = Math.sqrt(2 * GRAVITY * Math.min(reach(s.wax), STAIR_RISE + 9));
      s.vx = 150;
    } else if (direction > 0) tell(s, 'Too short · Undo or retry');
  }
  const edge = edgeOf(s);
  s.x = Math.max(floor.left + 3, Math.min(edge, s.x));
  if (s.x === floor.left + 3 || s.x === edge) s.vx = 0;
}

function fly(s, dt, events) {
  const before = s.y;
  // Like walking, finish a long leap at the far edge of a short ledge.
  s.x = Math.max(ledges[0].left + 3, Math.min(s.x, ledges[s.index + 1].right - 3));
  s.y += s.vy * dt - .5 * GRAVITY * dt * dt;
  s.vy -= GRAVITY * dt;
  for (let i = ledges.length - 1; i >= 0; i--) {
    const block = stairAt(s, i);
    for (const floor of block ? [block, ledges[i]] : [ledges[i]]) {
      if (s.x < floor.left - RADIUS || s.x > floor.right + 2) continue;
      if (s.vy < 0 && before >= floor.y && s.y <= floor.y) {
        const speed = Math.sqrt(Math.max(0, s.vy ** 2 - 2 * GRAVITY * (floor.y - s.y)));
        const landingX = s.x - s.vx * (-s.vy - speed) / GRAVITY;
        if (landingX < floor.left - 2) continue;
        s.x = Math.max(floor.left + 3, Math.min(floor.right - 3, s.x));
        land(s, i, floor === block, events);
        return;
      }
      if (s.vx > 0 && s.x < floor.left + 1 && before < floor.y) {
        if (s.y < floor.y) s.x = floor.left - RADIUS;
        else {
          const speed = Math.sqrt(s.vy ** 2 + 2 * GRAVITY * (s.y - floor.y));
          s.x = Math.min(s.x, floor.left - RADIUS + s.vx * (speed - s.vy) / GRAVITY);
        }
      }
    }
  }
  if (s.y < s.lastSafe.y - 175) {
    s.x = s.lastSafe.x;
    land(s, s.index, s.onStep, events);
    tell(s, 'Missed the lip · Try from the edge');
    events.push('fall');
  }
}

function tick(s, dt, direction, duck, events) {
  s.time += dt;
  if (s.time >= SONG_TIME - 1e-9) s.time = SONG_TIME;
  s.duck = duck && s.grounded && !s.pour;
  const covered = sheltered(s);
  const rate = MELT + (inDome(s) ? DRAFT : 0);
  if (covered) {
    s.saved += dt * rate;
    s.air -= dt / AIR_SECONDS;
    if (s.air < 1e-9) s.air = 0;
  } else {
    s.wax -= dt * rate;
    if (s.wax < 1e-9) s.wax = 0;
    s.air = Math.min(1, s.air + dt * .6);
  }
  if (s.time >= SONG_TIME || s.air <= 0 || s.wax <= 0) {
    s.phase = s.time >= SONG_TIME ? 'blown' : !s.air ? 'air' : 'melted';
    events.push(s.phase);
    return;
  }
  if (s.pour) pour(s, events);
  else {
    if (direction) s.facing = direction;
    if (s.grounded) s.vx = direction * (s.duck ? 142 : SPEED);
    else if (direction && Math.sign(s.vx) !== direction) s.vx = direction * SPEED;
    s.x += s.vx * dt;
    if (s.grounded) walk(s, direction, events);
    else fly(s, dt, events);
  }
  if (s.jumpBuffer > 0 && s.grounded && !s.pour && !finished(s)) launch(s, events);
  s.jumpBuffer = Math.max(0, s.jumpBuffer - dt);
}

export function advance(s, seconds, direction = 0, duck = false) {
  const events = [];
  if (s.phase === 'ready' && (direction || duck)) s.phase = 'playing';
  // Bound displacement, not elapsed time: a slow frame must not extend the song.
  while (s.phase === 'playing' && seconds > 0) {
    const dt = Math.min(1 / 120, seconds);
    tick(s, dt, direction, duck, events);
    seconds -= dt;
  }
  return events;
}
