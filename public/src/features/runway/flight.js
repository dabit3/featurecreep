export const HZ = 120;
export const ENTRY = 1.1;

// The unloaded strip extends past the portal. Its tip has to overtake
// the nose wheel *and* grow by the craft's stopping distance.
export const approaches = [
  {
    id: 'marineris', name: 'Marineris', conditions: 'Calm air',
    height: 40, speed: 28, start: 82, rate: 2, length: 2000, lag: 24, grip: 10,
  },
  {
    id: 'noctis', name: 'Noctis', conditions: 'Vertical drafts',
    height: 38, speed: 31, start: 83, rate: 2.1, length: 2040, lag: 21, grip: 11.3,
  },
  {
    id: 'tharsis', name: 'Tharsis', conditions: 'Dust storm · surging load',
    height: 35, speed: 34, start: 80, rate: 2.6, length: 1780, lag: 18, grip: 12,
  },
];

export function newFlight(strip) {
  return {
    strip, entry: ENTRY, time: 0, x: 0, height: strip.height, speed: strip.speed,
    vertical: -6, pitch: -6, load: strip.start, locked: false, lifting: false,
    contact: null, roll: 0, skid: 0, result: null, wind: 0,
    trace: [[strip.start, strip.height]],
  };
}

export function pavement(s) {
  return (s.load - s.strip.start) * s.strip.length / 100 - s.strip.lag;
}

export function room(s) {
  return pavement(s) - s.x;
}

export function runwayDistance(metres) {
  if (metres < 0) return 'NO STRIP';
  return (metres < 10 ? metres.toFixed(1) : Math.floor(metres)) + ' m';
}

const SKID_DRAG = .3;

export function stoppingDistance(s) {
  const slide = s.skid / HZ;
  const gripSpeed = s.speed - slide * SKID_DRAG;
  return slide * (s.speed + gripSpeed) / 2 + gripSpeed ** 2 / (2 * s.strip.grip);
}

// A low-frequency projection through the same wind field as the aircraft.
// Include the load surge or the descent cue arrives late in the dust storm.
export function glideHeight(s) {
  let { height, vertical, time, load, strip } = s;
  while (load < 99) {
    const rate = loadingRate(strip, time);
    const dt = Math.min(1 / 20, (99 - load) / rate);
    const next = Math.max(-10, vertical + (draft(strip, time) - 7.6) * dt);
    height += (next + vertical) * .5 * dt;
    vertical = next;
    time += dt;
    load += rate * dt;
  }
  return height;
}

// Never round a still-playable 99.999… to 100.
export function percentage(load) {
  return (Math.floor(load * 100) / 100).toFixed(2);
}

function draft(strip, time) {
  if (strip.id === 'noctis') return 6 * Math.sin(time * 2.1);
  if (strip.id === 'tharsis') return 6 * Math.sin(time * 3.5) - 3 * Math.cos(time * 5);
  return 0;
}

function loadingRate(strip, time) {
  return strip.id === 'tharsis' ? strip.rate + 1.5 * Math.sin(time * 3.2) : strip.rate;
}

function descend(s, dt) {
  const { strip } = s;
  if (!s.locked) s.load = Math.min(100, s.load + loadingRate(strip, s.time) * dt);
  s.wind = draft(strip, s.time);
  const acceleration = s.locked ? -16 : s.lifting ? 12 : -7.6;
  s.vertical = Math.max(s.locked ? -13 : -10, Math.min(2.6, s.vertical + (acceleration + s.wind) * dt));
  s.height = Math.min(51, s.height + s.vertical * dt);
  if (s.height === 51) s.vertical = 0;
  const attitude = s.vertical * 0.73 + (s.lifting ? 7 : 0) + Math.max(0, 6 - s.height);
  s.pitch += (attitude - s.pitch) * dt * 5;
  s.x += s.speed * dt;
  if (s.load >= 100) {
    s.result = 'cooked';
  } else if (s.height <= 0) {
    s.height = 0;
    s.skid = Math.ceil(Math.max(0, -s.vertical - 6) * 0.055 * HZ);
    s.contact = { sink: -s.vertical, room: room(s), stop: stoppingDistance(s), frozen: s.locked };
    s.vertical = 0;
    s.lifting = false;
    if (s.contact.room < 0) s.result = 'short';
  }
  if (s.time >= s.trace.length / 10 || s.contact || s.result) s.trace.push([s.load, s.height]);
}

function roll(s, dt) {
  s.roll += dt;
  s.pitch += ((s.locked ? -1 : 0) - s.pitch) * dt * 8;
  // A hard impact unweights the wheels before the rubber bites.
  const brake = s.skid > 0 ? SKID_DRAG : s.locked ? s.strip.grip : 0.95;
  if (s.skid > 0) s.skid--;
  const before = s.speed;
  s.speed = Math.max(0, before - brake * dt);
  s.x += (before + s.speed) / 2 * Math.min(dt, before / brake);
  if (room(s) < 0) s.result = 'overrun';
  else if (s.speed === 0) s.result = 'landed';
}

export function step(s, lift, brake) {
  if (s.result) return;
  s.lifting = lift && !brake && !s.contact;
  if (s.entry > 0) {
    s.entry = Math.max(0, s.entry - 1 / HZ);
    return;
  }
  s.locked = brake;
  // Stretch the last two percent in real time, never the runway.
  const slow = !s.contact && !brake ? Math.max(0.45, 1 - (s.load - 97.5) * 0.37) : 1;
  const dt = Math.min(1, slow) / HZ;
  s.time += dt;
  if (s.contact) roll(s, dt);
  else descend(s, dt);
}

export const goals = ['Land at 99%', 'Sink ≤ 4 m/s', 'Stop within 5 m'];

export function logLanding(s, previous = {}) {
  if (s.result !== 'landed') return previous;
  const earned = [s.load >= 99, s.contact.sink <= 4, room(s) <= 5];
  return {
    best: Math.max(s.load, previous.best || 0),
    marks: earned.map((mark, i) => mark || !!previous.marks?.[i]),
  };
}
