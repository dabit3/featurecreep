const turns = new Map([
  ['arrowleft', -3], ['arrowright', 3], ['a', -3], ['d', 3], ['q', -1], ['e', 1],
]);

export function crankKeys() {
  const held = new Map();
  const code = event => event.code && event.code !== 'Unidentified' ? event.code : '';
  return {
    press(event) {
      const key = event.key.toLowerCase();
      const amount = turns.get(key);
      if (!amount) return;
      const id = code(event) || key;
      if (held.has(id) || event.repeat) return 0;
      held.set(id, { key, amount, delay: .22 });
      return amount;
    },
    release(event) {
      if (held.delete(code(event))) return;
      const key = event.key.toLowerCase();
      for (const [id, press] of held) {
        if (press.key === key && (!code(event) || id === key)) held.delete(id);
      }
    },
    advance(dt) {
      let change = 0;
      for (const press of held.values()) {
        press.delay -= dt;
        while (press.delay <= 0) {
          change += press.amount;
          press.delay += Math.abs(press.amount) === 1 ? .065 : .038;
        }
      }
      return change;
    },
    clear: () => held.clear(),
  };
}
