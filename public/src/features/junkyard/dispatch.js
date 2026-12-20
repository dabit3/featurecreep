import { HZ, minimumCrew, yards } from './yard.js';

export const pad = n => String(n).padStart(2, '0');

export function syncGrades(grades, yard, grade) {
  const key = 'featurecreep.junkyard.grades';
  // Other tabs may have cleared this or another yard since launch.
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const i of yards.keys()) {
      const best = saved?.[i];
      if (['A', 'B', 'C'].includes(best) && (!grades[i] || best < grades[i])) grades[i] = best;
    }
  } catch { /* Private windows can disable storage. */ }
  if (grade && (!grades[yard] || grade < grades[yard])) {
    grades[yard] = grade;
    try { localStorage.setItem(key, JSON.stringify(grades)); } catch { /* Keep grades in memory. */ }
  }
}

export function guidance(flight, touch) {
  const { ship, obstacle, tick, yard } = flight;
  if (!obstacle) return ['Fly to the green dock.', flight.haul < 3 ? 'Pick up any gold nuts on the way.' : 'All nuts collected. Bring it home.'];
  const free = obstacle.slots.filter(slot => !slot.pilot && !(slot.arrival > tick));
  const others = obstacle.slots.filter(slot => slot.id !== ship.slot);
  const hot = yard.hot ? 'Grips cut out after 5 seconds.' : '';
  if (ship.slot >= 0) {
    if (others.every(slot => slot.pilot)) return ['Hold steady.', 'The stack is breaking loose.'];
    if (!free.length) return ['Wait for your ghost.', hot || 'Keep pushing until it gets here.'];
    if (flight.slots[ship.slot].arrival > tick) return ['Your ghost is headed here.', 'Back away and push a different wreck.'];
    return ['Hit Loop to make a ghost.', hot || 'It will repeat this push next time.', true];
  }
  if (ship.recoil > 0 && yard.hot) return ['Grip released.', 'Line up and push again.'];
  if (!free.length) return ['Let the ghosts push.', 'Time your crossing with the release.'];
  if (free.length < obstacle.slots.length) {
    return [free.length === 1 ? 'Push the other wreck.' : 'Push a free wreck.', hot || 'Your ghost takes the blue one.'];
  }
  if (tick < HZ * 5 && !flight.ghosts.length) {
    return [obstacle.slots.length === 2 ? 'Push either wreck.' : 'Push any wreck.', hot ||
      (touch ? 'Tap a wreck or drag to steer.' : 'Click a wreck or steer with WASD or arrows.')];
  }
  return ['Push a wreck at the arrows.', hot || 'Make a ghost to help clear the stack.'];
}

export function receipt(flight) {
  const loops = flight.ghosts.length + 1;
  const par = minimumCrew(flight.yard);
  const grade = ['C', 'B', 'A'][Number(loops <= par) + Number(flight.haul === 3)];
  const time = (flight.tick / HZ).toFixed(1);
  const report = loops + ' loops · ' + par + ' minimum\n' + flight.haul + ' / 3 nuts salvaged\nFinal flight: ' + time + ' s';
  return { grade, report };
}
