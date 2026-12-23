import test from 'node:test';
import assert from 'node:assert/strict';
import { bridge, Delivery, place, placements, postcards, shape } from '../public/src/features/stamp/delivery.js';
import { shortcut } from '../public/src/features/stamp/keys.js';
import { cellAt, dropPosition, itinerary, layout } from '../public/src/features/stamp/postcard.js';

// Clockwise turns from the original engraving, row, and the original corner to sacrifice.
const solutions = [
  [[0, 0, 0], [2, 0, 1], [2, 1, 2], [2, 0, 3]],
  [[0, 1, 1], [3, 0, 3], [0, 1, 2], [0, 0, 0]],
  [[2, 1, 3], [0, 0, 1], [1, 2, 2], [1, 1, 0]],
];

function setPose(game, { rotation, x, y }) {
  for (let i = 0; i < 4 && game.state.rotation !== rotation; i++) game.rotate();
  game.position(x, y);
}

function cross(game) {
  assert.equal(game.advance(), true);
  assert.equal(game.state.phase, 'cross');
  assert.equal(game.advance(), true);
}

postcards.forEach((card, i) => {
  test(card.name + ': one stamp, four dry paths, exactly four different scraps', () => {
    const game = new Delivery(card);
    const states = [];
    for (const [step, [rotation, y, id]] of solutions[i].entries()) {
      assert.equal(game.state.parked, true);
      assert.equal(game.advance(), false);
      assert.equal(game.state.ids.length, 4 - step);
      assert.equal(game.state.step, step);
      setPose(game, { rotation, x: 0, y });
      const path = game.path;
      assert.ok(path);
      for (const mode of ['wide', 'portrait', 'close']) {
        const board = layout(mode, card, step);
        const g = board.gaps[step];
        const trip = itinerary(board, game.state, path);
        assert.deepEqual(trip[0], board.islands[step]);
        assert.deepEqual(trip.at(-1), board.islands[step + 1]);
        const ids = trip.slice(2, -2).map(p => cellAt(p, g, game.state).id);
        assert.deepEqual(ids, (g.reverse ? [...path].reverse() : path).map(c => c.id));
      }
      states.push(structuredClone(game.state));
      assert.ok(game.advance());
      assert.equal(game.state.phase, 'cross');
      states.push(structuredClone(game.state));
      const before = structuredClone(game.cells.find(c => c.id === id));
      assert.ok(game.advance());
      if (step < 3) {
        assert.equal(game.state.phase, 'peel');
        game.select(id);
        states.push(structuredClone(game.state));
        assert.ok(game.advance());
      }
      assert.deepEqual(game.state.scraps.at(-1), { ...before, rotation });
      assert.ok(!game.state.ids.includes(id));
    }
    assert.equal(game.state.phase, 'won');
    assert.deepEqual(game.state.ids, []);
    assert.deepEqual(game.state.scraps.map(c => c.id).sort(), [0, 1, 2, 3]);
    assert.equal(game.advance(), false);
    while (states.length) {
      game.undo();
      assert.deepEqual(game.state, states.pop());
    }
    game.undo();
    assert.deepEqual(game.state, new Delivery(card).state);
    assert.equal(game.canUndo, false);
  });

  test(card.name + ': hints find a complete route from each viable tear and flag dead ends', () => {
    const game = new Delivery(card);
    function explore() {
      const { pose } = game.hint();
      assert.ok(pose);
      setPose(game, pose);
      cross(game);
      if (game.state.phase !== 'won') {
        const safe = game.hint().id;
        for (const id of game.state.ids) {
          game.select(id);
          const s = structuredClone(game.state);
          const advised = game.hint().id;
          assert.ok(game.advance());
          if (game.blocked) {
            assert.notEqual(id, safe);
            assert.notEqual(id, advised);
            assert.match(game.hint().text, /Undo/);
            assert.equal(game.advance(), false);
          } else {
            assert.equal(id, advised);
            explore();
          }
          game.undo();
          assert.deepEqual(game.state, s);
        }
      }
      game.undo();
      game.undo();
    }
    explore();
  });
});

