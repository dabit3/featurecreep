import test from 'node:test';
import assert from 'node:assert/strict';
import { Service, hasPlate, hopTime, key, serviceAt, shifts } from '../public/src/features/seven/service.js';

test('the belt waits for a first valid jump; the starting plate is already wet', () => {
  const game = new Service();
  game.advance(30);
  assert.equal(game.time, 0);
  assert.equal(game.jump('down'), 'here');
  assert.equal(game.jump({ column: 2, lane: 1 }), 'far');
  assert.equal(game.phase, 'ready');
  assert.deepEqual(game.wet, new Set([key(0, 1)]));
  assert.equal(game.jump('hop'), 'jump');
  assert.equal(game.jump('hop'), 'busy');
  const x = game.x;
  game.advance(hopTime / 2);
  assert.ok(game.x < x);
  assert.equal(game.wet.size, 1);
  assert.equal(game.advance(hopTime / 2), 'splash');
  assert.ok(game.x > x);
  assert.deepEqual(game.wet, new Set([key(0, 1), key(1, 1)]));
});

test('plate identity includes lane, not screen position; undo restores time and glaze', () => {
  const game = new Service();
  game.jump('up');
  game.advance(1 / game.course.speed);
  assert.equal(game.wet.size, 2);
  assert.equal(game.jump({ column: 1, lane: 1 }), 'jump');
  assert.equal(game.advance(.4), 'splash');
  assert.equal(game.jump('back'), 'jump');
  assert.equal(game.advance(.4), 'order');
  assert.equal(game.phase, 'ride');
  assert.equal(game.shoes.table, 2);
  assert.equal(game.advance(2), 'served');
  assert.equal(game.jump('switch'), 'busy');
  assert.ok(game.undo());
  assert.equal(game.phase, 'swim');
  assert.equal(game.column, 1);
  assert.equal(game.order, null);
  assert.equal(game.wet.size, 3);
  assert.ok(game.undo());
  assert.equal(game.wet.size, 2);
  assert.equal(game.time, 1 / game.course.speed);
  assert.ok(game.undo());
  assert.equal(game.phase, 'ready');
  assert.equal(game.undo(), false);
});

test('missing ceramics leave a continuous path through both rushes', () => {
  assert.ok(shifts[0].speed < shifts[1].speed && shifts[1].speed < shifts[2].speed);
  assert.ok(shifts[0].seven > shifts[1].seven && shifts[1].seven > shifts[2].seven);
  for (const shift of [1, 2]) {
    const game = new Service(shift);
    for (let i = 0; i < 80; i++) {
      if (!hasPlate(shift, i + 1, game.lane)) {
        assert.equal(game.jump('hop'), 'gap');
        assert.equal(game.jump('switch'), 'jump');
        assert.equal(game.advance(.32), 'splash');
      }
      assert.equal(game.jump('hop'), 'jump');
      assert.equal(game.advance((i + 1) / game.course.speed - game.time), 'splash');
      assert.ok(game.wet.size < 9);
    }
    assert.equal(game.history.length, 32);
    assert.equal(game.advance(4), 'lost');
    assert.ok(game.undo());
    assert.equal(game.phase, 'swim');
  }
});

function swimUntil(shift, time) {
  const game = new Service(shift);
  const pitchTime = 1 / game.course.speed;
  // Stay a half-pitch ahead so the previous plate survives a Last Call hop.
  for (let next = pitchTime / 2; next <= time; next += pitchTime) {
    if (!hasPlate(shift, game.column + 1, game.lane)) {
      game.jump('switch');
      game.advance(.32);
    }
    assert.equal(game.jump('hop'), 'jump');
    assert.equal(game.advance(next - game.time), 'splash');
  }
  game.advance(time - game.time);
  return game;
}

test('a wet plate must still be on the belt at touchdown, not at takeoff or the next frame', () => {
  for (const [hops, table] of [[1, 4], [4, 7]]) {
    for (const [distance, result] of [[.2, 'lost'], [.33, 'order']]) {
      const game = new Service();
      for (let i = 0; i < hops; i++) {
        game.jump('hop');
        game.advance(1 / game.course.speed);
      }
      game.advance((game.x - 1 - distance) / game.course.speed);
      assert.equal(game.shoes.table, table);
      assert.equal(game.jump('back'), 'jump');
      assert.equal(game.advance(hopTime + .05), result);
      if (result === 'lost') {
        assert.equal(game.order, null);
        game.advance(3);
        assert.equal(game.phase, 'lost');
        assert.ok(game.undo());
        assert.equal(game.phase, 'swim');
      }
    }
  }
});

for (const [shift, course] of shifts.entries()) {
  test(course.name + ': all decoys serve and a wet return to Seven escapes', () => {
    const open = course.tables.length * course.beat;
    for (const [i, table] of course.tables.entries()) {
      const game = swimUntil(shift, (i + 1) * course.beat - .01);
      assert.equal(game.shoes.table, table);
      assert.equal(game.jump('back'), 'jump');
      assert.equal(game.advance(hopTime), 'order');
      assert.equal(game.shoes.table, table, 'a pivot during a jump must not change the order');
      assert.equal(game.advance(1.25), 'served');
    }
    for (const time of [open + .01, open + course.seven - .01]) {
      const game = swimUntil(shift, time);
      assert.equal(game.shoes.table, 7);
      assert.equal(game.jump('back'), 'jump');
      assert.equal(game.advance(hopTime), 'order');
      assert.equal(game.shoes.table, 7);
      assert.equal(game.advance(3), 'escaped');
    }
    assert.equal(serviceAt(shift, open + course.seven).table, course.tables[0]);
  });
}
