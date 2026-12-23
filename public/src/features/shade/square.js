export const START = 124;
export const ALLEY = 1180;
export const LIMIT = 50;
export const signs = ['Soleil', 'Frosty', 'Velo'];
export const roofs = [260, 632, 1004];
export const squares = [
  {
    name: 'Clocktower Plaza', start: [36, -31, 39], link: .32,
    minutes: 45, duration: 29, crossing: 20, melt: 5,
    elevation: [34, 44], azimuth: [8, -7], width: 416, height: 402,
    cues: [[START, 0, -4], [290, 1, -3], [575, 2, 5]],
  },
  {
    name: 'Fountain Crossing', start: [41, 35, -42], link: .48,
    minutes: 30, duration: 22, crossing: 18, melt: 3.85,
    elevation: [32, 50], azimuth: [10, -13], width: 398, height: 396,
    cues: [[START, 0, -7], [284, 1, -9], [548, 1, 24], [660, 2, 2], [924, 2, 30]],
  },
  {
    name: 'High Noon Market', start: [39, -44, 42], link: .62,
    minutes: 15, duration: 17.6, crossing: 16.5, melt: 3.6,
    elevation: [31, 53], azimuth: [12, -15], width: 386, height: 422,
    cues: [[START, 0, -8], [288, 1, -12], [545, 1, 19], [665, 2, -4], [945, 2, 36]],
  },
];
const rad = Math.PI / 180;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function createRun(level = 0) {
  const square = squares[level];
  return {
    level, square, phase: 'ready', time: 0, x: START, snow: 1,
    selected: 0, angles: [...square.start],
  };
}

export function turn(run, index, angle) {
  if (!['ready', 'running'].includes(run.phase)) return 0;
  const next = (index + 1) % 3;
  const toStop = value => clamp(value, -LIMIT, LIMIT);
  const delta = toStop(angle) - run.angles[index];
  run.angles[index] += delta;
  run.angles[next] = toStop(run.angles[next] - delta * run.square.link);
  return delta;
}

export function lane(level, x) {
  const y = 545 + (x - START) * .052;
  const bend = (at, span) => Math.exp(-(((x - at) / span) ** 2));
  if (level === 1) return y + 72 * bend(740, 122);
  if (level === 2) return y + 37 * bend(445, 128) - 38 * bend(735, 125) + 27 * bend(970, 122);
  return y;
}

export function clock(run) {
  const minutes = 720 - Math.ceil(run.square.minutes * (1 - run.time / run.square.duration));
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0');
}

export function cue(run) {
  return run.square.cues.findLast(([at]) => run.x >= at);
}

export function play(run) {
  if (run.phase === 'running') run.phase = 'paused';
  else if (run.phase === 'paused' || run.phase === 'ready') run.phase = 'running';
}

// A unit of altitude casts this vector on the foreshortened ground plane.
export function sun(square, time) {
  const t = clamp(time / square.duration, 0, 1);
  const interpolate = ([from, to]) => (from + (to - from) * t) * rad;
  const length = 1 / Math.tan(interpolate(square.elevation));
  const azimuth = interpolate(square.azimuth);
  return { x: length * Math.sin(azimuth), y: length * Math.cos(azimuth) * .47 };
}

// A cantilever swings the panel's center around its roof pivot. Project both
// long edges down the same sun vector, at their respective heights.
export function project(square, light, i, degrees) {
  const c = Math.cos(degrees * rad), s = Math.sin(degrees * rad);
  const pivot = roofs[i];
  const cx = pivot + 135 * s, cy = 380 + .063 * pivot + 135 * .47 * (1 - c);
  const ux = square.width * c, uy = square.width * .47 * s;
  const vx = light.x * (square.height - 163), vy = light.y * (square.height - 163);
  const x = cx - ux / 2 + light.x * 163, y = cy - uy / 2 + light.y * 163;
  return { x, y, ux, uy, vx, vy, det: ux * vy - uy * vx };
}

export function shadows(run) {
  const light = sun(run.square, run.time);
  return run.angles.map((angle, i) => project(run.square, light, i, angle));
}

// Invert the very same parallelogram used for drawing — no bounding boxes.
export function covers(p, x, y) {
  const dx = x - p.x, dy = y - p.y;
  const u = dx * p.vy - dy * p.vx, v = p.ux * dy - p.uy * dx;
  return u >= 0 && u <= p.det && v >= 0 && v <= p.det;
}

export function shadeAt(panels, x, y) {
  let mask = 0;
  for (let i = 0; i < panels.length; i++) if (covers(panels[i], x, y)) mask |= 1 << i;
  return mask;
}

// Group adjacent samples by the signs shading the lane. Contacts outside the
// lane don't count as stitches, even where the panels visibly intersect.
export function trace(level, panels) {
  const spans = [];
  for (let x = START; x <= ALLEY; x += 2) {
    const mask = shadeAt(panels, x, lane(level, x));
    const last = spans.at(-1);
    if (last?.mask === mask) last.to = x;
    else {
      if (last) last.to = x - 1;
      spans.push({ from: last ? x - 1 : x, to: x, mask });
    }
  }
  return spans;
}

export function seams(spans) {
  return [3, 6].map(pair => spans.find(span => (span.mask & pair) === pair));
}

export function step(run, seconds) {
  if (run.phase !== 'running') return;
  const { square } = run;
  const dark = shadeAt(shadows(run), run.x, lane(run.level, run.x));
  const speed = (ALLEY - START) / square.crossing * (dark ? 1 : .48);
  const dt = Math.min(seconds, square.duration - run.time, (ALLEY - run.x) / speed,
    dark ? Infinity : run.snow * square.melt);
  run.time += dt;
  run.x += speed * dt;
  if (!dark) run.snow = Math.max(0, run.snow - dt / square.melt);
  if (run.snow < 1e-8) {
    run.snow = 0;
    run.phase = 'puddle';
  } else if (run.time >= square.duration) {
    run.phase = 'noon';
  } else if (run.x >= ALLEY) {
    run.phase = 'safe';
  }
}
