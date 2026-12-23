export const ROOF = 6;
export const names = { stairs: 'Staircase', window: 'Window', porter: 'Janitor' };
const stairs = 'stairs', pane = 'window', porter = 'porter';

const room = (exit, guests, ...items) => ({
  exit, people: guests.map(id => 'guest-' + id), items,
});

// Rows run from the penthouse down to the lobby. The spire starts upstairs.
export const buildings = [
  {
    name: 'The Five-Story Walk-Up', art: 'rooms', start: 1,
    rooms: [
      room(porter, [3, 4]),
      room(null, [], stairs),
      room(pane, [2], porter),
      room(stairs, [1], pane),
      room(null, [], stairs, pane),
    ],
  },
  {
    name: 'The Locked Penthouse Hatch', art: 'palace', start: 1,
    rooms: [
      room(porter, [2]),
      room(pane, [4], porter, stairs),
      room(pane, [1], stairs),
      room(stairs, [3], pane),
      room(null, [], stairs, pane),
    ],
  },
  {
    name: 'The Grand Spire', art: 'spire', start: 5,
    rooms: [
      room(null, [], stairs, pane),
      room(stairs, [4]),
      room(porter, [3], stairs, pane),
      room(pane, [1], stairs),
      room(stairs, [2], porter, pane),
    ],
  },
];

export function begin(building = 0) {
  const { rooms, start } = buildings[building];
  return {
    building, at: start, cargo: null, failure: '', rides: 0,
    floors: [null, ...rooms.slice().reverse(), room(null, [])],
  };
}

export const safe = state => state.floors[ROOF].people.length;
export const total = buildings[0].rooms.reduce((n, row) => n + row.people.length, 1);
export const won = state => state.at === ROOF && !state.failure && safe(state) === total;
export const floorName = floor => floor === ROOF ? 'the roof' : 'floor ' + floor;

export function landing(state, at) {
  const { exit } = state.floors[at];
  if (!exit) return null;
  if (exit === pane) return Math.min(ROOF, at + 2);
  if (exit === stairs && !state.floors[at + 1]) return at + 2;
  return at + 1;
}

function travel(state, to) {
  const { at, floors, cargo } = state;
  if (!Number.isInteger(to) || to === at || !floors[to]) return null;
  const left = floors[at];
  const next = floors.slice();
  next[at] = null;
  let failure = '';
  if (left.people.length) {
    failure = `People were left on ${at}. Use the ${names[left.exit].toLowerCase()} before you ride.`;
  } else if (left.items.includes(porter)) {
    failure = `The janitor was still on floor ${at}! Take him along.`;
  } else if (to === ROOF && safe(state) !== total) {
    failure = `${total - safe(state)} still below! Rescue everyone before riding to the roof.`;
  }
  return { ...state, at: to, rides: state.rides + 1, floors: next, cargo, failure };
}

function change(state, action) {
  const { at, cargo, floors } = state;
  if (at === ROOF || state.failure) return null;
  if (action.type === 'ride') return travel(state, action.floor);
  const here = floors[at];
  const next = floors.slice();
  if (action.type === 'take') {
    const items = here.items.slice();
    const item = items[action.slot];
    if (!item || item === cargo) return null;
    items[action.slot] = cargo;
    next[at] = { ...here, items };
    return { ...state, floors: next, cargo: item };
  }
  if (action.type !== 'place' || !cargo || cargo !== here.exit) return null;
  const to = landing(state, at);
  if (!floors[to]) return null;
  const people = [...floors[to].people, ...here.people];
  if (cargo === porter) people.push(porter);
  next[at] = { ...here, exit: null, people: [], used: cargo, to };
  next[to] = { ...floors[to], people };
  return { ...state, cargo: null, floors: next };
}

// Every ride removes a floor. Search only viable departures, deduplicating swaps
// so the bell can give one useful move from any reachable position.
export function solution(state) {
  const queue = [{ state, plan: [] }];
  const seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const { state: s, plan } = queue[i];
    if (s.failure) continue;
    if (won(s)) return plan;
    const { floors, at, cargo } = s;
    const key = JSON.stringify([at, cargo, floors.map(f => f && [f.exit, f.people.length, f.items])]);
    if (seen.has(key)) continue;
    seen.add(key);
    const here = floors[at];
    function visit(action) {
      const next = change(s, action);
      if (next && !next.failure) queue.push({ state: next, plan: [...plan, action] });
    }
    if (safe(s) === total) {
      visit({ type: 'ride', floor: ROOF });
      continue;
    }
    if (here.exit === cargo && cargo) visit({ type: 'place' });
    here.items.forEach((_, slot) => visit({ type: 'take', slot }));
    if (!here.people.length && !here.items.includes(porter)) {
      for (let floor = 1; floor < ROOF; floor++) visit({ type: 'ride', floor });
    }
  }
  return null;
}

function stranded(state) {
  const { floors, cargo, at } = state;
  const here = floors[at];
  if (here.people.length && here.exit && cargo !== here.exit && !here.items.includes(here.exit)) {
    return `Floor ${at} needs a ${names[here.exit].toLowerCase()}. Undo and bring one along.`;
  }
  const stock = [cargo, ...floors.flatMap(f => f?.items ?? [])];
  for (let n = 1; n < ROOF; n++) {
    const room = floors[n];
    if (!room?.people.length) continue;
    const to = landing(state, n);
    if (!to) return `No exit on floor ${n}. Leave a different landing for the stairs.`;
    if (!floors[to]) {
      if (room.exit === stairs) return `The stairs on ${n} can only bridge one missing floor.`;
      return `Floor ${n} needs the landing on ${to}. It’s gone!`;
    }
    if (!stock.includes(room.exit)) {
      return `No ${names[room.exit].toLowerCase()} left for floor ${n}. Save one before riding.`;
    }
  }
  return '';
}

export function move(state, action) {
  const next = change(state, action);
  if (!next || next.failure || won(next) || action.type === 'take') return next;
  next.failure = stranded(next);
  if (!next.failure && !solution(next)) {
    const hint = solution(state)?.[0];
    const instead = hint ? instruction(state, hint) : 'Try a different stop order.';
    next.failure = 'No route left. Undo. ' + instead;
  }
  return next;
}

export function instruction(state, action) {
  if (action.type === 'ride') return action.floor === ROOF
    ? 'Everyone is safe! Ride to 6 to join them.' : `Ride to floor ${action.floor} with the ${names[state.cargo]?.toLowerCase() ?? 'empty cab'}.`;
  if (action.type === 'place') return {
    stairs: 'Fit the staircase in the glowing gap.',
    window: 'Fit the window to reach the outside ledge.',
    porter: 'Tap the lock. He’ll mop up and turn the key.',
  }[state.cargo];
  const item = state.floors[state.at].items[action.slot];
  return (state.cargo ? 'Swap for the ' : 'Take the ') + names[item].toLowerCase() + ' on ' + floorName(state.at) + '.';
}
