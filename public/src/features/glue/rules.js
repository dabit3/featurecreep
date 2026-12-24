// Slot order follows the rack, reading left to right around the counter.
export const arrows = [
  { name: 'Up left', dx: -1, dy: -1 },
  { name: 'Up', dx: 0, dy: -1 },
  { name: 'Up right', dx: 1, dy: -1 },
  { name: 'Left', dx: -1, dy: 0 },
  { name: 'Right', dx: 1, dy: 0 },
  { name: 'Down left', dx: -1, dy: 1 },
  { name: 'Down', dx: 0, dy: 1 },
  { name: 'Down right', dx: 1, dy: 1 },
];

export function start(deck) {
  const y = deck.rows.findIndex(row => row.includes('R'));
  const robot = { x: deck.rows[y].indexOf('R'), y };
  return { deck, robot, pads: [], available: 255, status: 'playing' };
}

const advance = ({ x, y }, { dx, dy }, n) => ({ x: x + n * dx, y: y + n * dy });
const tile = (deck, { x, y }) => deck.rows[y]?.[x];
const padAt = (pads, { x, y }) => pads.find(pad => pad.x === x && pad.y === y);

// The preview, animation and solver all use this exact transition. The key
// lands relative to the first step, before any springs change the trajectory.
export function move(state, slot) {
  const { deck, available } = state;
  if (state.status !== 'playing' || !arrows[slot] || !(available & (1 << slot))) return null;
  const step = advance(state.robot, arrows[slot], 1);
  const drop = advance(step, arrows[slot], 1);
  const surface = tile(deck, drop);
  const discard = !surface ? 'edge' : surface === '#' ? 'chute' :
    surface === 'P' ? 'pod' : padAt(state.pads, drop) ? 'occupied' : null;
  const pads = discard ? state.pads : [...state.pads, { ...drop, slot }];
  const route = [step];
  const springs = new Set();
  let robot = step;
  let status = 'playing';
  while (true) {
    const floor = tile(deck, robot);
    if (floor === 'P') { status = 'escaped'; break; }
    if (!floor || floor === '#') { status = 'fell'; break; }
    const pad = padAt(pads, robot);
    if (!pad) break;
    if (springs.has(pad)) { status = 'loop'; break; }
    springs.add(pad);
    robot = advance(robot, arrows[pad.slot], 2);
    route.push(robot);
  }
  const remaining = available & ~(1 << slot);
  if (!remaining && status === 'playing') status = 'empty';
  return {
    slot, drop, discard, route,
    next: { deck, robot, pads, available: remaining, status },
  };
}

// Iterative deepening keeps hints shortest without keeping the tree in memory.
export function solve(state) {
  function search(node, depth) {
    if (node.status === 'escaped') return [];
    if (!depth || node.status !== 'playing') return null;
    for (let slot = 0; slot < arrows.length; slot++) {
      if (!(node.available & (1 << slot))) continue;
      const path = search(move(node, slot).next, depth - 1);
      if (path) return [slot, ...path];
    }
    return null;
  }
  for (let depth = 0; depth <= arrows.length; depth++) {
    const result = search(state, depth);
    if (result) return result;
  }
  return null;
}
