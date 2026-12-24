import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angle, buildings, dwellTime, entryTime, fallTime, height, Lift,
} from '../public/src/features/spiral/lift.js';

// Timed holds in seconds, from rest. No changes to the simulation state.
const runs = [
  [1.8, 2.75, 2.75],
  [1.45, 1.87, 1.65, 1.87, 1.65],
  [1.52, 1.7, .96, 1.88, .96, 1.7],
];

for (const [level, building] of buildings.entries()) {
  test(building.title + ': turn, glide into each door and escape at 30, 60 and 120 Hz', () => {
    for (const hz of [30, 60, 120]) {
      const events = [];
      const s = new Lift(level, e => events.push(e));
      const play = (seconds, dir = 0) => {
        for (let i = 0; i < Math.round(seconds * hz); i++) s.advance(1 / hz, dir, false);
      };
      for (const [i, seconds] of runs[level].entries()) {
        const door = s.next;
        play(seconds, 1);
        assert.ok(!s.aligned && Math.abs(s.coast - s.target) < building.margin);
        play(2.6);
        assert.equal(s.phase, 'entry');
        assert.equal(s.home, i + 1);
        assert.equal(height(door.tread, s.position), door.altitude);
        assert.equal(Math.sin((door.tread - s.position) * angle), door.side);
        play(1);
      }
      assert.equal(s.phase, 'turn');
      assert.equal(s.falls, 0);
      play(7, 1);
      assert.equal(s.phase, 'won');
      assert.equal(s.position, building.roof);
      assert.equal(events.filter(e => e === 'bell').length, building.stops.length);
      assert.equal(events.at(-1), 'pop');
    }
  });
}

test('overrun latches before the next door and reversing can recover the missed step', () => {
  const s = new Lift();
  s.advance(40, 1, false);
  assert.equal(s.home, 0);
  assert.ok(s.position > s.target && s.position < s.doors[1].stop);
  s.advance(.84, -1, false);
  s.advance(3, 0, false);
  assert.equal(s.home, 1);
});

test('each release window is playable even on consecutive Belltower landings', () => {
  for (const [level, building] of buildings.entries()) {
    const s = new Lift(level);
    for (const stop of building.stops) {
      for (let frame = 0; frame < 480 && s.coast < stop - building.margin; frame++) {
        s.advance(1 / 120, 1, false);
      }
      assert.ok(Math.abs(s.coast - stop) <= building.margin);
      s.advance(.23, 1, false);
      assert.ok(Math.abs(s.coast - stop) <= building.margin);
      s.advance(4, 0, false);
      assert.equal(s.position, stop);
    }
  }
});

test('the nose of a correctly colored step is not enough without a full pause', () => {
  const s = new Lift();
  s.advance(1.8, 1, false);
  s.advance(s.speed / s.building.drag + dwellTime / 2, 0, false);
  assert.ok(s.aligned && s.dwell > 0);
  s.advance(.08, 1, false);
  assert.equal(s.dwell, 0);
  assert.equal(s.home, 0);
  s.advance(1, 0, true);
  assert.equal(s.home, 1);
  assert.equal(s.falls, 0);
});

test('a hard stop or reversal drops the giant but keeps neighbors home', () => {
  for (const brake of [true, false]) {
    const events = [];
    const s = new Lift(0, e => events.push(e));
    s.advance(1.8, 1, false);
    s.advance(2 + entryTime, 0, false);
    s.advance(1.5, 1, false);
    const start = s.position;
    assert.ok(s.danger);
    s.advance(.02, brake ? 0 : -1, brake);
    assert.equal(s.phase, 'fall');
    assert.ok(s.jolt > 1);
    s.advance(fallTime, 0, false);
    assert.equal(s.phase, 'turn');
    assert.equal(s.falls, 1);
    assert.equal(s.home, 1);
    assert.ok(s.position <= start - 4);
    assert.equal(events.filter(e => e === 'thud').length, 1);
  }
});
