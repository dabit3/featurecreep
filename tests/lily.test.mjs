import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, flight, lanes, leap, stone, takeoff } from '../public/src/features/lily/crossing.js';

function chord(game, rest = game.rest) {
  game.release(rest);
  for (const i of lanes) if (i !== rest) game.press(i);
  assert.equal(game.matched, true);
  game.step(takeoff);
  assert.equal(game.phase, 'flight');
}

test('any opening chord works; the fourth key waits for a free voice', () => {
  const game = new Crossing();
  game.step(60);
  assert.equal(game.press(1), true);
  assert.equal(game.press(1), false);
  game.press(2);
  game.step(60);
  assert.equal(game.phase, 'ready');
  game.press(0);
  assert.equal(game.press(3), false);
  game.step(takeoff * .9);
  game.release(2);
  game.press(3);
  game.step(takeoff * .5);
  assert.equal(game.phase, 'ready');
  game.step(takeoff * .5);
  assert.equal(game.rest, 2);
  game.step(flight);
  assert.deepEqual(game.steps, [1, 1, 0, 1]);
});

test('each change swaps one note; four separate landings end in the opening rest’s bow', () => {
  for (const opening of lanes) {
    for (const order of [lanes, [3, 0, 2, 1], [2, 1, 3, 0]]) {
      const game = new Crossing(1, order);
      const arrivals = [];
      for (let bar = 0; bar < 8; bar++) {
        if (bar) {
          assert.equal(game.phase, 'change');
          assert.equal(game.missing.length, 1);
          assert.ok(game.down.has(game.rest));
        }
        chord(game, bar ? game.rest : opening);
        const before = game.steps.slice();
        const rest = game.rest;
        game.step(flight);
        assert.deepEqual(game.steps, before.map((n, i) => Math.min(stone, n + (i !== rest))));
        arrivals.push(game.safe);
      }
      assert.deepEqual(arrivals, [0, 0, 0, 0, 1, 2, 3, 4]);
      assert.equal(game.phase, 'won');
      assert.equal(game.soloist, opening);
      const time = game.time;
      game.step(60);
      assert.equal(game.time, time);
    }
  }
});

test('every soloist stays airborne until the final chord is scored', () => {
  for (const soloist of lanes) {
    const game = new Crossing();
    for (let bar = 0; bar < 8; bar++) {
      chord(game, bar ? game.rest : soloist);
      if (bar < 7) game.step(flight);
    }
    game.step(flight - .01);
    assert.equal(game.safe, 3);
    assert.ok(leap(soloist, game.elapsed) < 1);
    assert.equal(leap(soloist, flight), 1);
    game.step(.01);
    game.release(soloist);
    assert.equal(game.phase, 'won');
  }
});

test('brief rollover is forgiven but a missing key in flight or at touchdown splashes', () => {
  const game = new Crossing();
  chord(game, 3);
  game.release(0);
  game.step(.1);
  game.press(0);
  game.step(.1);
  assert.equal(game.phase, 'flight');
  game.release(1);
  game.step(.19);
  assert.equal(game.reason, 'release');
  assert.equal(game.fallen, 1);
  assert.equal(game.phase, 'lost');
  assert.equal(game.press(1), false);
  const late = new Crossing();
  chord(late, 2);
  late.step(flight - .05);
  late.release(3);
  late.step(.06);
  assert.equal(late.fallen, 3);
  assert.equal(late.safe, 0);
});

test('practice waits for a change, Classic accelerates, and Presto times out sooner', () => {
  const [practice, classic, presto] = [0, 1, 2].map(speed => {
    const game = new Crossing(speed);
    chord(game, 3);
    game.step(flight);
    return game;
  });
  practice.step(90);
  assert.equal(practice.phase, 'change');
  assert.ok(presto.limit < classic.limit);
  presto.step(presto.limit);
  assert.equal(presto.phase, 'lost');
  assert.equal(presto.reason, 'late');
  assert.ok(presto.steps[presto.fallen] < stone);
  const first = classic.limit;
  classic.step(first - .1);
  chord(classic);
  classic.step(flight);
  assert.ok(classic.limit < first);
});
