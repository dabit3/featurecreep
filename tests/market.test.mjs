import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceGauge, Exchange, FULL, GOAL, pressure, PULLS, SUPPLY, unitsAt, VENT }
  from '../public/src/features/market/exchange.js';
import { World } from '../public/src/features/market/orbits.js';

function pull(game, target = .72) {
  assert.ok(game.begin(0));
  let ms = 0;
  while (game.level(ms) < target) ms += 10;
  return game.release(ms);
}

test('short taps, canceled holds and duplicate releases never consume a pull', () => {
  const game = new Exchange();
  assert.ok(game.begin(0));
  assert.equal(game.begin(10), false);
  assert.equal(game.select(1), false);
  assert.equal(game.release(100), null);
  assert.ok(game.begin(1000));
  game.cancel();
  assert.equal(game.release(3000), null);
  assert.equal(game.pulls, PULLS);
  assert.equal(game.supply[0], SUPPLY);
});

test('the displayed fill and the credited yield agree, including boundary cases', () => {
  assert.deepEqual([.1, .28, .5, FULL, VENT - .001, VENT].map(n => unitsAt(n, 12)),
    [1, 2, 3, 4, 4, 0]);
  const game = new Exchange();
  for (const [level, units] of [[.55, 3], [.74, 4], [.81, 4], [.78, 1]]) {
    assert.equal(pull(game, level).units, units);
  }
  assert.equal(game.held[0], SUPPLY);
  assert.equal(game.canMine, false);
  assert.equal(game.begin(4000), false);
  assert.ok(game.select(1));
  assert.ok(game.canMine);
});

test('venting loses both the cargo and the planetary resource, not existing stock', () => {
  const game = new Exchange();
  pull(game);
  assert.equal(pull(game, .95).units, 0);
  assert.equal(game.supply[0], 4);
  assert.equal(game.held[0], 4);
  assert.equal(game.pulls, PULLS - 2);
});

test('losing each law changes the next extraction in a different way', () => {
  assert.ok(pressure(0, .5, 1) > pressure(0, 0, 1));
  assert.ok(pressure(1, .5, 1) < pressure(1, 0, 1));
  const gain = t => pressure(2, .75, t) - pressure(2, .75, t - .25);
  assert.ok(gain(1.7) > gain(1) * 1.4);
});

test('a stalled frame cannot skip the green zone or retroactively change a release', () => {
  for (let i = 0; i < 3; i++) {
    const game = new Exchange();
    game.select(i);
    game.supply[i] = 4;
    assert.ok(game.begin(0));
    let at = 0;
    while (game.level(at) < FULL) at = advanceGauge(at, 700);
    assert.ok(game.level(at + 900) >= VENT);
    assert.ok(game.level(at) < VENT);
    assert.equal(game.release(at).units, 4);
  }
});

function seconds(world, seconds, supply, amendment = null) {
  for (let i = 0; i < 120 * seconds; i++) world.step(1 / 120, supply, amendment);
}

test('a Jovian moon keeps its orbit until the source of gravity is mined', () => {
  const jupiter = new World(0);
  const m = jupiter.moons[0];
  seconds(jupiter, 20, SUPPLY);
  assert.ok(Math.abs(Math.hypot(m.x, m.z) - 1.48) < .01);
  seconds(jupiter, 7, 0);
  assert.ok(Math.hypot(m.x, m.z) > 4);
});

test('time stops, wind accelerates, and a signed law overrides other worlds', () => {
  const saturn = new World(1);
  seconds(saturn, 5, 0);
  const atRest = saturn.time;
  seconds(saturn, 2, 0);
  assert.ok(Math.abs(saturn.time - atRest) < .00001);
  seconds(saturn, 1, 0, 1);
  assert.ok(saturn.time < atRest - 1);
  seconds(saturn, 2, 0, 0);
  assert.ok(Math.hypot(saturn.moons[1].x, saturn.moons[1].z) > 2);
  seconds(saturn, 2, 0, 2);
  assert.ok(saturn.jet > 3);
  const neptune = new World(2);
  seconds(neptune, 2, 0);
  assert.ok(neptune.jet > 3);
  const other = new World(0);
  seconds(other, 2, SUPPLY, 2);
  assert.ok(other.jet > 3);
  seconds(other, 2, SUPPLY, 0);
  assert.ok(Math.hypot(other.moons[1].x, other.moons[1].z) > 2);
});

test('reduced motion keeps the local clock and planet state without moving the globe or moons', () => {
  const saturn = new World(1);
  const start = structuredClone(saturn.moons);
  saturn.step(1, 6, null, true);
  assert.equal(saturn.loss, .5);
  assert.equal(saturn.time, .5);
  saturn.step(1, 6, 1, true);
  assert.equal(saturn.time, -1.5);
  assert.equal(saturn.turn, 0);
  assert.deepEqual(saturn.moons, start);
});

test('reduced-motion gravity tests show escape and reset as distinct still states', () => {
  const world = new World(1);
  world.launch();
  const ready = structuredClone(world.moons);
  world.launch(true);
  world.step(1, 0, 0, true);
  assert.deepEqual(world.moons, []);
  world.launch(true);
  world.step(1, 0, 0, true);
  assert.deepEqual(world.moons, ready);
  world.launch(true);
  world.launch();
  assert.deepEqual(world.moons, ready);
  world.step(.05, 0, 0);
  assert.notDeepEqual(world.moons, ready);
});

test('prices move once per pull, held stock can appreciate and sales cannot double-spend', () => {
  const game = new Exchange(() => 0);
  game.select(1);
  const expected = game.next;
  pull(game);
  assert.deepEqual(game.bids, expected);
  const first = game.sale;
  game.select(2);
  pull(game);
  game.select(1);
  assert.ok(game.sale > first);
  assert.equal(game.inventoryValue, game.sale + game.held[2] * game.bids[2]);
  const price = game.sale;
  const bids = game.bids;
  assert.equal(game.sell(), price);
  assert.equal(game.sell(), 0);
  assert.equal(game.cash, price);
  assert.equal(game.pulls, PULLS - 2);
  assert.deepEqual(game.bids, bids);
  assert.equal(game.held[2], 4);
});

test('eight small pulls close at the last advertised bids and cannot unlock a rewrite', () => {
  const game = new Exchange();
  for (let i = 0; i < PULLS; i++) {
    game.select(i % 3);
    pull(game, .16);
  }
  assert.equal(game.phase, 'short');
  assert.equal(game.cash, 3 * game.bids[0] + 3 * game.bids[1] + 2 * game.bids[2]);
  assert.equal(game.inventoryValue, 0);
  assert.equal(game.rewrite(1), false);
  assert.equal(game.canMine, false);
});

test('a full run can lock exactly one law, without accidental sales or a ninth pull', () => {
  for (const law of [0, 1, 2]) {
    const game = new Exchange(() => .3);
    while (game.phase === 'trade') {
      const [best] = [0, 1, 2].filter(i => game.supply[i])
        .sort((a, b) => game.next[b] - game.next[a]);
      game.select(best);
      pull(game);
      assert.equal(game.rewrite(law), false);
      game.sell();
    }
    assert.ok(game.cash >= GOAL);
    assert.equal(game.phase, 'choose');
    assert.equal(game.rewrite(3), false);
    assert.ok(game.rewrite(law));
    assert.equal(game.phase, 'signed');
    assert.equal(game.rewrite(2), false);
    assert.equal(game.begin(0), false);
    assert.equal(game.sell(), 0);
    game.select((law + 1) % 3);
    assert.equal(game.amendment, law);
  }
});
