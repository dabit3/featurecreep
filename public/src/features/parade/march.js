export const players = ['Tuba', 'Trombone', 'Trumpet', 'Clarinet'];
export const turns = [-18, -6, 6, 18];
export const rad = Math.PI / 180;

// Each phrase describes the direction of the street, not the conductor's
// fingering. Several combinations of pivots can negotiate the same bend.
export const routes = [
  {
    name: 'Bakery Bend', bpm: 64, air: 9, margin: .82,
    measures: [0, 15, 0, 0], shops: ['bakery', 'florist'],
  },
  {
    name: 'Market Square S-Curve', bpm: 80, air: 8, margin: .7,
    measures: [0, 15, 0, -15, 0, 0], shops: ['china', 'florist'],
  },
  {
    name: 'Clocktower Hairpin', bpm: 96, air: 7, margin: .6,
    measures: [0, 15, 0, 15, 0, 15, 0, 0], shops: ['clocks', 'china'],
  },
];

export function start(stage = 0) {
  const route = routes[stage];
  return {
    stage, route, length: route.measures.length * 4, beat: 0, selected: 2,
    air: players.map(() => route.air), offset: 0, angle: 0, distance: 0,
    status: 'ready', history: [], closest: Infinity, out: -1, side: 0, fraction: 1,
  };
}

export function turnAt(s, beat = s.beat) {
  return s.route.measures[Math.floor(beat / 4)] || 0;
}

// Distances are measured in the spacing between two musicians. On each
// downbeat the rank wheels around the shoe of the one who didn't step.
// The centre sweeps a chord of radius |pivot| while the street turns below.
export function pivot(s, player, t = 1) {
  const swing = turns[player] * t;
  const half = swing * rad / 2;
  const distance = 2 * (player - 1.5) * Math.sin(half);
  const bearing = (s.angle + swing / 2 - turnAt(s) * t / 2) * rad;
  return {
    offset: s.offset + distance * Math.sin(bearing),
    distance: s.distance + distance * Math.cos(bearing),
    angle: s.angle + swing - turnAt(s) * t,
  };
}

// Project the two outer instruments to the display line 1.25 paces ahead.
export function edges(pose) {
  const face = pose.angle * rad;
  const spread = 1.5 * Math.cos(face);
  const lead = 1.25 * Math.tan(face);
  return [pose.offset - spread + lead - .62, pose.offset + spread + lead + .32];
}

export function clearance(route, pose) {
  const [left, right] = edges(pose);
  return [left + 2.12 + route.margin, 1.82 + route.margin - right];
}

export function preview(s, player = s.selected) {
  let closest = Infinity;
  let side = 0;
  let pose;
  let fraction;
  // Check the swing, not just the landing: the bell can clip a pane and
  // return to the street within one beat.
  for (let sample = 1; sample <= 12; sample++) {
    fraction = sample / 12;
    pose = pivot(s, player, fraction);
    const [left, right] = clearance(s.route, pose);
    closest = Math.min(closest, left, right);
    if (closest <= 0) {
      side = left <= 0 ? -1 : 1;
      break;
    }
  }
  const air = s.air.map((n, i) => i === player ? s.route.air : n - 1);
  return { ...pose, air, out: air.indexOf(0), side, closest, fraction };
}

export const finished = s => !['ready', 'playing'].includes(s.status);

export function step(s) {
  if (finished(s)) return;
  const { history, ...before } = s;
  const next = preview(s);
  history.push(before);
  Object.assign(s, next);
  s.closest = Math.min(before.closest, next.closest);
  s.beat++;
  if (s.side) s.status = 'glass';
  else if (s.out !== -1) s.status = 'air';
  else if (s.beat === s.length) s.status = s.stage === routes.length - 1 ? 'won' : 'clear';
  else s.status = 'playing';
}

export function undo(s) {
  const before = s.history.pop();
  if (before) Object.assign(s, before);
}
