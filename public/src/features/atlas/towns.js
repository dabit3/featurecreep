// Coordinates are fractions of the waffle rim radius. The last point is
// the fixed party pier; all other points have a street and a tunnel level.
export const towns = [
  {
    name: 'Pistachio Plaza',
    flavors: ['Pistachio', 'Vanilla', 'Strawberry', 'Blueberry', 'Espresso'],
    points: [[-.48, .53], [-.68, -.29], [0, 0], [.49, .54], [.68, -.29], [0, -.76]],
    streets: [[0, 1], [1, 2], [2, 3], [3, 4]],
    stairs: [[1, 0], [1, 2], [2, 4], [5, 4]],
    tunnels: [[0, 3], [2, 3], [2, 4]],
  },
  {
    name: 'Neapolitan Crossings',
    flavors: ['Orange', 'Blueberry', 'Vanilla', 'Espresso', 'Pistachio', 'Strawberry'],
    points: [[-.64, .37], [0, 0], [-.64, -.37], [0, .74], [.64, -.37], [.64, .37], [0, -.74]],
    streets: [[0, 3], [3, 1], [1, 2], [5, 4]],
    stairs: [[3, 0], [1, 3], [2, 1], [5, 1], [4, 5], [6, 4]],
    tunnels: [[0, 3], [2, 1], [5, 4]],
  },
  {
    name: 'The Grand Sundae',
    flavors: ['Strawberry', 'Orange', 'Blueberry', 'Vanilla', 'Mint', 'Espresso', 'Cherry', 'Pistachio'],
    points: [[-.54, .54], [-.76, 0], [-.54, -.54], [0, 0], [.54, .54],
      [.76, 0], [.54, -.54], [0, .76], [0, -.76]],
    streets: [[0, 7], [0, 1], [1, 2], [2, 3], [4, 5]],
    stairs: [[3, 0], [2, 1], [4, 7], [5, 3], [6, 3], [6, 5], [8, 6]],
    tunnels: [[2, 1], [1, 0], [0, 7], [7, 4], [4, 3], [5, 6]],
  },
];

export function start(town) {
  return { town, at: 0, eaten: 0 };
}

export const underground = (state, i) => !!(state.eaten & (1 << i));
export const left = state => state.town.flavors.filter((_, i) => !underground(state, i)).length;
export const party = state => state.town.flavors.length;
export const nameAt = (state, i) => state.town.flavors[i] ?? 'Birthday Party';

export function links(state) {
  const { streets, stairs, tunnels } = state.town;
  const below = i => underground(state, i);
  return [
    ...streets.filter(([a, b]) => !below(a) && !below(b)),
    ...stairs.filter(([a, b]) => !below(a) && below(b)),
    ...tunnels.filter(([a, b]) => below(a) && below(b)),
  ];
}

export function neighbors(state) {
  return links(state).filter(pair => pair.includes(state.at))
    .map(([a, b]) => a === state.at ? b : a);
}

export function edible(state, i) {
  return Number.isInteger(i) && i >= 0 && i < party(state) && i !== state.at && !underground(state, i);
}

export function bite(state, i) {
  return { ...state, eaten: state.eaten | (1 << i) };
}

// Flood backwards from party arrivals, sweetest first. Each pass is a
// multi-source BFS, so ties favor the fewest actions. A bite can only be
// reversed off the traveler's tile, exactly as it can only be made there.
function plan(town) {
  const routes = new Map();
  const goal = town.flavors.length;
  for (let saved = goal; saved > 0; saved--) {
    const queue = [];
    function visit(state, action, moves) {
      const key = keyOf(state);
      if (routes.has(key)) return;
      routes.set(key, { action, saved, moves });
      queue.push(state);
    }
    for (let eaten = 0; eaten < (1 << goal); eaten++) {
      const win = { town, at: goal, eaten };
      if (left(win) === saved) visit(win, null, 0);
    }
    for (const state of queue) {
      const moves = routes.get(keyOf(state)).moves + 1;
      for (const at of neighbors(state)) {
        if (at !== goal) visit({ ...state, at }, { type: 'walk', to: state.at }, moves);
      }
      if (state.at === goal) continue;
      town.flavors.forEach((_, to) => {
        if (to !== state.at && underground(state, to)) {
          visit({ ...state, eaten: state.eaten ^ (1 << to) }, { type: 'eat', to }, moves);
        }
      });
    }
  }
  // On equally short routes, cross the streets first. That makes the hint
  // point to a scoop exactly when its tunnel is needed, not turns earlier.
  for (const [key, best] of routes) {
    if (best.action?.type !== 'eat') continue;
    const at = key % town.points.length;
    const state = { town, at, eaten: (key - at) / town.points.length };
    for (const to of neighbors(state)) {
      const next = routes.get(keyOf({ ...state, at: to }));
      if (next?.saved === best.saved && next.moves === best.moves - 1) {
        best.action = { type: 'walk', to };
        break;
      }
    }
  }
  return routes;
}

const keyOf = state => state.eaten * state.town.points.length + state.at;
const routes = new Map(towns.map(town => [town, plan(town)]));
export const route = state => routes.get(state.town).get(keyOf(state));

export function outcome(state) {
  if (!left(state)) return 'empty';
  if (state.at === party(state)) return 'won';
  return route(state) ? null : 'stranded';
}

export function advance(state, { type, to }) {
  if (outcome(state)) return state;
  if (type === 'eat' && edible(state, to)) return bite(state, to);
  if (type === 'walk' && neighbors(state).includes(to)) return { ...state, at: to };
  return state;
}

export function rating(state) {
  if (outcome(state) !== 'won') return 0;
  return Math.max(1, 3 - (route(start(state.town)).saved - left(state)));
}
