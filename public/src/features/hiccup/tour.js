export const budget = 7;
export const delay = 2.4;
export const galleries = ['Sunlit Conservatory', 'Porcelain Rotunda', 'Grand Glass Atrium'];
export const arches = [.17, .39, .61, .83];
export const passages = [
  { slot: 3, seconds: 4.8, depth: 1, gap: .103, swing: 0 },
  { slot: 0, seconds: 4.2, depth: 1, gap: .091, swing: 0 },
  { slot: 2, seconds: 3.8, depth: 2, gap: .078, swing: .014 },
  { slot: 1, seconds: 3.5, depth: 1, gap: .060, swing: .029 },
  { slot: 3, seconds: 3.2, depth: 1, gap: .052, swing: .032 },
  { slot: 0, seconds: 3, depth: 2, gap: .047, swing: .035 },
];

export function newTour(reverse = false) {
  return {
    reverse, phase: 'ready', room: 0, aim: .555, used: 0, broken: 0,
    meals: 0, charged: false, remaining: passages[0].seconds, elapsed: 0,
    missing: [], shot: null, previous: [],
  };
}

export function opening(state) {
  const { slot, depth, gap, swing } = passages[state.room];
  const index = state.reverse ? 3 - slot : slot;
  const center = arches[index];
  const slide = swing * Math.sin(state.elapsed * (1.5 + state.room * .225));
  return { slot: index, depth, gap, center, x: center + (state.reverse ? -slide : slide) };
}

const pottery = ['amphora', 'porcelain', 'crystal'];

export function exhibits(state) {
  const target = opening(state).slot;
  return arches.flatMap((x, slot) => {
    if (slot === target) return [];
    const position = (slot - target + 4) % 4;
    const far = position === 2;
    return [{
      x, slot, depth: far ? 1.7 : .9, radius: far ? .043 : .061,
      material: pottery[(position + state.room - 1) % pottery.length],
      broken: state.missing.includes(slot),
    }];
  });
}

// Facing is the intersection of the neck's ray with the panorama, in
// fractions of its width. The sight, shutters and impact share that ray.
export function trace(state) {
  const reach = state.charged ? 2 : 1;
  const gate = opening(state);
  const vase = exhibits(state).find(v => !v.broken && Math.abs(v.x - state.aim) < v.radius);
  if (vase && reach >= vase.depth) return { kind: 'vase', vase, depth: vase.depth };
  if (vase || reach < gate.depth) return { kind: 'short', depth: reach };
  const clear = Math.abs(state.aim - gate.x) <= gate.gap / 2;
  return { kind: clear ? 'window' : 'wall', depth: gate.depth };
}

export const canAim = state => state.phase === 'ready' || state.phase === 'aim';

export function aim(state, position) {
  if (!canAim(state)) return;
  state.phase = 'aim';
  state.aim = Math.max(.055, Math.min(.945, position));
}

export function feed(state) {
  if (!canAim(state) || state.charged) return false;
  state.phase = 'aim';
  state.charged = true;
  state.meals++;
  state.remaining += delay;
  return true;
}

function launch(state) {
  const hit = trace(state);
  state.previous.push({
    room: state.room, aim: state.aim, used: state.used, broken: state.broken,
    missing: state.missing.slice(), meals: state.meals - Number(state.charged),
  });
  state.used++;
  state.phase = 'launch';
  state.shot = {
    ...hit, age: 0, impact: state.charged ? .32 : .24,
    duration: hit.kind === 'window' ? 1.24 : 1.4,
  };
}

function land(state) {
  const { kind, vase } = state.shot;
  if (kind === 'window') {
    state.room++;
    state.missing = [];
  } else if (kind === 'vase') {
    state.broken++;
    state.missing.push(vase.slot);
  }
  state.shot = null;
  state.charged = false;
  state.elapsed = 0;
  if (state.room === passages.length) {
    state.phase = 'won';
  } else if (state.used === budget) {
    state.phase = 'lost';
  } else {
    state.phase = 'aim';
    state.remaining = passages[state.room].seconds;
  }
}

export function undo(state) {
  const before = state.previous.pop();
  if (!before) return false;
  Object.assign(state, before, {
    phase: 'ready', charged: false, elapsed: 0, remaining: passages[before.room].seconds,
    shot: null,
  });
  return true;
}

// Split a slow frame at the actual beat, not at the next paint. Once fired
// the neck and moving panes are locked to their contact geometry.
export function advance(state, seconds, direction = 0) {
  const events = [];
  while (seconds > 0) {
    if (state.phase === 'aim') {
      const dt = Math.min(seconds, state.remaining);
      const old = Math.ceil(state.remaining);
      aim(state, state.aim + direction * dt * .44);
      state.remaining -= dt;
      state.elapsed += dt;
      seconds -= dt;
      if (state.remaining === 0) {
        launch(state);
        events.push('hic');
      } else if (Math.ceil(state.remaining) < old && state.remaining <= 3) {
        events.push('tick');
      }
    } else if (state.phase === 'launch') {
      const shot = state.shot;
      const dt = Math.min(seconds, shot.duration - shot.age);
      const flying = shot.age < shot.impact;
      shot.age += dt;
      seconds -= dt;
      if (flying && shot.age >= shot.impact) events.push(shot.kind);
      if (shot.age >= shot.duration) {
        land(state);
        events.push(state.phase);
      }
    } else break;
  }
  return events;
}
