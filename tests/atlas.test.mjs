import test from 'node:test';
import assert from 'node:assert/strict';
import {
  towns, start, advance, links, neighbors, edible, underground, left, route, outcome, rating,
} from '../public/src/features/atlas/towns.js';
import { projectTown, selectDirection, pick, pathPoint } from '../public/src/features/atlas/projection.js';
import { keyBindings } from '../public/src/features/atlas/controls.js';

// Independent forward search: for each configuration, try every legal next
// bite from every reachable street or tunnel. More-eaten masks are solved first.
function verifyRoutes(town) {
  const n = town.flavors.length;
  const solved = [];
  for (let eaten = (1 << n) - 1; eaten >= 0; eaten--) {
    const intact = town.flavors.map((_, i) => i).filter(i => !(eaten & (1 << i)));
    solved[eaten] = [];
    for (let at = 0; at <= n; at++) {
      const state = { town, at, eaten };
      let best = { saved: 0, moves: Infinity };
      const queue = [at], distances = new Map([[at, 0]]);
      const check = (saved, moves) => {
        if (saved > best.saved || (saved === best.saved && moves < best.moves)) best = { saved, moves };
      };
      for (const pos of queue) {
        const cost = distances.get(pos);
        if (pos === n) {
          if (intact.length) check(intact.length, cost);
          continue;
        }
        for (const to of intact) {
          if (to === pos) continue;
          const remaining = solved[eaten | (1 << to)][pos];
          check(remaining.saved, 1 + cost + remaining.moves);
        }
        for (const to of neighbors({ ...state, at: pos })) {
          if (distances.has(to)) continue;
          distances.set(to, cost + 1);
          queue.push(to);
        }
      }
      solved[eaten][at] = best;
      assert.equal(left(state), intact.length);
      if (!best.saved) {
        assert.equal(outcome(state), intact.length ? 'stranded' : 'empty');
        assert.equal(route(state), undefined);
      } else {
        const hint = route(state);
        assert.equal(hint.moves, best.moves);
        assert.equal(hint.saved, best.saved);
        if (at === n) {
          assert.equal(outcome(state), 'won');
          assert.equal(hint.action, null);
        } else {
          assert.equal(outcome(state), null);
          const next = advance(state, hint.action);
          assert.equal(route(next).saved, best.saved);
          assert.equal(route(next).moves, best.moves - 1);
        }
      }
      assert.equal(edible(state, at), false);
      assert.equal(advance(state, { type: 'eat', to: at }), state);
      assert.equal(advance(state, { type: 'eat', to: n }), state);
    }
  }
}

for (const [index, town] of towns.entries()) {
  test(town.name + ': every state has a best hint, a win, or an explicit loss', () => {
    verifyRoutes(town);
    const state = start(town);
    assert.equal(route(state).saved, [4, 3, 3][index]);
    assert.equal(route(state).moves, [5, 12, 17][index]);
    assert.equal(route(state).action.type, 'walk');
  });

  test(town.name + ': enumerate reachable wins, recoveries and irreversible bites', () => {
    const queue = [start(town)], seen = new Set(), endings = new Set(), scores = new Set();
    for (const state of queue) {
      const key = state.at + ':' + state.eaten;
      if (seen.has(key)) continue;
      seen.add(key);
      const result = outcome(state);
      if (result) {
        endings.add(result);
        if (result === 'won') {
          assert.ok(left(state) >= 1);
          scores.add(rating(state));
        }
        assert.equal(advance(state, { type: 'walk', to: 0 }), state);
        continue;
      }
      for (const to of neighbors(state)) {
        const next = advance(state, { type: 'walk', to });
        assert.equal(next.at, to);
        assert.equal(next.eaten, state.eaten);
        queue.push(next);
      }
      town.flavors.forEach((_, to) => {
        if (!edible(state, to)) return;
        const next = advance(Object.freeze(state), { type: 'eat', to });
        assert.equal(left(next), left(state) - 1);
        assert.equal(next.at, state.at);
        assert.ok(underground(next, to));
        assert.equal(advance(next, { type: 'eat', to }), next);
        for (const pair of links(next).filter(pair => pair.includes(to))) {
          assert.ok(!town.streets.includes(pair));
        }
        queue.push(next);
      });
    }
    assert.deepEqual(endings, new Set(['empty', 'stranded', 'won']));
    assert.deepEqual(scores, new Set([1, 2, 3]));
    assert.equal(seen.size, [151, 170, 919][index]);
  });
}