test('every highlighted cell accepts an off-center tap without moving the hinted bridge', () => {
  for (const [i, card] of postcards.entries()) {
    const game = new Delivery(card);
    for (const [step, [rotation, y, id]] of solutions[i].entries()) {
      while (game.state.rotation !== rotation) game.rotate();
      const { pose } = game.hint();
      const gap = layout('portrait', card, step).gaps[step];
      for (const cell of place(game.state.ids, pose)) {
        for (const offset of [.15, .85]) {
          const point = [gap.x + cell.x + .5, gap.y + cell.y + offset];
          game.position(...dropPosition(point, gap, game, pose));
          assert.ok(game.path);
          assert.equal(game.state.y, y);
        }
      }
      cross(game);
      if (step < 3) {
        game.select(id);
        game.advance();
      }
    }
  }
});

test('rotating keeps engraving identities and normalizes the surviving edge', () => {
  assert.deepEqual(shape([0, 1, 2, 3], 1).cells, [
    { id: 0, x: 1, y: 0 }, { id: 1, x: 1, y: 1 },
    { id: 2, x: 0, y: 0 }, { id: 3, x: 0, y: 1 },
  ]);
  const game = new Delivery();
  game.rotate(-1);
  assert.equal(game.state.rotation, 3);
  game.rotate(1);
  assert.equal(game.state.rotation, 0);
  assert.equal(shape([2, 3], 0).height, 1);
  assert.equal(shape([2, 3], 1).width, 1);
  assert.deepEqual(shape([3], 2).cells, [{ id: 3, x: 0, y: 0 }]);
});

test('a bridge touches both pins, never crosses ink, outside edges or diagonal seams', () => {
  const [first, ink, wide] = postcards[0].gaps;
  const cells = ids => place(ids, { rotation: 0, x: 0, y: 0 });
  assert.equal(bridge(first, cells([0, 3])), null);
  assert.equal(bridge(first, cells([0, 1])), null);
  assert.equal(bridge(ink, cells([0, 1, 2, 3])), null);
  assert.equal(bridge(first, [...cells([0, 1, 3]), { x: -1, y: 1 }]), null);
  assert.deepEqual(bridge(ink, cells([0, 1, 2])).map(c => c.id), [2, 0, 1]);
  for (const diagonal of [[0, 3], [1, 2]]) assert.deepEqual(placements(wide, diagonal), []);
});

test('the L elbow is a trap; undo returns to that same folded corner', () => {
  const game = new Delivery();
  game.move(1, 1);
  cross(game);
  game.select(3);
  game.advance();
  game.position(0, 0);
  cross(game);
  game.select(0);
  game.advance();
  assert.match(game.blocked, /Diagonal/);
  game.undo();
  assert.equal(game.state.selected, 0);
  game.move(1, 0);
  assert.equal(game.state.selected, 1);
  game.advance();
  assert.equal(game.blocked, '');
  assert.equal(game.state.ids.length, 2);
});

test('starred postcards constrain both early tears and rotation even for the intact stamp', () => {
  const alpine = new Delivery(postcards[1]);
  assert.deepEqual(alpine.safe, [1, 2, 3]);
  const night = new Delivery(postcards[2]);
  assert.deepEqual(night.safe, [3]);
  night.position(0, 1);
  assert.equal(night.advance(), false);
  night.rotate();
  night.rotate();
  cross(night);
  night.select(0);
  night.advance();
  assert.match(night.blocked, /gold star/);
});

test('shortcuts follow printed letters, not US positions, and repeats cannot tear or retry', () => {
  for (const [key, code, action] of [
    ['A', 'KeyQ', 'left'], ['q', 'KeyA', 'back'], ['z', 'KeyY', 'undo'],
    ['w', 'Comma', 'up'], ['e', 'KeyD', 'rotate'], ['s', 'Semicolon', 'down'],
    ['h', 'KeyJ', 'hint'], ['?', 'Slash', 'help'], [' ', 'Space', 'go'], ['Enter', 'Enter', 'go'],
  ]) {
    assert.equal(shortcut({ key, code }), action);
    assert.equal(shortcut({ key, code, ctrlKey: true }), undefined);
  }
  assert.equal(shortcut({ key: 'ArrowRight', repeat: true }), 'right');
  for (const key of ['r', 'p', 'z', ' ', 'h', 'q', 'e']) {
    assert.equal(shortcut({ key, repeat: true }), undefined);
  }
  assert.equal(shortcut({ key: 'w', isComposing: true }), undefined);
});

test('holding Enter cannot synthesize repeated native button clicks', () => {
  const event = { key: 'Enter', preventDefault() { this.defaultPrevented = true; } };
  assert.equal(shortcut(event), 'go');
  assert.ok(!event.defaultPrevented);
  event.repeat = true;
  assert.equal(shortcut(event), undefined);
  assert.equal(event.defaultPrevented, true);
});
