export const biteTime = 1.72;
export const moveTime = 1.45;
const tolerance = 1e-9;

const problems = [
  ['2 + 3', 5], ['9 − 5', 4], ['3 × 1', 3], ['8 ÷ 4', 2], ['7 − 6', 1],
  ['6 ÷ 2', 3], ['1 + 1', 2], ['5 ÷ 5', 1], ['2 × 2', 4], ['8 − 3', 5],
  ['12 ÷ 4', 3], ['6 − 4', 2], ['9 − 8', 1], ['7 − 3', 4], ['10 ÷ 2', 5],
];

export function lesson(random = Math.random) {
  const deck = [problems[0]];
  while (deck.length < 5) {
    const choices = problems.filter(p => !deck.some(([_, answer]) => answer === p[1]));
    deck.push(choices[Math.floor(random() * choices.length)]);
  }
  return {
    phase: 'writing', elapsed: 0, row: 5, calls: 0, eaten: 0,
    fry: null, gone: new Set(), bite: 0, choice: 0, deck, outcome: null, paused: false,
  };
}

export function duration(run) {
  switch (run.phase) {
    case 'writing': return 2.45 + .43 * run.row;
    case 'turning': return .82 + .115 * run.row;
    case 'watching': return 1.2;
    case 'moving': return moveTime;
    default: return Infinity;
  }
}

export const problem = run => run.deck[Math.min(run.eaten - (run.phase === 'moving' ? 1 : 0), 4)];
export const danger = run => run.phase === 'turning' && run.fry !== null;
export const canEat = run => !run.paused && run.phase === 'writing' && run.fry === null;
export const risky = run => run.phase === 'writing' &&
  duration(run) - run.elapsed + tolerance < (run.bite || biteTime);
export const rowLabel = run => run.row === 1 ? 'Front row' : 'Row ' + run.row;

function enter(run, phase) {
  run.phase = phase;
  run.elapsed = 0;
}

function end(run, outcome) {
  run.outcome = outcome;
  enter(run, 'result');
}

function grade(run) {
  end(run, run.calls === 5 ? 'gold' : run.calls ? 'honor' : 'stealth');
}

export function grab(run, index) {
  if (!canEat(run) || !Number.isInteger(index) || index < 0 || index > 4 || run.gone.has(index)) return false;
  run.fry = index;
  return true;
}

export function eat(run) {
  if (run.paused || run.phase !== 'writing' || run.fry === null || run.bite) return false;
  run.bite = biteTime;
  return true;
}

export function drop(run) {
  if (run.phase === 'writing' && !run.bite) run.fry = null;
}

export function raise(run) {
  if (run.paused || !danger(run)) return false;
  // Even a fry caught in transit disappears into the student's puffed cheek.
  run.bite = 0;
  enter(run, 'question');
  return true;
}

export function choose(run, fingers) {
  if (run.paused || run.phase !== 'question' ||
      !Number.isInteger(fingers) || fingers < 1 || fingers > 5) return false;
  run.choice = fingers;
  return true;
}

function swallow(run) {
  run.gone.add(run.fry);
  run.fry = null;
  run.eaten++;
}

export function submit(run) {
  if (run.paused || run.phase !== 'question' || !run.choice) return false;
  if (run.choice !== problem(run)[1]) {
    end(run, 'wrong');
    return true;
  }
  run.choice = 0;
  run.calls++;
  swallow(run);
  run.row = Math.max(1, run.row - 1);
  enter(run, 'moving');
  return true;
}

// Split at the next swallow or head turn so a slow frame can't eat a close call.
export function step(run, seconds) {
  if (run.paused || !Number.isFinite(seconds)) return;
  while (seconds > 0 && run.phase !== 'result' && run.phase !== 'question') {
    const span = duration(run);
    const chewing = run.phase === 'writing' && run.bite > 0;
    const dt = Math.min(seconds, span - run.elapsed, chewing ? run.bite : Infinity);
    run.elapsed += dt;
    seconds -= dt;
    if (chewing) {
      run.bite -= dt;
      if (run.bite < tolerance) {
        run.bite = 0;
        swallow(run);
        if (run.eaten === 5) return grade(run);
      }
    }
    if (run.elapsed < span) continue;
    switch (run.phase) {
      case 'writing': enter(run, 'turning'); break;
      case 'turning':
        if (danger(run)) return end(run, 'caught');
        enter(run, 'watching');
        break;
      case 'watching': enter(run, 'writing'); break;
      case 'moving':
        if (run.eaten === 5) return grade(run);
        enter(run, 'writing');
        break;
    }
  }
}

export function report(run) {
  const [math, answer] = problem(run);
  switch (run.outcome) {
    case 'stealth': return ['C+', 'Needs to participate more.',
      'Not a crumb of evidence. Try raising your hand mid-bite next time.'];
    case 'gold': return ['A+', 'Student of the Month',
      'Five brilliant answers. A suspicious amount of salt.'];
    case 'honor': return ['A', 'Honor Roll',
      'Good Participation. Just imagine what you could do after lunch.'];
    case 'wrong': return ['Oops!', 'Detention!',
      math + ' = ' + answer + '. That extra credit tastes like potatoes.'];
    default: return ['Busted!', 'Put the fries away — detention!',
      'When he turns, flick up or press Space before he spots your snack.'];
  }
}
