import test from 'node:test';
import assert from 'node:assert/strict';
import { Tuesday, orders, step } from '../public/src/features/tuesday/tuesday.js';

function play(index, hours, waterAt = .49) {
  const game = new Tuesday(index);
  game.split(hours);
  while (!game.result && game.time < game.order.duration + step) {
    if (game.dew <= waterAt) game.mist();
    game.tick();
  }
  return game;
}

test('a baker’s quarter hour always costs the florist a quarter hour', () => {
  const baker = new Tuesday(), florist = new Tuesday();
  assert.equal(baker.hours, 6);
  baker.split(6.23);
  florist.split(5.74);
  assert.equal(baker.hours, 6.25);
  assert.equal(florist.hours, 5.75);
  for (let i = 0; i < 2 / step; i++) {
    baker.tick();
    florist.tick();
  }
  assert.equal(baker.time, florist.time);
  assert.ok(baker.rise > florist.rise);
  assert.ok(florist.bloom > baker.bloom);
  assert.ok(florist.dew > baker.dew);
  const first = baker.rise;
  baker.split(-20);
  assert.equal(baker.hours, 2);
  assert.equal(baker.rise, first);
  baker.split(40);
  assert.equal(baker.hours, 10);
});

test('mist revives drooping buds, cools the oven and cannot be spammed every tick', () => {
  const dry = new Tuesday(), watered = new Tuesday();
  while (dry.dew > .15) {
    dry.tick();
    watered.tick();
  }
  assert.ok(watered.droop > .5);
  assert.ok(watered.mist());
  assert.equal(dry.temperature - watered.temperature, 22);
  assert.equal(watered.mist(), false);
  assert.ok(watered.dew > dry.dew);
  const stalled = dry.bloom;
  for (let i = 0; i < 1 / step; i++) {
    dry.tick();
    watered.tick();
  }
  assert.ok(watered.droop < dry.droop);
  assert.equal(dry.bloom, stalled);
  assert.ok(watered.bloom > dry.bloom);
  assert.ok(watered.rise < dry.rise);
  assert.ok(watered.mist());
});

test('too many spritzes stall a cake, then the burner recovers', () => {
  const game = new Tuesday();
  while (game.time < 2) {
    game.mist();
    game.tick();
  }
  assert.ok(game.temperature < 116);
  assert.ok(game.dew <= 1);
  const rise = game.rise;
  game.tick();
  assert.equal(game.rise, rise);
  while (game.time < 5) game.tick();
  assert.ok(game.rise > rise);
  assert.ok(game.temperature > 116);
});

test('all three orders can finish with every petal inside a successively tighter window', () => {
  assert.equal(orders.length, 3);
  for (const [index, order] of orders.entries()) {
    if (index) {
      assert.ok(order.sync < orders[index - 1].sync);
      assert.ok(order.window < orders[index - 1].window);
      assert.ok(order.cycle > orders[index - 1].cycle);
    }
    const game = play(index, 6.5 + index * .25);
    assert.equal(game.result, 'win', order.couple);
    assert.equal(game.count, 12);
    assert.equal(game.rise, 1);
    assert.equal(game.bloom, 1);
    assert.ok(game.time <= order.duration);
    assert.ok(game.cakeAt >= order.duration - order.window);
    assert.ok(game.opened.every((t, i) => game.petal(i) === 1 &&
      t >= order.duration - order.window && Math.abs(t - game.cakeAt) <= order.sync));
    const end = { ...game };
    game.tick();
    game.split(2);
    assert.equal(game.mist(), false);
    assert.deepEqual({ ...game }, end);
  }
});

test('the first and last petals both count, even one tick outside the tolerance', () => {
  const game = new Tuesday();
  const { duration, window, sync } = game.order;
  game.cakeAt = duration - window + sync;
  game.ticks = Math.round((game.cakeAt + sync) / step);
  game.opened.fill(game.cakeAt);
  game.opened[0] -= sync;
  game.opened[11] += sync;
  game.count = 12;
  assert.equal(game.judge(), 'win');
  game.opened[0] -= step;
  assert.notEqual(game.judge(), 'win');
  game.opened[0] = game.cakeAt;
  game.opened[11] += step;
  assert.equal(game.judge(), 'closed');
  game.count = 11;
  assert.notEqual(game.judge(), 'win');
  assert.equal(game.gap, Infinity);
});

test('giving time back to the florist mid-bake can recover an early lead', () => {
  const game = new Tuesday();
  while (!game.result && game.time < game.order.duration) {
    if (game.time >= 11.5) game.split(6.5);
    else if (game.time >= 7) game.split(5);
    else if (game.time >= 2) game.split(8);
    if (game.ticks === 7 / step) assert.ok(game.rise > game.bloom + .1);
    if (game.dew <= .48) game.mist();
    game.tick();
  }
  assert.equal(game.result, 'win');
  assert.ok(game.gap < .3);
});

test('heat, cold and uneven splits have distinct failure states', () => {
  assert.equal(play(0, 6, 0).result, 'wilted');
  assert.equal(play(0, 10).result, 'overbaked');
  assert.equal(play(0, 2).result, 'early');
  assert.equal(play(0, 6.75).result, 'closed');
  assert.equal(play(0, 6).result, 'under');
  for (const i of orders.keys()) {
    assert.notEqual(play(i, 6, 1).result, 'win');
    assert.notEqual(play(i, 6, 0).result, 'win');
  }
});
