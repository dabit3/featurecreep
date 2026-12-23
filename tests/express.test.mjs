import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timetable, dropTime, weeks } from '../public/src/features/express/timetable.js';
import { actionFor, physicalKey } from '../public/src/features/express/controls.js';
import { calendarLayout } from '../public/src/features/express/paper.js';

function run(game, seconds, axis = 0) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) game.tick(1 / 120, axis);
}

function drop(game, ...days) {
  for (const day of days) game.pull(day);
  run(game, .6);
}

test('lower-row pin targets clear the bottom of every upper calendar page', () => {
  for (const [w, h] of [[390, 546], [375, 514], [430, 634], [768, 726]]) {
    const { pages, board, tall } = calendarLayout(w, h);
    assert.ok(tall);
    for (const upper of pages.slice(0, 4)) {
      assert.ok(upper.hitTop > 0);
      for (const lower of pages.slice(4)) {
        assert.ok(lower.hitTop > upper.y + upper.h, 'overlapping rows at ' + w + '×' + h);
        assert.ok(lower.y + lower.h < board);
      }
    }
  }
});

test('a falling day only becomes part of the floor when it lands', () => {
  const sounds = [];
  const game = new Timetable(0, cue => sounds.push(cue));
  game.pull(0);
  game.pull(0);
  assert.deepEqual(sounds, ['pop']);
  game.tick(dropTime - .001);
  assert.equal(game.deck(0), undefined);
  game.tick(.002);
  assert.deepEqual(sounds, ['pop', 'thump']);
  assert.equal(game.deck(0).day, 0);
  assert.equal(game.history.length, 1);
  run(game, 2, 1);
  assert.equal(game.player.x, game.deck(0).end);
  assert.equal(game.visited, 0);
});

test('Tuesday erases the ink on the wall; Undo rewinds both the commuter and a falling page', () => {
  const game = new Timetable();
  game.pull(0);
  run(game, .3, 1);
  const before = { ...game.player };
  game.pull(1);
  assert.equal(game.phase, 'erased');
  assert.deepEqual(game.erased, [2]);
  assert.match(game.hint, /Undo.*Wednesday/);
  game.pull(2);
  run(game, 3, 1);
  assert.equal(game.sheets[2].pins, 1);
  game.undo();
  assert.deepEqual(game.player, before);
  assert.equal(game.sheets[0].landed, false);
  assert.equal(game.sheets[1].pins, 1);
  assert.deepEqual(game.erased, []);
  drop(game, 2, 1);
  assert.equal(game.phase, 'play');
  assert.ok(game.deck(2));
});

test('a dropped bridge is erased too if Monday never stamped the plans', () => {
  const game = new Timetable(1);
  drop(game, 2);
  assert.ok(game.deck(2));
  game.pull(1);
  assert.equal(game.deck(2), undefined);
  assert.match(game.hint, /Monday/);
  game.undo();
  assert.ok(game.deck(2));
  drop(game, 0);
  run(game, 2, 1);
  assert.equal(game.risk(1), undefined);
  drop(game, 1);
  assert.equal(game.phase, 'play');
});

test('freeing a second pin before a stamp cancels its dependent work', () => {
  const game = new Timetable(2);
  game.pull(4);
  assert.match(game.hint, /Thursday/);
  assert.equal(game.history.length, 0);
  game.pull(3, 1);
  assert.equal(game.sheets[3].side, -1);
  assert.equal(game.blocked(4), false);
  game.pull(4);
  assert.equal(game.blocked(5), false);
  game.pull(3);
  assert.deepEqual(game.erased, [4, 5]);
  assert.match(game.hint, /Wednesday/);
  game.undo();
  game.undo();
  assert.equal(game.sheets[3].pins, 1);
  assert.equal(game.sheets[4].pins, 2);
  assert.equal(game.blocked(5), true);
  game.undo();
  game.pull(1);
  assert.deepEqual(game.erased, [2, 3, 4, 5]);
});

test('a leap into empty space recovers at the same edge without spending a pin', () => {
  const game = new Timetable();
  run(game, 2, 1);
  const x = game.player.x;
  game.jump(1);
  game.jump(-1);
  assert.equal(game.player.facing, 1);
  run(game, 1);
  assert.equal(game.player.x, x);
  assert.equal(game.player.day, -1);
  assert.equal(game.history.length, 0);
});

for (const [week, plan] of weeks.entries()) {
  test(plan.name + ' is solvable using only pin pulls, walking and edge hops', () => {
    const stamps = [];
    let whistles = 0;
    const game = new Timetable(week, (cue, day) => {
      if (cue === 'stamp') stamps.push(day);
      if (cue === 'whistle') whistles++;
    });
    drop(game, 0);
    run(game, 2, 1);
    if (week === 2) drop(game, 3);
    drop(game, 2, 1);
    if (week !== 2) drop(game, 3);
    drop(game, 4, 5);
    run(game, 4, 1);
    const hop = () => {
      game.jump(1);
      run(game, 3, 1);
      assert.notEqual(game.phase, 'erased');
    };
    if (week) {
      hop();
      if (week === 2) hop();
      assert.equal(game.visited, 2);
      drop(game, 3);
      hop();
      if (week === 2) {
        assert.equal(game.visited, 3);
        drop(game, 4);
        hop();
      }
    }
    hop();
    if (week === 2) hop();
    run(game, 3, 1);
    assert.deepEqual(stamps, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(whistles, 1);
    assert.equal(game.phase, 'arrived');
    game.undo();
    assert.equal(game.phase, 'arrived');
  });
}

test('bindings use the printed key, but releases pair by physical key across Shift and layout changes', () => {
  for (const [key, code, up, expected] of [
    ['D', 'KeyD', 'd', 1], ['a', 'KeyQ', 'A', -1], ['1', 'Digit1', '&', 'pin1'],
    ['W', 'KeyZ', 'z', 'hop'], ['Z', 'KeyW', 'w', 'undo'], ['6', 'Numpad6', 'ArrowRight', 'pin6'],
  ]) {
    assert.equal(actionFor({ key, code }), expected);
    assert.equal(physicalKey({ key, code }), physicalKey({ key: up, code }));
    assert.equal(actionFor({ key, code, ctrlKey: true }), undefined);
  }
  assert.equal(actionFor({ key: ' ' }), 'hop');
  assert.equal(actionFor({ key: 'e' }), 'pull');
  assert.equal(actionFor({ key: '7' }), undefined);
});
