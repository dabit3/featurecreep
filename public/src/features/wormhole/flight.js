// The long axis always leads from the dock to the vault. Portrait turns
// that axis down the screen; the simulation never jumps on rotation.
export const W = 640, H = 416;
export const STEP = 1 / 120;
export const DOCK = { x: 116, y: H / 2 };
export const GEMS = [{ x: 220, y: 94 }, { x: 538, y: H / 2 }, { x: 220, y: 322 }];
export const RADIUS = 12;
export const PHASE_TIME = 1.25;
export const COOLDOWN = 5;
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function newFlight(level = 1) {
  return {
    level, room: 0, x: 321, y: H / 2, vx: 0, vy: 0, angle: 0,
    hull: 3, loot: 0, taken: [false, false, false], shift: 0,
    elapsed: 0, started: false, security: 0, phase: 0, charge: 0, immune: 0,
    hit: 0, warp: 0, spark: 0, result: '',
  };
}

export function gate(flight, room) {
  return H / 2 + (room === 1 ? flight.shift : 0);
}

export function phase(flight) {
  if (flight.result || !flight.room || flight.shift || flight.charge > 0) return false;
  flight.phase = PHASE_TIME;
  flight.charge = COOLDOWN;
  return true;
}

// Both the beam artwork and hit tests use these exact live segments.
export function security(f) {
  const t = f.security * (1 + (f.level - 1) * .22);
  const gap = 76 - 8 * (f.level - 1);
  const beams = [];
  function curtain(x, center) {
    beams.push([x, 32, x, center - gap], [x, H - 32, x, center + gap]);
  }
  curtain(130 + 13 * Math.sin(t * .86), H / 2 + 96 * Math.sin(t * 1.18));
  curtain(459 + 16 * Math.sin(t * .68), H / 2 + 95 * Math.sin(t * 1.46 + 2.1));
  const rotors = [
    { x: 330, y: 119, angle: t * 1.09 + .46 },
    { x: 330, y: H - 119, angle: -t * 1.21 - .46 },
  ];
  for (const { x, y, angle } of rotors) {
    const dx = 86 * Math.cos(angle), dy = 86 * Math.sin(angle);
    beams.push([x - dx, y - dy, x + dx, y + dy]);
  }
  return { beams, rotors };
}

export function intersects(f, { beams, rotors }) {
  if (rotors.some(r => Math.hypot(f.x - r.x, f.y - r.y) < RADIUS + 14)) return true;
  return beams.some(([x, y, endX, endY]) => {
    const dx = endX - x, dy = endY - y;
    const u = clamp(((f.x - x) * dx + (f.y - y) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(f.x - x - u * dx, f.y - y - u * dy) < RADIUS + 2;
  });
}

export function waypoint(f, room, x, y, linked) {
  const mouth = room ? 0 : W;
  if (linked && room === f.room && Math.abs(x - mouth) < 52 && Math.abs(y - gate(f, room)) < 82) {
    return { room: 1 - room, x: room ? W - 67 : 67, y: gate(f, 1 - room) };
  }
  if (!linked && room !== f.room) return null;
  return { room, x: clamp(x, 24, W - 24), y: clamp(y, 24, H - 24) };
}

function steer(f, input, linked, dt) {
  const target = input.target;
  let dx = input.x, dy = input.y;
  if (target && (linked || target.room === f.room)) {
    const crossing = target.room !== f.room;
    const tx = crossing ? (f.room ? -40 : W + 40) : target.x;
    const ty = crossing ? gate(f, f.room) : target.y;
    dx = (tx - f.x) / 36;
    dy = (ty - f.y) / 36;
  }
  const speed = 262 / Math.max(1, Math.hypot(dx, dy));
  const response = 1 - Math.exp(-(dx || dy ? 14 : 21) * dt);
  f.vx += (dx * speed - f.vx) * response;
  f.vy += (dy * speed - f.vy) * response;
  const d = Math.atan2(f.vy, f.vx) - f.angle;
  if (Math.hypot(f.vx, f.vy) > 7) {
    f.angle += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-18 * dt));
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;
}

function constrain(f, linked, dt) {
  const mouth = gate(f, f.room);
  const open = linked && Math.abs(mouth - f.y) < 65;
  const left = f.room && open ? 0 : 22;
  const right = !f.room && open ? W : W - 22;
  if (open && (f.room ? f.x < 55 : f.x > W - 55)) {
    if (f.room ? f.vx < 0 : f.vx > 0) f.y += (mouth - f.y) * (1 - Math.exp(-7 * dt));
    if (f.x < 0 || f.x > W) {
      f.room = 1 - f.room;
      f.x += f.room ? -W : W;
      f.y += gate(f, f.room) - mouth;
      f.warp = .55;
      f.immune = Math.max(f.immune, .32);
      f.started = true;
      return;
    }
  }
  if (f.x < left || f.x > right) f.vx = 0;
  if (f.y < 22 || f.y > H - 22) f.vy = 0;
  f.x = clamp(f.x, left, right);
  f.y = clamp(f.y, 22, H - 22);
}

// One authoritative clock, including when the vault is in a second window.
export function step(f, input, linked, dt = STEP) {
  if (f.result) return;
  if (f.started) f.elapsed += dt;
  if (!f.shift && (!input.still || f.started)) f.security += dt;
  for (const key of ['charge', 'phase', 'hit', 'warp', 'immune', 'spark']) {
    f[key] = Math.max(0, f[key] - dt);
  }
  steer(f, input, linked, dt);
  constrain(f, linked, dt);
  if (!f.room) {
    if (f.shift && Math.hypot(f.x - DOCK.x, f.y - DOCK.y) < 51) f.result = 'won';
    return;
  }
  if (f.shift) return;
  if (!f.phase && !f.immune && intersects(f, security(f))) {
    f.hull--;
    f.hit = .46;
    f.immune = 1.4;
    if (!f.hull) {
      f.result = 'lost';
      return;
    }
  }
  GEMS.forEach(({ x, y }, i) => {
    if (f.taken[i] || Math.hypot(f.x - x, f.y - y) > 36) return;
    f.taken[i] = true;
    f.loot++;
    f.spark = .62;
    if (f.loot === GEMS.length) {
      // The vault powers down and the exit shears away from the entry.
      f.shift = input.shift || 58;
      f.phase = 0;
      f.charge = 0;
    }
  });
}
