import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, mergeScores, neighbors, outcome, rooms, route, start, surface, version } from '../public/src/features/rewind/rooms.js';

test('saving from an older tab retains new unlocks and the best score from either tab', () => {
  assert.deepEqual(mergeScores([7, 8], [5, 10, 12, 0, -1, '23']), [5, 8, 12, null, null, null]);
  assert.deepEqual(mergeScores([5], null), [5, null, null, null, null, null]);
});

test('the same crossing changes from a wall to a bridge to open water', () => {
  const room = rooms[0];
  const span = room.nodes.get('AE');
  assert.deepEqual([3, 2, 1].map(rev => surface(span, rev)), ['wall', 'bridge', 'water']);
  const initial = start(room);
  assert.equal(route(room, initial, 'E'), null);
  const open = advance(room, initial, 'rewind');
  assert.equal(open.at, initial.at);
  assert.equal(initial.rev, 3);
  assert.deepEqual(route(room, open, 'E'), ['SA', 'A', 'AE', 'E']);
  assert.equal(advance(room, open, 'E'), open);
});

test('a bridge can disappear underfoot, and v0.0.0 has no floor anywhere', () => {
  const room = rooms[1];
  const bridge = advance(room, start(room), 'SA');
  let state = advance(room, bridge, 'rewind');
  assert.equal(outcome(room, state), 'lost');
  assert.equal(route(room, state), null);
  assert.deepEqual(neighbors(room, state), []);
  assert.equal(advance(room, state, 'A'), state);
  assert.equal(outcome(room, bridge), 'playing');
  while (state.rev) state = advance(room, state, 'rewind');
  assert.equal(version(state.rev), 'v0.0.0');
  assert.equal(outcome(room, state), 'empty');
  assert.equal(advance(room, state, 'rewind'), state);
  for (const node of room.nodes.values()) assert.equal(surface(node, 0), 'water');
});

test('sun keys cannot be farmed; reaching the arch without one is not a win', () => {
  const room = rooms[2];
  const play = (...actions) => actions.reduce((s, a) => advance(room, s, a), start(room));
  const key = play('SA', 'A', 'SA', 'A', 'rewind');
  assert.equal(key.keys, 'A');
  const locked = play('rewind', 'SB', 'B', 'rewind', 'BC', 'C', 'CE', 'E');
  assert.equal(locked.at, 'E');
  assert.equal(outcome(room, locked), 'playing');
  assert.equal(route(room, locked), null);
});

for (const room of rooms) {
  test(room.name + ': hints solve every room using only legal, reversible steps', () => {
    let state = start(room);
    const actions = route(room, state);
    assert.ok(actions.includes('rewind'));
    for (const [i, action] of actions.entries()) {
      assert.equal(outcome(room, state), 'playing');
      assert.equal(route(room, state).length, actions.length - i);
      const next = advance(room, state, action);
      assert.equal(next.moves, i + 1);
      if (action === 'rewind') {
        assert.equal(next.rev, state.rev - 1);
        assert.equal(next.keys, state.keys);
      } else {
        const a = room.nodes.get(state.at);
        const b = room.nodes.get(next.at);
        assert.equal(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), .5);
        assert.ok(b.links.includes(a.id));
      }
      state = next;
    }
    assert.equal(outcome(room, state), 'won');
    assert.equal(state.at, 'E');
    assert.deepEqual(new Set(state.keys), new Set(room.keys));
    assert.equal(advance(room, state, 'rewind'), state);
  });
}
