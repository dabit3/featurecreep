// Each span has a construction revision, then (optionally) a wall revision.
// Its midpoint is a real place to stand, not just a link between two piers.
function room(name, revision, plan, spans, keys, lesson, tower) {
  const nodes = new Map();
  for (const [row, line] of plan.entries()) {
    [...line].forEach((id, x) => {
      if (id !== '.') nodes.set(id, { id, x, y: plan.length - row - 1, links: [] });
    });
  }
  for (const [id, built, wall = Infinity] of spans) {
    const [a, b] = [...id].map(key => nodes.get(key));
    nodes.set(id, {
      id, built, wall, links: [a.id, b.id],
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, alongX: a.y === b.y,
    });
    a.links.push(id);
    b.links.push(id);
  }
  return { name, revision, nodes, keys, lesson, tower };
}

export const rooms = [
  room('The Courtyard', 3, ['.E', 'SA'],
    [['SA', 2], ['AE', 2, 3]], '',
    'Rewind to remove the wall. Then walk to the arch.', [0, 1]),
  room('The Crossing', 4, ['.BE', 'SA.'],
    [['SA', 4], ['AB', 2, 4], ['BE', 2, 3]], '',
    'Cross first. Red dials mark bridges that vanish next.', [0, 1]),
  room('The Sun Dial', 4, ['A.E', 'SBC'],
    [['SA', 4], ['SB', 3, 4], ['BC', 2, 3], ['CE', 2]], 'A',
    'Carry the sun key through time to unlock the arch.', [1, 1]),
  room('The Cloister', 5, ['ABE', 'SCD'],
    [['SA', 4, 5], ['AB', 3, 5], ['BE', 2, 3], ['SC', 5], ['CB', 2, 4], ['CD', 4], ['DE', 5]], 'AD',
    'Take both sun keys to the arch. Mind the order.', [-.85, 1]),
  room('High Water', 6, ['.BE', 'ACD', 'SF.'],
    [['SA', 5], ['AC', 4, 6], ['CB', 3, 5], ['BE', 2, 3],
      ['SF', 6], ['FC', 4, 6], ['CD', 3, 4], ['DE', 5, 6]], 'AFD',
    'Find a route that keeps a way back from each key.', [0, 2]),
  room('The Last Bell', 7, ['ABT', 'CDE', 'SFG'],
    [['SC', 6], ['CA', 5, 7], ['AB', 4, 5], ['BT', 3, 4], ['TE', 2, 3],
      ['CD', 5, 6], ['DB', 4, 5], ['SF', 7], ['FG', 5, 7],
      ['FD', 6, 7], ['DE', 6]], 'AGT',
    'Gather the last three keys and escape the archive.', [-.8, 2]),
];

export const version = rev => 'v0.0.' + rev;
export const start = room => ({ at: 'S', rev: room.revision, keys: '', moves: 0 });
export function mergeScores(current, saved) {
  return rooms.map((_, i) => {
    const best = saved?.[i];
    if (!Number.isSafeInteger(best) || best <= 0) return current[i] ?? null;
    return Math.min(current[i] ?? Infinity, best);
  });
}

export function surface(node, rev) {
  if (!rev || rev < node.built) return 'water';
  if (rev >= node.wall) return 'wall';
  return node.built ? 'bridge' : 'stone';
}

export function outcome(room, state) {
  if (!state.rev) return 'empty';
  if (surface(room.nodes.get(state.at), state.rev) === 'water') return 'lost';
  if (state.at === 'E' && state.keys.length === room.keys.length) return 'won';
  return 'playing';
}

export function neighbors(room, state) {
  if (outcome(room, state) !== 'playing') return [];
  return room.nodes.get(state.at).links.filter(id => {
    const type = surface(room.nodes.get(id), state.rev);
    return type === 'bridge' || type === 'stone';
  });
}

export function advance(room, state, action) {
  if (!state.rev || outcome(room, state) === 'won') return state;
  if (action === 'rewind') return { ...state, rev: state.rev - 1, moves: state.moves + 1 };
  if (!neighbors(room, state).includes(action)) return state;
  const add = room.keys.includes(action) && !state.keys.includes(action);
  return { ...state, at: action, keys: state.keys + (add ? action : ''), moves: state.moves + 1 };
}

// With a destination: a walk along today's bridges. Without one: shortest
// solution from here, including time changes, for the optional hint and par.
export function route(room, state, destination) {
  const queue = [{ state, actions: [] }];
  const seen = new Set();
  for (const step of queue) {
    const { at, rev, keys } = step.state;
    const key = at + ':' + rev + ':' + [...keys].sort().join('');
    if (seen.has(key)) continue;
    seen.add(key);
    const result = outcome(room, step.state);
    if (destination ? at === destination : result === 'won') return step.actions;
    if (result !== 'playing') continue;
    const options = neighbors(room, step.state);
    if (!destination && rev > 1) options.push('rewind');
    for (const action of options) {
      queue.push({ state: advance(room, step.state, action), actions: [...step.actions, action] });
    }
  }
  return null;
}
