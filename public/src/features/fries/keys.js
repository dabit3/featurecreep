const actions = new Map([
  ['e', 'eat'], ['arrowdown', 'eat'], ['enter', 'enter'],
  ['w', 'raise'], ['arrowup', 'raise'], [' ', 'raise'],
  ['p', 'pause'], ['r', 'retry'], ['?', 'help'], ['h', 'hint'], ['m', 'sound'],
  ...[1, 2, 3, 4, 5].map(n => [String(n), n]),
]);

const code = event => event.code && event.code !== 'Unidentified' ? event.code : '';

export function lessonKeys() {
  const down = new Map();
  return {
    press(event) {
      const key = event.key.toLowerCase();
      const action = actions.get(key);
      if (!action) return;
      const id = code(event) || key;
      if (event.repeat || down.has(id)) return null;
      down.set(id, key);
      return action;
    },
    release(event) {
      const id = code(event);
      if (id && down.delete(id)) return;
      const key = event.key.toLowerCase();
      for (const [held, name] of down) {
        if (key === name && (!id || held === key)) down.delete(held);
      }
    },
    clear() { down.clear(); },
  };
}

export function tapCandidate(start, point) {
  if (!start || Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) >= 14) return null;
  return start;
}

export function flicked(start, end) {
  const dy = start.clientY - end.clientY;
  return dy > 24 && dy > Math.abs(start.clientX - end.clientX) * .85 &&
    end.timeStamp - start.timeStamp < 350;
}
