import test from 'node:test';
import assert from 'node:assert/strict';
import { ClockFlight, BERRIES, START, CLOSE, jump, onHand, shopTime } from '../public/src/features/strawberry/flight.js';
import { ShopSound } from '../public/src/features/strawberry/sound.js';

test('all 12 sockets turn with the minute hand, with a larger kick at the tip and on a lighter hand', () => {
  const game = new ClockFlight();
  assert.equal(game.fruit.length, BERRIES);
  assert.equal(new Set(game.fruit.map(f => f.x + ':' + f.y)).size, BERRIES);
  for (const { slot } of game.fruit) {
    const start = onHand(slot, 0);
    const quarter = onHand(slot, 15);
    assert.ok(Math.abs(quarter.x + start.y) < 1e-9);
    assert.ok(Math.abs(quarter.y - start.x) < 1e-9);
    assert.ok(jump(slot, 0) < jump(slot, 8));
  }
  assert.ok(jump(0, 0) < jump(11, 0));
});

test('an idle bee stays outside the sweep until closing, and time stops at six', () => {
  const game = new ClockFlight();
  assert.equal(shopTime(game.minutes), '5:08');
  assert.equal(game.drop(), undefined);
  assert.deepEqual(game.advance(100), []);
  assert.equal(game.hand, CLOSE);
  assert.equal(shopTime(game.minutes), '6:00');
  assert.equal(game.result, 'closed');
  assert.equal(game.count, 0);
  const elapsed = game.elapsed;
  game.advance(1);
  assert.equal(game.elapsed, elapsed);
});

test('a pluck costs its preview, releases the spring, and cannot grab a clump in one frame', () => {
  const game = new ClockFlight();
  Object.assign(game.bee, onHand(10, START));
  const rate = game.rate;
  const cost = game.nearest().cost;
  const [first] = game.advance(1 / 120);
  assert.equal(first.type, 'pluck');
  assert.equal(first.slot, 10);
  assert.equal(first.delta, cost);
  assert.equal(game.count, 1);
  assert.ok(game.rate > rate);
  assert.ok(game.minutes > START + cost);
  assert.ok(game.hand < START + .1);
  assert.deepEqual(game.advance(.15), []);
  assert.ok(game.hand > game.minutes);
  assert.deepEqual(game.advance(.18), []);
  assert.ok(Math.abs(game.hand - game.minutes) < .08);
});

test('returning the last berry reverses the hand and loses height even under full thrust', () => {
  const game = new ClockFlight();
  Object.assign(game.bee, onHand(6, START));
  game.advance(.5);
  const { minutes, refund, count, hand } = game;
  const y = game.bee.y;
  game.input = { x: 0, y: -1, direction: true };
  const drop = game.drop();
  assert.equal(drop.slot, 6);
  assert.equal(game.minutes, minutes - refund);
  assert.equal(game.hand, hand);
  assert.ok(refund > jump(6, 0));
  assert.equal(game.count, count - 1);
  assert.ok(game.fruit.some(f => f.slot === 6));
  assert.equal(game.drop(), undefined);
  assert.deepEqual(game.advance(.5), []);
  assert.ok(game.bee.y > y + .5);
  assert.ok(game.hand < hand - 6);
  game.advance(.2);
  assert.ok(game.bee.vy < 0);
});

test('a drop resumes a held drag after the fall, but not a released tap', () => {
  for (const held of [true, false]) {
    const game = new ClockFlight();
    game.input = onHand(0, START);
    Object.assign(game.bee, game.input);
    game.advance(.1);
    assert.equal(game.count, 1);
    game.drop(held);
    game.advance(.55);
    const fallen = game.bee.y;
    assert.ok(fallen > .5);
    game.advance(.35);
    if (held) assert.ok(game.bee.y < fallen - .25);
    else assert.ok(game.bee.y >= fallen);
  }
});

test('the final spring jump must land strictly before 6:00, and a drop can save the run', () => {
  for (const save of [false, true]) {
    const game = new ClockFlight();
    game.basket = Array.from({ length: 11 }, (_, i) => i);
    game.minutes = CLOSE - jump(11, 11);
    assert.equal(game.needsDrop, true);
    if (save) {
      game.drop();
      assert.equal(game.needsDrop, false);
      game.advance(.65);
    }
    for (let i = 0; i < 180 && !game.result; i++) {
      game.input = game.nearest();
      game.advance(1 / 60);
    }
    assert.equal(game.count, 12);
    assert.equal(game.result, save ? 'won' : 'closed');
    assert.equal(game.drop(), undefined);
  }
});

test('tap steering can finish a full dozen at different frame rates, including reduced motion', () => {
  for (const fps of [15, 30, 60, 120]) {
    const game = new ClockFlight();
    game.reduced = fps === 30;
    const events = [];
    for (let i = 0; i < fps * 20 && !game.result; i++) {
      game.input = game.nearest();
      events.push(...game.advance(1 / fps));
      if (game.reduced) assert.equal(game.hand, game.minutes);
    }
    assert.equal(game.result, 'won');
    assert.equal(game.count, BERRIES);
    assert.equal(game.fruit.length, 0);
    assert.equal(new Set(game.basket).size, BERRIES);
    assert.equal(events.reduce((sum, e) => sum + e.delta, 0), 36);
    assert.ok(game.minutes < CLOSE);
  }
});

test('flight and game cues stay silent until the player opts in', () => {
  const audio = new ShopSound();
  audio.play('start');
  audio.fly(1.87);
  audio.play('closed');
  audio.reset();
  assert.equal(audio.enabled, false);
  assert.equal(audio.ctx, undefined);
});
