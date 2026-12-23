// Distances are orange radii. Beat zero has clove 6 down, beat one clove 1, etc.
export const reach = [1.18, 1.36, 1.55];
export const lengths = ['Short', 'Medium', 'Long'];
export const stride = 1.36;
export const sector = Math.PI / 3;
export const foot = beat => (beat + 5) % 6;

const crumb = (step, glazed = true) => ({ step, kind: 'crumb', height: glazed ? 0.44 : 0.27, glazed });
const ring = (step, low = false) => ({ step, kind: 'ring', height: low ? 2.63 : 2.82, low });

export const courses = [
  {
    name: 'The Tea Table', scene: 'table', finish: 7,
    start: [1, 1, 1, 1, 1, 1],
    obstacles: [crumb(2), ring(5)],
  },
  {
    name: 'The Gingerbread Spread', scene: 'spread', finish: 12,
    start: [1, 2, 1, 1, 1, 1],
    obstacles: [crumb(2, false), crumb(3), ring(6), ring(8, true), crumb(10, false)],
  },
  {
    name: 'Grandma’s Feast', scene: 'feast', finish: 18,
    start: [1, 1, 1, 1, 1, 1],
    obstacles: [crumb(3), crumb(4, false), crumb(5), ring(7, true),
      ring(9), crumb(11), ring(14), ring(16)],
  },
];

// Pivot about the lower of the two feet until the next one takes the weight.
// Normalize each arc's horizontal travel by the chord between its tips: the
// feet can give a little on the linen but always land on the stitched ruler.
export function pose(pins, beat) {
  const n = Math.floor(beat);
  const a = reach[pins[foot(n)]], b = reach[pins[foot(n + 1)]];
  const angle = (beat - n) * sector;
  const left = a * Math.cos(angle), right = b * Math.cos(angle - sector);
  const chord = Math.sqrt(a * a + b * b - a * b);
  const pivot = left >= right ? n : n + 1;
  const offset = left >= right ? a * Math.sin(angle) : b * Math.sin(angle - sector);
  return {
    x: (pivot + offset / chord) * stride, y: Math.max(left, right),
    angle: beat * sector, pivot,
  };
}

export function tip(body, index, radius) {
  const angle = body.angle - (index + 1) * sector;
  return { x: body.x - Math.sin(angle) * radius, y: body.y - Math.cos(angle) * radius };
}

const halfBand = 0.16;
const bud = 0.09;

// The clove plants beside a pile; the underside of the fruit clears its peak.
// At the ring, sweep the peel and each rounded clove head past the inner lip.
function contact(body, pins, obstacle) {
  const x = obstacle.step * stride;
  if (obstacle.kind === 'crumb') {
    return (body.x - x) ** 2 + (body.y - obstacle.height) ** 2 <= 1 ? foot(obstacle.step) : null;
  }
  function touches(point, radius) {
    const dx = Math.max(0, Math.abs(point.x - x) - halfBand);
    return dx ** 2 + Math.max(0, obstacle.height - point.y) ** 2 <= radius ** 2;
  }
  if (touches(body, 1)) return foot(body.pivot);
  for (let i = 0; i < 6; i++) {
    if (touches(tip(body, i, reach[pins[i]] - bud), bud)) return i;
  }
  return null;
}

// Work in fixed angular increments independent of display FPS, also for hints.
export function firstHit(course, pins) {
  const samples = 120;
  for (const obstacle of course.obstacles) {
    for (let tick = -samples * 1.5; tick <= samples * 1.5; tick++) {
      const beat = obstacle.step + tick / samples;
      const body = pose(pins, beat);
      const caught = contact(body, pins, obstacle);
      if (caught !== null) return { obstacle, beat, caught, support: foot(body.pivot) };
    }
  }
  return null;
}

const solutions = new Map();
function winningGaits(course) {
  if (!solutions.has(course)) {
    const clean = [];
    for (let code = 0; code < 3 ** 6; code++) {
      const pins = Array.from({ length: 6 }, (_, i) => Math.floor(code / 3 ** i) % 3);
      // Reject impossible heights at dead center before sweeping between steps.
      const possible = course.obstacles.every(({ kind, step, height }) => {
        const down = reach[pins[foot(step)]];
        return kind === 'crumb' ? down > 1 + height : down + reach[pins[foot(step + 3)]] < height;
      });
      if (possible && !firstHit(course, pins)) clean.push(pins);
    }
    solutions.set(course, clean);
  }
  return solutions.get(course);
}

export function suggestion(course, pins, hit = firstHit(course, pins)) {
  if (!hit) return null;
  let best, cost = Infinity;
  for (const gait of winningGaits(course)) {
    const edits = gait.reduce((n, value, i) => n + Math.abs(value - pins[i]), 0);
    if (edits < cost) {
      best = gait;
      cost = edits;
    }
  }
  const index = hit.obstacle.kind === 'crumb' ? hit.caught :
    [hit.support, hit.caught, foot(hit.obstacle.step)].find(i => pins[i] > best[i]);
  return { index, value: best[index], hit };
}
