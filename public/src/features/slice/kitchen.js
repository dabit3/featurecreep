export const courses = ['I. Produce Prep', 'II. Studio Unlocks', 'III. Mystery Centerpiece'];
export const photoGrade = 85;
export const surprises = ['😍', '😎', '🥰', '😜', '🤩', '😋'];

// Length and diameter are in mm; beat is seconds of travel per target slice.
function ingredient(id, name, length, diameter, count, beat) {
  return { id, name, length, diameter, count, beat, target: length / count };
}

export const ingredients = [
  ingredient('kiwi', 'Kiwi', 66, 48, 6, 1.20),
  ingredient('orange', 'Orange', 80, 80, 5, 1.04),
  ingredient('avocado', 'Avocado', 114, 78, 6, .96),
  ingredient('melon', 'Watermelon', 240, 205, 8, .91),
  ingredient('soap', 'Soap Bar', 90, 58, 6, .86),
  ingredient('candle', 'Layered Candle', 112, 75, 7, .81),
  ingredient('rainbow', 'Rainbow Cake', 160, 102, 8, .76),
  ingredient('mystery', 'Mystery Cake', 152, 100, 8, .88),
];

export const levels = ingredients.map((item, i) => ({
  name: item.name, items: [item], course: i < 4 ? 0 : i < 7 ? 1 : 2,
  pass: i < 4 ? 70 : i < 7 ? 75 : 80,
}));
levels.push({
  name: 'Market Medley', course: 2, pass: 80,
  items: [0, 1, 3].map((i, stage) => ({ ...ingredients[i], beat: .82 - .07 * stage })),
});

export function unlocked(index, best) {
  return index < 4 || (index === 4
    ? levels.slice(0, 4).every((level, i) => best[i] >= level.pass)
    : best[index - 1] >= levels[index - 1].pass);
}

export function nextLevel(index, best) {
  if (index < 4) {
    const missing = levels.findIndex((level, i) => i < 4 && !(best[i] >= level.pass));
    return missing >= 0 ? missing : 4;
  }
  return (index + 1) % levels.length;
}

export function grade(width, target) {
  return Math.max(0, Math.round(100 * (1 - Math.abs(width - target) / target)));
}

export function millimetres(n) {
  return Number(n.toFixed(1)) + ' mm';
}

export function newRun(index = 0, previous = []) {
  const level = levels[index];
  const item = level.items[previous.length];
  return {
    index, level, item, previous, pieces: [], phase: 'ready',
    position: item.target, last: 0, sinceCut: Infinity, finishTime: 0,
  };
}

export function score(run) {
  const scores = run.pieces.map(piece => piece.grade);
  const expected = run.phase === 'ready' || run.phase === 'rolling'
    ? scores.length : run.item.count;
  return expected ? Math.round(scores.reduce((sum, value) => sum + value, 0) / expected) : 0;
}

export function overall(run) {
  const grades = [...run.previous, score(run)];
  return Math.round(grades.reduce((sum, s) => sum + s, 0) / grades.length);
}

export function verdict(run) {
  const more = run.previous.length + 1 < run.level.items.length;
  const missed = run.item.id === 'mystery' && !run.surprise;
  const value = more ? score(run) : overall(run);
  const passed = value >= run.level.pass && !missed;
  return { more, missed, value, passed, photo: passed && value >= photoGrade };
}

// Measure at the actual plane of the knife. The heel is a real piece too:
// ignoring it would reward repeated thin cuts or letting the fruit roll past.
function measure(run, end, heel = false) {
  const { item, last } = run;
  const width = end - last;
  const piece = { width, end, heel, grade: grade(width, item.target) };
  if (!heel && item.id === 'mystery' && Math.abs(end - item.length / 2) <= item.target * .16 && !run.surprise) {
    piece.surprise = run.surprise = surprises[Math.floor(Math.random() * surprises.length)];
  }
  if (item.id === 'avocado' && last < item.length * .41 && end >= item.length * .41) {
    piece.stone = true;
  }
  run.last = end;
  run.pieces.push(piece);
}

function finish(run) {
  measure(run, run.item.length, true);
  run.position = run.item.length;
  run.phase = 'settling';
}

export function cut(run) {
  if (!['ready', 'rolling'].includes(run.phase) || run.sinceCut < .105) return false;
  run.phase = 'rolling';
  run.sinceCut = 0;
  measure(run, run.position);
  if (run.pieces.length === run.item.count - 1) finish(run);
  return true;
}

export function advance(run, seconds, slow = false, reduced = false) {
  run.sinceCut += seconds;
  if (run.phase === 'rolling') {
    const { target, beat, length } = run.item;
    run.position += seconds * target / beat * (slow ? .65 : 1);
    if (run.position >= length) finish(run);
  } else if (run.phase === 'settling') {
    run.finishTime += seconds;
    if (run.finishTime >= (reduced ? .45 : verdict(run).photo ? 1.88 : 1.12)) run.phase = 'result';
  }
}

export function hint(run, slow) {
  const { item, pieces, position, last, phase } = run;
  if (phase === 'result' || phase === 'settling') {
    if (verdict(run).missed) return 'The emoji stayed hidden. Make cut four at exactly 76 mm across the cake.';
    if (pieces.length < item.count) return 'The end rolled past. Tap before the pointer leaves the green band. Try Slow roll for more time.';
    const worst = pieces.reduce((a, b) => a.grade < b.grade ? a : b);
    if (worst.grade === 100) return 'Spot on. Try the next ingredient: its size and tempo are different.';
    return 'Your least even slice was ' + millimetres(worst.width) + '. Aim for ' + millimetres(item.target) + ' each time, including the last piece.';
  }
  const interval = (item.beat / (slow ? .65 : 1)).toFixed(2);
  if (phase === 'ready') return 'The first cut is lined up. Tap once, then every ' + interval + ' seconds as the needle reaches the green line. The last piece is measured automatically.';
  const width = position - last;
  const remaining = item.count - pieces.length;
  const aim = (item.length - last) / remaining;
  const centre = item.id === 'mystery' && !run.surprise && last < item.length / 2;
  const next = centre ? (item.length / 2 - last) / Math.max(1, item.count / 2 - pieces.length) : aim;
  const timing = width >= next * .94 ? 'Cut as soon as you resume.' : 'Wait another ' + millimetres(next - width) + ' before cutting.';
  return timing + ' ' + (centre
    ? 'Line up the gold centre mark at 76 mm to reveal the emoji.'
    : 'Split the remaining ' + millimetres(item.length - last) + ' into ' + remaining + ' pieces of about ' + millimetres(aim) + '.');
}
