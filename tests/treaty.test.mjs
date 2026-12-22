import assert from 'node:assert/strict';
import test from 'node:test';
import { Treaty, holdTime, newCode, reserve, rhythms } from '../public/src/features/treaty/protocol.js';

function until(g, phase, dt = 1 / 60) {
  const deadline = g.time + 12;
  while (g.phase !== phase && g.time < deadline && !g.done) g.step(dt);
  assert.equal(g.phase, phase);
}

function testTrip(g, passenger, signal, floor) {
  g.chooseGuest(passenger);
  g.choose('A', signal);
  g.choose('B', floor - 1);
  g.send();
  g.step(12);
}

test('one-car probes speak both languages and record the response through the return trip', () => {
  const events = [];
  const g = new Treaty(undefined, (...cue) => events.push(cue));
  assert.equal(g.limit, 120);
  assert.equal(g.signal, 1);
  assert.equal(g.accepts('B'), false);
  assert.deepEqual(rhythms[1], [0, .23]);
  assert.ok(rhythms[3][1] > 2 * rhythms[1][1]);
  g.send();
  g.send();
  g.choose('A', 3);
  g.board();
  until(g, 'reading');
  assert.equal(g.trips, 1);
  assert.equal(g.limit, 110);
  assert.deepEqual(g.levels, [3, 3]);
  assert.equal(g.lastTest, 'Double = floor 3');
  assert.deepEqual(g.notes, [null, 3, null, null]);
  assert.ok(events.some(([cue, number]) => cue === 'ring' && number === 1));
  assert.ok(events.some(([cue, number]) => cue === 'floor' && number === 3));
  until(g, 'lobby');
  assert.deepEqual(g.levels, [0, 0]);
  testTrip(g, 'clerk', 0, 1);
  assert.equal(g.phase, 'lobby');
  assert.equal(g.lastTest, 'Triple = floor 1');
  assert.deepEqual(g.notes, [null, 3, 1, null]);
  assert.equal(g.limit, 98);
  assert.equal(g.trips, 2);
});

test('use a Porter and Page to translate every call in any of the 24 codes, with no capacity to spare', () => {
  function permutations(items) {
    if (!items.length) return [[]];
    return items.flatMap(a => permutations(items.filter(b => b !== a)).map(rest => [a, ...rest]));
  }
  for (const code of permutations([1, 2, 3, 4])) {
    const events = [];
    const g = new Treaty(code, name => events.push(name));
    const [a, b, c] = g.calls;
    testTrip(g, 'porter', a.signal, b.floor);
    assert.equal(g.limit, 102);
    assert.equal(g.notes[a.signal], code[a.signal]);
    assert.ok(g.notes.includes(b.floor));
    assert.equal(g.notes.filter(Boolean).length, 2);
    testTrip(g, 'page', c.signal);
    assert.equal(g.limit, reserve);
    assert.equal(g.notes.filter(Boolean).length, 3);
    g.board();
    assert.equal(g.lastTest, '');
    for (const [i, call] of g.calls.entries()) {
      until(g, 'answer', .095);
      assert.equal(g.stop, i);
      assert.equal(g.canSend, false);
      assert.equal(g.aboard, true);
      const { limit } = g;
      g.replay();
      g.send();
      assert.equal(g.phase, 'answer');
      assert.equal(g.limit, limit);
      if (call.floor) {
        assert.equal(g.accepts('B'), false);
        g.choose('A', g.notes.indexOf(call.floor));
      } else {
        assert.equal(g.accepts('A'), false);
        g.choose('B', g.notes[call.signal] - 1);
      }
      assert.ok(g.canSend);
      g.send();
      until(g, 'matched', .1);
      assert.equal(g.limit, limit - 2);
      assert.equal(g.levels[0], g.levels[1]);
    }
    until(g, 'opening');
    assert.equal(g.levels[0], code[c.signal]);
    assert.equal(g.aboard, true);
    assert.equal(g.limit, 86);
    g.step(10);
    assert.equal(g.phase, 'won');
    assert.equal(events.filter(e => e === 'treaty').length, 1);
    const next = newCode(code);
    assert.notDeepEqual(next, code);
    assert.deepEqual([...next].sort(), [1, 2, 3, 4]);
  }
});

