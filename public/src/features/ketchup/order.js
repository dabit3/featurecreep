export const DOGS = 6;
export const HALF_DOG = .435;
export const EXIT = 1.38;
const LIGHT = .396;
const HARD = .84;
const BURST = 1.46;
const TAIL = .18;
const FLIGHT = .105;

export function bestOf(...orders) {
  let time = Infinity, score = 0;
  for (const order of orders) {
    if (Number.isFinite(order?.time) && order.time > 0) time = Math.min(time, order.time);
    if (Number.isFinite(order?.score)) score = Math.max(score, order.score);
  }
  return { time, score };
}

export function newOrder(rush = false, random = Math.random) {
  const pace = rush ? 1.35 : 1;
  const gaps = [2.05, 2.35, 1.94, 2.16];
  const dogs = [];
  let center = 1.6;
  for (let i = 0; i < DOGS; i++) {
    // Shuffle the middle of the shift without moving the finish line.
    if (i === 1) center += 2.8;
    if (i > 1) center += gaps.splice(Math.floor(random() * gaps.length), 1)[0];
    const speed = i === 0 ? .39 : i === 5 ? .96 : .61 + .05 * i + .12 * random();
    dogs.push({ center: center / pace, speed: speed * pace, ribbon: 0, hits: 0 });
  }
  return {
    phase: 'ready', rush, time: 0, dogs, served: 0, score: 0, streak: 0, spills: 0,
    pressure: 0, structure: 1, jets: [], marks: [], lastHit: -10, hard: false,
    feedback: '', feedbackAt: -10,
  };
}

// Distances are in boat lengths. The pickup chute speeds up outside
// the pouring zone so even the slow first boat clears the following dog.
export function distance(dog, t) {
  const d = (t - dog.center) * dog.speed;
  return d + .62 * Math.max(0, d - .5) ** 2;
}
export const inRange = (s, dog) => Math.abs(distance(dog, s.time + FLIGHT)) <= HALF_DOG;
export const target = s => s.dogs.find(dog => inRange(s, dog));
const yieldStress = structure => .86 + .17 * structure;
const sheared = (s, impulse) => s.structure * Math.exp(-.36 * impulse);
export const primed = s => s.pressure + LIGHT >= yieldStress(sheared(s, LIGHT));

export function strike(s, hard = false) {
  if (s.phase === 'ready') s.phase = 'playing';
  if (s.phase !== 'playing') return;
  s.lastHit = s.time;
  s.hard = hard;
  const impulse = hard ? HARD : LIGHT;
  s.pressure += impulse;
  s.structure = sheared(s, impulse);
  // The first drop vents the neck: a single light re-prime is safe
  // once there's sauce on the dog, but a hard hit can still blow out.
  const backPressure = s.jets.reduce((p, jet) => p + jet.stress * (jet.delivered ? .82 : 1), 0);
  if (s.pressure + backPressure > BURST) {
    s.phase = 'wave';
    return 'wave';
  }
  if (s.pressure < yieldStress(s.structure)) return primed(s) ? 'glug' : 'tap';

  // The broken plug travels down the neck. Until it clears, a fresh
  // impact acts against both the trapped air and the moving column.
  s.jets.push({
    start: s.time, arrival: s.time + FLIGHT, initial: s.pressure,
    stress: s.pressure, structure: s.structure, delivered: 0, flux: 0,
  });
  s.pressure = 0;
  return 'squirt';
}

function drain(jet, dt) {
  // Herschel–Bulkley after yield: shear rate = ((stress - yield) / K)^(1/n),
  // n = 0.5. Shear disrupts the gel; the small aperture limits peak flux.
  const gel = jet.structure;
  const shear = (Math.max(0, jet.stress - .12 * gel) / (.235 + .1 * gel)) ** 2;
  jet.flux = shear / (1 + shear / 6);
  jet.structure *= Math.exp(-4 * shear * dt);
  jet.stress -= dt * jet.flux;
  jet.delivered = Math.min(1, (jet.initial - jet.stress) / (jet.initial - TAIL));
}

function land(s, jet, signal) {
  const dog = s.dogs.find(d => Math.abs(distance(d, jet.arrival)) <= HALF_DOG);
  s.feedbackAt = s.time;
  if (!dog) {
    s.streak = 0;
    s.score = Math.max(0, s.score - 25);
    s.spills++;
    s.marks.push(s.time);
    s.feedback = 'On the counter!';
    signal('spill');
    return;
  }
  jet.dog = dog;
  dog.hits++;
  if (dog.hits > 1) {
    s.phase = 'double';
    signal('double');
    return;
  }
  const offset = Math.abs(distance(dog, jet.arrival)) / HALF_DOG;
  s.streak = offset < .34 ? s.streak + 1 : 0;
  const points = Math.round(100 - 40 * offset) + Math.max(0, s.streak - 1) * 10;
  s.served++;
  s.score += points;
  s.feedback = (s.streak ? 'Perfect! +' : 'Clean! +') + points;
  signal('clean');
}

export function advance(s, seconds, signal = () => {}) {
  while (seconds > 0 && s.phase === 'playing') {
    const dt = Math.min(1 / 120, seconds);
    seconds -= dt;
    s.time += dt;
    s.pressure *= Math.exp(-.033 * dt);
    s.structure += (1 - s.structure) * (1 - Math.exp(-.6 * dt));
    for (const jet of s.jets) {
      if (s.time < jet.arrival) continue;
      if (jet.delivered === 0) land(s, jet, signal);
      drain(jet, dt);
      if (jet.dog) jet.dog.ribbon = Math.max(jet.dog.ribbon, jet.delivered);
    }
    while (s.jets[0]?.delivered === 1) s.jets.shift();
    if (s.phase !== 'playing') return;
    if (s.dogs.some(dog => !dog.hits && distance(dog, s.time) >= EXIT)) {
      s.phase = 'missed';
      signal('missed');
    } else if (s.served === DOGS && !s.jets.length) {
      s.phase = 'won';
      signal('won');
    }
  }
}
