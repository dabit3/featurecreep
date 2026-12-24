import test from 'node:test';
import assert from 'node:assert/strict';
import { decks } from '../public/src/features/glue/decks.js';
import { arrows, move, solve, start } from '../public/src/features/glue/rules.js';
import { binding } from '../public/src/features/glue/keys.js';

const play = (state, digits) => [...digits].reduce((s, key) => move(s, key - 1).next, state);
const open = { rows: ['.....', '.....', '..R..', '.....', '.....'] };

test('all eight shadows are exact, single-use, and previews leave the undo snapshot intact', () => {
  const initial = start(open);
  const seen = new Set();
  for (const [slot, { dx, dy }] of arrows.entries()) {
    const t = move(initial, slot);
    assert.deepEqual(t.route, [{ x: 2 + dx, y: 2 + dy }]);
    assert.deepEqual(t.drop, { x: 2 + 2 * dx, y: 2 + 2 * dy });
    assert.deepEqual(t.next.pads, [{ ...t.drop, slot }]);
    assert.deepEqual(move(initial, slot), t);
    assert.equal(move(t.next, slot), null);
    seen.add(JSON.stringify(t.drop));
  }
  assert.equal(seen.size, 8);
  assert.deepEqual(initial, start(open));
});

const solutions = ['537', '3257', '7485', '14623', '58731', '657314', '5742168', '81476532'];
for (const [i, deck] of decks.entries()) {
  test(deck.name + ': the recorded route and shortest live hints reach the pod', () => {
    assert.equal(deck.rows.length, 5);
    assert.ok(deck.rows.every(row => /^[.v#RP]{7}$/.test(row)));
    const map = deck.rows.join('');
    for (const symbol of ['R', 'P']) assert.equal(map.split(symbol).length, 2);
    const initial = start(deck);
    const won = play(initial, solutions[i]);
    assert.equal(won.status, 'escaped');
    assert.equal(move(won, 0), null);
    assert.equal(solutions[i].length, deck.par);
    let state = initial;
    for (let remaining = deck.par; remaining > 0; remaining--) {
      const hint = solve(state);
      assert.equal(hint.length, remaining);
      state = move(state, hint[0]).next;
    }
    assert.equal(state.status, 'escaped');
    assert.deepEqual(solve(state), []);
  });
}

test('a chute eats the key but not the preceding step; a launch clears the gap', () => {
  const drop = move(play(start(decks[2]), '7'), 3);
  assert.equal(drop.discard, 'chute');
  assert.equal(drop.next.pads.length, 1);
  assert.equal(drop.next.status, 'playing');
  const vault = move(drop.next, 7);
  assert.equal(vault.discard, 'chute');
  assert.deepEqual(vault.route, [{ x: 3, y: 2 }, { x: 3, y: 4 }]);
  assert.equal(vault.next.pads.length, 1);
  const fall = move(start(decks[0]), 2);
  assert.equal(fall.next.status, 'fell');
  assert.equal(solve(fall.next), null);
});

test('vents support keys and a launch can vault the vent without firing its pad', () => {
  const deck = { rows: ['R.vP'] };
  const t = move(start(deck), 4);
  assert.equal(t.discard, null);
  assert.deepEqual(t.next.pads, [{ x: 2, y: 0, slot: 4 }]);
  const spring = { ...start(deck), pads: [{ x: 1, y: 0, slot: 4 }, { x: 2, y: 0, slot: 3 }] };
  assert.equal(move(spring, 4).next.status, 'escaped');
});

test('the last key launches twice, stays relative to the first step and wins over empty', () => {
  const t = move(play(start(decks[7]), '8147653'), 1);
  assert.deepEqual(t.drop, { x: 2, y: 1 });
  assert.deepEqual(t.route, [{ x: 2, y: 2 }, { x: 4, y: 2 }, { x: 6, y: 4 }]);
  assert.equal(t.next.available, 0);
  assert.equal(t.next.status, 'escaped');
});

test('flyovers miss the pod; a covered tile keeps its original spring', () => {
  const state = start({ rows: ['R.P.'] });
  state.pads = [{ x: 1, y: 0, slot: 4 }];
  const t = move(state, 4);
  assert.equal(t.discard, 'pod');
  assert.equal(t.next.robot.x, 3);
  assert.equal(t.next.status, 'playing');
  const occupied = { ...start(open), pads: [{ x: 4, y: 2, slot: 1 }] };
  assert.equal(move(occupied, 4).discard, 'occupied');
  assert.deepEqual(move(occupied, 4).next.pads, occupied.pads);
});

test('edges, exhaustion, cycles and unsolvable detours terminate', () => {
  const s = start({ rows: ['R...'] });
  const t = move(s, 3);
  assert.equal(t.discard, 'edge');
  assert.equal(t.next.status, 'fell');
  assert.equal(move({ ...s, available: 16 }, 4).next.status, 'empty');
  const loop = { ...s, pads: [{ x: 1, y: 0, slot: 4 }, { x: 3, y: 0, slot: 3 }] };
  assert.equal(move(loop, 4).next.status, 'loop');
  const detour = move(start(decks[7]), 3).next;
  assert.equal(detour.status, 'playing');
  assert.equal(solve(detour), null);
});

test('bindings prefer printed keys and fall back to physical digits and letters', () => {
  for (const [key, code, action] of [
    ['&', 'Digit1', 0], ['é', 'Digit2', 1], ['Unidentified', 'Numpad8', 7],
    ['ArrowUp', 'ArrowUp', 1], ['z', 'KeyW', 'undo'], ['w', 'KeyZ', 1],
    ['q', 'KeyA', 3], ['y', 'KeyZ', 'undo'], ['o', 'KeyS', 6], ['e', 'KeyD', 4],
    ['Backspace', 'Backspace', 'undo'], ['R', 'KeyR', 'reset'], ['?', 'Slash', 'help'],
    ['Unidentified', 'KeyI', 'hint'], ['H', 'KeyJ', 'help'], ['m', 'Semicolon', 'sound'],
    ['p', 'KeyR', 'pause'],
  ]) assert.equal(binding({ key, code }), action, key);
  for (const flag of ['ctrlKey', 'altKey', 'metaKey', 'isComposing']) {
    assert.equal(binding({ key: 'r', code: 'KeyR', [flag]: true }), undefined);
  }
});
