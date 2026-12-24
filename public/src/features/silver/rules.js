// All marks are in centimetres from the edge of the board. Positive toes foul.
export const limits = { near: 820, far: 1240, effort: 40, stamina: 100 };
export const athletes = ['Ríos', 'Park', 'You', 'Knox'];
export const finals = [
  { name: 'City Open', wind: 12, rivals: [590, 642] },
  { name: 'Coastal Meet', wind: 18, rivals: [639, 626] },
  { name: 'National Trials', wind: -16, rivals: [691, 652] },
  { name: 'Grand Final', wind: -8, rivals: [703, 691] },
];

export function newDraw(random = Math.random) {
  const variation = () => Math.floor(random() * 9) - 4;
  return finals.map(meet => ({
    ...meet,
    rivals: meet.rivals.map(mark => mark + variation()),
  }));
}

export function remaining(results) {
  return limits.stamina - results.reduce((sum, result) => sum + result.effort, 0);
}

export function budget({ results, mode, plan }) {
  const energy = remaining(results);
  const reserve = mode === 'result' ? energy : energy - plan.effort;
  return {
    stamina: mode === 'run' ? reserve : energy,
    reserve,
    cap: Math.min(limits.effort, reserve + plan.effort),
  };
}

export function initialPlan(index, energy) {
  return { start: 1100, effort: Math.min([20, 30, 24, 26][index], energy) };
}

function approach(start, effort) {
  // Six accelerating steps. The last footfall, not the start of the board,
  // is the origin of the flight. Longer approaches also build a little speed.
  return [0, 117, 251, 397, 554, 724, 900].map((x, i) =>
    x + Math.round(i * effort / 2) - start);
}

function attempt(steps, speed, range) {
  const toe = steps.at(-1);
  return { steps, speed, toe, landing: toe + range, mark: toe > 0 ? null : toe + range };
}

export function rivalJumps(meet) {
  return meet.rivals.map((mark, i) => {
    const effort = 23 + 4 * i;
    const gap = i === 0 ? 14 : 6;
    return attempt(approach(900 + 3 * effort + gap, effort), mark + 145 - meet.wind, mark + gap);
  });
}

export function forecast(meet, { start, effort }) {
  const steps = approach(start, effort);
  const speed = 550 + 11 * effort + Math.round((start - 960) / 8);
  const range = speed - 145 + effort + meet.wind;
  const stride = steps.at(-1) - steps.at(-2);
  return [
    attempt(steps, speed, range),
    attempt([...steps, steps.at(-1) + stride], speed + 20, range + 20),
  ];
}

// First posted wins ties. A foul has no rank and can never take a medal.
export function place(meet, [you, knox]) {
  if (you.mark === null) return null;
  return 1 + meet.rivals.filter(mark => mark >= you.mark).length + Number(knox.mark > you.mark);
}

export function score(meet, plan) {
  const jumps = forecast(meet, plan);
  return { ...plan, jumps, place: place(meet, jumps) };
}

export function contract(results) {
  const silvers = results.filter(result => result.place === 2).length;
  const fired = results.some(result => result.place === 1);
  const left = finals.length - results.length;
  const status = fired ? 'fired' : left ? 'active' : silvers >= 3 ? 'won' : 'missed';
  return { silvers, left, status };
}

// Aim at the centre of a legal window, not a fragile one-centimetre edge.
// The coast's close field is a good time to show the clean extra stride.
export function hint(meet, index, energy) {
  const targets = [17, 33, 24, 26];
  const reserve = targets.slice(index + 1).reduce((sum, effort) => sum + effort, 0);
  const target = Math.max(0, Math.min(targets[index], energy - reserve));
  const cap = Math.min(energy, limits.effort);
  const costs = Array.from({ length: cap + 1 }, (_, i) => i)
    .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
  for (const effort of costs) {
    const marks = [];
    for (let start = limits.near; start <= limits.far; start++) {
      if (place(meet, forecast(meet, { start, effort })) === 2) marks.push(start);
    }
    if (marks.length) {
      const start = marks[Math.floor(marks.length / 2)];
      const [, knox] = forecast(meet, { start, effort });
      return { start, effort, clean: knox.mark !== null };
    }
  }
  return null;
}