test('Neapolitan requires crossing the Blueberry bridge before carving its underpass', () => {
  const initial = start(towns[1]);
  const bite = { type: 'eat', to: 1 };
  assert.equal(outcome(advance(initial, bite)), 'stranded');
  const bridge = [3, 1].reduce((state, to) => advance(state, { type: 'walk', to }), initial);
  assert.equal(advance(bridge, bite), bridge);
  const across = advance(bridge, { type: 'walk', to: 2 });
  const underpass = advance(across, bite);
  assert.equal(route(underpass).saved, 3);
  assert.deepEqual(neighbors(advance(underpass, { type: 'walk', to: 1 })), [2, 5]);
  assert.deepEqual(neighbors(bridge), [3, 2]);
});

test('printable keys use the layout, releases track the switch and virtual keys still work', () => {
  const keys = keyBindings();
  const azerty = { key: 'Z', code: 'KeyW' };
  assert.equal(keys.press(azerty).action, 'undo');
  assert.deepEqual(keys.press({ key: 'w', code: 'KeyW' }), { repeat: true });
  keys.release({ key: 'w', code: 'KeyW' });
  assert.equal(keys.press(azerty).action, 'undo');
  keys.release({ key: 'z' });
  assert.equal(keys.press({ key: 'Z' }).action, 'undo');
  keys.release(azerty);
  assert.deepEqual(keys.press({ key: 'w', code: 'KeyZ' }), { action: 'aim', args: [0, -1] });
  assert.deepEqual(keys.press({ key: 'e', repeat: true }), { repeat: true });
  assert.equal(keys.press({ key: 'Unidentified', code: 'Space' }).action, 'confirm');
  keys.clear();
  assert.equal(keys.press({ key: ' ' }).action, 'confirm');
  assert.equal(keys.press({ key: 'q', code: 'KeyA' }), null);
});

test('projected targets match taps, and the walker follows the pavers in both directions', () => {
  for (const town of towns) {
    for (const eaten of [0, 85, 170, 255]) {
      const state = { town, at: 0, eaten };
      for (let turn = 0; turn < 16; turn++) {
        for (const tilt of [0, .5, 1]) {
          const view = projectTown(state, 384, turn % 2 ? 208 : 480, turn * Math.PI / 8, tilt);
          for (const node of view.nodes) assert.equal(pick(view, node.x, node.y), node.i);
          for (const [i, j] of links(state)) {
            for (const t of [0, .25, .5, .75, 1]) {
              const p = pathPoint(view, view.nodes[i], view.nodes[j], t);
              const q = pathPoint(view, view.nodes[j], view.nodes[i], 1 - t);
              assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-7);
            }
          }
        }
      }
    }
  }
});

test('every edible scoop remains keyboard selectable, including a surrounded center', () => {
  for (const town of towns) {
    for (let eaten = 0; eaten < (1 << town.flavors.length); eaten++) {
      for (let at = 0; at < town.flavors.length; at++) {
        const state = { town, eaten, at };
        const view = projectTown(state, 400, 230, eaten / 24, at % 2);
        const choices = view.nodes.filter(n => edible(state, n.i)).map(n => n.i);
        const reached = new Set();
        let cursor = state.at;
        for (let n = 0; n < choices.length; n++) {
          cursor = selectDirection(view, cursor, choices, 1, 0);
          reached.add(cursor);
        }
        assert.deepEqual(reached, new Set(choices));
      }
    }
  }
});