test('loading above the current limit and exhausting the treaty reserve are distinct failures', () => {
  const g = new Treaty();
  testTrip(g, 'porter', 0, 2);
  assert.equal(g.lastTest, 'Single = floor 2');
  assert.equal(g.limit, 102);
  g.send();
  assert.equal(g.failure.title, 'Overload');
  assert.equal(g.trips, 1);
  assert.equal(g.limit, 102);
  const retry = new Treaty(g.code);
  for (const i of [0, 1, 2]) testTrip(retry, 'page', i);
  assert.equal(retry.trips, 3);
  assert.equal(retry.failure.title, 'Limit exhausted');
  retry.board();
  assert.equal(retry.aboard, false);
  assert.equal(retry.limit, 90);
});

function mismatch(g) {
  until(g, 'answer');
  if (g.call.floor) g.choose('A', 0);
  else g.choose('B', 0);
  g.send();
  until(g, 'split');
}

test('the split timer requires an uninterrupted brake hold, charges once and prevents a second rescue', () => {
  const g = new Treaty();
  g.board();
  mismatch(g);
  assert.deepEqual(g.levels, [3, 1]);
  assert.equal(g.limit, 118);
  g.brake(true);
  g.step(holdTime - .01);
  g.brake(false);
  g.step(.5);
  assert.equal(g.hold, 0);
  assert.equal(g.braked, false);
  g.brake(true);
  g.step(holdTime);
  assert.equal(g.phase, 'correcting');
  until(g, 'matched');
  assert.equal(g.limit, 112);
  assert.deepEqual(g.levels, [3, 3]);
  mismatch(g);
  assert.equal(g.canBrake, false);
  g.brake(true);
  until(g, 'lost');
  assert.equal(g.failure.title, 'Diplomat lost');
  assert.match(g.failure.reason, /already used/);
});

test('the brake cannot borrow capacity needed for the remaining stops', () => {
  const g = new Treaty();
  testTrip(g, 'page', 1);
  testTrip(g, 'porter', 0, 1);
  g.board();
  mismatch(g);
  assert.equal(g.canBrake, false);
  g.brake(true);
  until(g, 'lost');
  assert.match(g.failure.reason, /Not enough/);
  assert.equal(g.limit, 90);
});

test('the advertised brake stays available at an exact 98 kg, through the last call', () => {
  const g = new Treaty();
  testTrip(g, 'page', 1);
  testTrip(g, 'clerk', 0, 1);
  assert.equal(g.limit, 98);
  g.board();
  for (const [car, choice] of [['B', 2], ['A', 2]]) {
    until(g, 'answer');
    assert.ok(g.canBrake);
    g.choose(car, choice);
    g.send();
    assert.ok(g.canBrake);
  }
  mismatch(g);
  assert.equal(g.limit, 92);
  g.brake(true);
  until(g, 'won');
  assert.equal(g.limit, 86);
  assert.deepEqual(g.levels, [4, 4]);
});

test('a floor call anchors a rescue to B; leaving the doors alone loses the diplomat', () => {
  const g = new Treaty();
  g.board();
  until(g, 'answer');
  g.choose('B', 2);
  g.send();
  mismatch(g);
  assert.deepEqual(g.levels, [2, 1]);
  g.brake(true);
  until(g, 'matched');
  assert.deepEqual(g.levels, [1, 1]);

  const noBrake = new Treaty();
  noBrake.board();
  mismatch(noBrake);
  noBrake.step(7.1);
  assert.equal(noBrake.failure.title, 'Diplomat lost');
  assert.match(noBrake.failure.reason, /A stopped at 3, B at 1/);
});
