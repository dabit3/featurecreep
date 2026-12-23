export const width = 1000;
export const height = 460;
export const hz = 120;
export const meter = 50;
export const suitMass = 100;
export const radius = 19;
export const radians = Math.PI / 180;
const releaseSpeed = 20; // m/s in the pre-throw suit frame

export const belt = [
  { name: 'Mag-boot', image: 'boot', mass: 12 },
  { name: 'Wrench', image: 'wrench', mass: 8 },
  { name: 'O₂ tank', image: 'tank', mass: 6 },
  { name: 'Radio', image: 'radio', mass: 4 },
  { name: 'Lamp', image: 'light', mass: 2.5 },
  { name: 'Bolt', image: 'bolt', mass: 1.5 },
].map(tool => ({ ...tool, kick: tool.mass * releaseSpeed / suitMass }));

function blade(image, x, y, length, thickness, tilt, spin) {
  return { image, x, y, length, thickness, tilt: tilt * radians, spin: spin * radians };
}

// A guided flight only marks decision points (seconds, slot, throw bearing).
// The player must throw; the same free-flight physics handles every route.
export const sectors = [
  {
    name: 'Broken Array', start: [145, 275], grip: [824, 167], reach: 35, limit: 1.65,
    brief: 'Kick off with the boot. Throw toward the hatch to brake.',
    debris: [
      blade('truss', 468, 313, 207, 29, -72, 28),
      blade('array', 643, 76, 151, 32, 28, -24),
    ],
    guide: [[0, 0, 171], [4.2, 3, -9]],
  },
  {
    name: 'Relay Drift', start: [145, 316], grip: [824, 145], reach: 32, limit: 1.05,
    brief: 'Cut past the first wing. Save the wrench to brake.',
    debris: [
      blade('array', 336, 305, 177, 38, 38, 49),
      blade('array', 548, 65, 158, 34, -44, -43),
      blade('relay', 610, 270, 170, 39, 30, -58),
    ],
    guide: [[0, 0, 149], [2.65, 2, -90], [5.3, 1, -1]],
  },
  {
    name: 'Kessler Run', start: [145, 320], grip: [824, 209], reach: 30, limit: 0.44,
    brief: 'Weave between the wings. Keep a light tool for final trim.',
    debris: [
      blade('relay', 256, 94, 145, 35, 28, -53),
      blade('array', 349, 314, 193, 40, -75, 43),
      blade('truss', 473, 56, 166, 25, 14, 68),
      blade('array', 535, 313, 190, 39, 62, -51),
      blade('relay', 650, 111, 161, 37, -23, 52),
      blade('truss', 748, 378, 169, 27, -52, -47),
    ],
    guide: [[0, 0, 150], [2.5, 2, -90], [3.1, 3, -76], [5.4, 1, 27], [7, 5, 62]],
  },
];

export function start(level) {
  const [x, y] = sectors[level].start;
  return { level, x, y, vx: 0, vy: 0, tick: 0, spent: [], outcome: '', clearance: Infinity };
}

export const speed = state => Math.hypot(state.vx, state.vy) / meter;
export const available = (state, slot) => !state.spent.some(item => item.slot === slot);
export const rotation = (blade, tick) => blade.tilt + blade.spin * tick / hz;

export function toss(state, slot, angle) {
  if (state.outcome || !belt[slot] || !available(state, slot) || !Number.isFinite(angle)) return state;
  const { x, y, vx, vy, tick } = state;
  const dx = Math.cos(angle) * releaseSpeed * meter;
  const dy = Math.sin(angle) * releaseSpeed * meter;
  const item = { slot, angle, tick, x, y, vx: vx + dx, vy: vy + dy };
  return {
    ...state, spent: [...state.spent, item],
    vx: vx - dx * belt[slot].mass / suitMass,
    vy: vy - dy * belt[slot].mass / suitMass,
  };
}

// Nearest point on the rotating metal, not its entire swept disc.
export function gap(x, y, blade, tick) {
  const dx = x - blade.x, dy = y - blade.y;
  const a = rotation(blade, tick);
  const c = Math.cos(a), s = Math.sin(a);
  const u = Math.max(0, Math.abs(dx * c + dy * s) - blade.length / 2);
  const v = Math.max(0, Math.abs(dy * c - dx * s) - blade.thickness / 2);
  return Math.sqrt(u * u + v * v) - radius;
}

function step(state) {
  const sector = sectors[state.level];
  state.tick++;
  state.x += state.vx / hz;
  state.y += state.vy / hz;
  const { x, y, tick, spent } = state;
  const dx = sector.grip[0] - x, dy = sector.grip[1] - y;
  let clearance = Infinity;
  for (const blade of sector.debris) {
    if (Math.abs(x - blade.x) > blade.length / 2 + 80) continue;
    clearance = Math.min(clearance, gap(x, y, blade, tick));
  }
  state.clearance = clearance;
  if (clearance <= 0) return 'impact';
  if (dx * dx + dy * dy <= sector.reach ** 2) return speed(state) <= sector.limit ? 'caught' : 'fast';
  if (dx < -28 && Math.abs(dy) < 79) return 'hull';
  if (x < radius || x > width - radius || y < radius || y > height - radius) return 'drift';
  if (spent.length === belt.length && tick - spent.at(-1).tick >= hz &&
      (dx * state.vx + dy * state.vy <= 0 || speed(state) > sector.limit ||
       Math.abs(dx * state.vy - dy * state.vx) > sector.reach * speed(state) * meter)) return 'empty';
  return '';
}

// Only the active snapshot mutates. Spent tools and prior decisions stay immutable.
export function advance(state, ticks) {
  for (let i = 0; i < ticks && !state.outcome; i++) state.outcome = step(state);
  return state;
}

export function predict(state, seconds = 24) {
  return advance({ ...state }, Math.round(seconds * hz));
}

export function nextMark(state) {
  const { guide } = sectors[state.level];
  const next = guide[state.spent.length];
  if (!next || state.tick > Math.round(next[0] * hz)) return null;
  for (const [i, item] of state.spent.entries()) {
    const [time, slot, bearing] = guide[i];
    if (item.tick !== Math.round(time * hz) || item.slot !== slot ||
        Math.cos(item.angle - bearing * radians) < 1 - 1e-9) return null;
  }
  return { tick: Math.round(next[0] * hz), slot: next[1], angle: next[2] * radians };
}

export function intercept(state) {
  const { grip, limit } = sectors[state.level];
  const heading = Math.atan2(grip[1] - state.y, grip[0] - state.x);
  const forward = state.vx * Math.cos(heading) + state.vy * Math.sin(heading);
  const across = state.vy * Math.cos(heading) - state.vx * Math.sin(heading);
  // Cancel lateral velocity. Either sign of the remaining kick is a possible intercept.
  for (const [slot, tool] of belt.entries()) {
    const impulse = tool.kick * meter;
    if (!available(state, slot) || Math.abs(across) > impulse) continue;
    const along = Math.sqrt(impulse ** 2 - across ** 2);
    for (const brake of [along, -along]) {
      if (forward <= brake || forward - brake > limit * meter) continue;
      const angle = heading + Math.atan2(across, brake);
      if (predict(toss(state, slot, angle)).outcome === 'caught') return { slot, angle };
    }
  }
  return null;
}
