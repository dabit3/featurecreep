import test from 'node:test';
import assert from 'node:assert/strict';
import { Subak, records, walkTime } from '../public/src/features/subak/river.js';
import { binding, keyboard, neighbor } from '../public/src/features/subak/controls.js';
import { valley, ravine } from '../public/src/features/subak/plots.js';

function irrigation(mode = 'valley', random = () => .1) {
  const sounds = [];
  const game = new Subak(mode, (name, gate) => sounds.push([name, gate?.id]), random);
  return { game, sounds };
}

function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
}

test('both terrain paintings map all 40 farms to the same ten controls', () => {
  for (const { plots, width, height } of [valley, ravine]) {
    assert.equal(plots.length, 10);
    assert.equal(new Set(plots.flat().map(String)).size, 40);
    for (const [id, farm] of plots.entries()) {
      assert.equal(farm.length, 4);
      for (const [x, y, w, h] of farm) {
        assert.equal(x > width / 2, id % 2 === 1);
        assert.ok(x > 0 && x + w < width && y > 0 && y + h < height);
      }
    }
  }
});

test('a duck tap unjams but never toggles; only starting a channel starts the season', () => {
  const { game, sounds } = irrigation();
  const gate = game.gates[3];
  assert.equal(gate.duck, 0);
  game.activate(3);
  game.advance(70);
  assert.equal(game.shooed, 1);
  assert.equal(game.time, 0);
  assert.equal(gate.open, false);
  game.activate(3);
  assert.equal(game.phase, 'running');
  assert.equal(game.channels, 1);
  assert.deepEqual(sounds, [['shoo', 3], ['open', 3]]);
});

test('one capped intake, then an even split of a single spring, including partial fills', () => {
  const { game } = irrigation();
  const amount = g => g.capacity[0] * g.fill;
  game.activate(0);
  game.advance(.2);
  near(amount(game.gates[0]), .27);
  game.activate(1);
  game.advance(.2);
  near(amount(game.gates[1]), .205);
  game.activate(0);
  const level = game.gates[0].fill;
  game.advance(.2);
  near(game.gates[0].fill, level);
  near(amount(game.gates[1]), .475);
  for (const i of [0, 2, 4]) game.activate(i);
  game.advance(.2);
  near(amount(game.gates[4]), .1025);
  near(amount(game.gates[2]), .1025);
  near(game.balance, 100);
});

test('walking duck lands on a flowing sluice, which keeps watering until shooed and shut', () => {
  const { game, sounds } = irrigation();
  game.activate(0);
  game.advance(2);
  const gate = game.gates[0];
  assert.equal(gate.duck, walkTime);
  game.advance(walkTime);
  assert.equal(gate.duck, 0);
  assert.equal(gate.full, 4);
  assert.ok(gate.pressure > 0);
  assert.ok(sounds.some(([name]) => name === 'sit'));
  assert.ok(sounds.some(([name]) => name === 'warning'));
  assert.equal(sounds.filter(([name]) => name === 'fill').length, 4);
  game.activate(0);
  assert.equal(gate.open, true);
  game.activate(0);
  game.advance(5);
  assert.equal(gate.pressure, 0);
  assert.equal(game.watered, 4);
  assert.equal(game.channels, 0);
  assert.ok(game.balance < 100);
  game.activate(0);
  game.advance(4);
  assert.equal(game.phase, 'flood');
});

test('overfeeding and timeouts are distinct and terminal, even on a long frame', () => {
  const { game, sounds } = irrigation();
  game.activate(0);
  game.advance(80);
  assert.equal(game.phase, 'flood');
  assert.equal(game.watered, 4);
  assert.deepEqual(sounds.at(-1), ['flood', 0]);
  const t = game.time;
  game.advance(2);
  game.activate(0);
  assert.equal(game.time, t);
  assert.equal(game.channels, 1);
  const next = irrigation().game;
  next.activate(1);
  next.advance(.1);
  next.activate(1);
  next.advance(60);
  assert.equal(next.phase, 'dry');
  near(next.remaining, 0);
  assert.equal(next.shooed, 0);
});

test('leaving every gate open cannot win; failure time is independent of rendering cadence', () => {
  const run = step => {
    const { game } = irrigation();
    for (const g of game.gates) {
      if (g.duck === 0) game.activate(g.id);
      game.activate(g.id);
    }
    while (game.active) game.advance(step);
    assert.equal(game.phase, 'flood');
    return game;
  };
  const slow = run(30);
  const fast = run(1 / 120);
  near(slow.time, fast.time);
  assert.equal(slow.watered, fast.watered);
  assert.equal(slow.balance, fast.balance);
  assert.ok(slow.watered < 40);
});

function harvest(mode, seed) {
  const { game, sounds } = irrigation(mode, () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  function tap(g) {
    if (g.duck === 0) game.activate(g.id);
    game.activate(g.id);
  }
  while (game.active) {
    for (const gate of game.gates) {
      if (gate.full === 4 && gate.open) tap(gate);
      if (!gate.open && gate.full < 4 && game.channels < 3) tap(gate);
    }
    game.advance(.16);
  }
  assert.equal(game.phase, 'won');
  assert.equal(game.watered, 40);
  assert.ok(game.remaining > 0);
  assert.ok(game.shooed >= 1);
  assert.ok(game.balance > 95);
  assert.equal(sounds.at(-1)[0], 'won');
  assert.equal(sounds.filter(([name]) => name === 'fill').length, 40);
  return game;
}

test('tap-only split, shoo, and close can win both seasons over varied depths', () => {
  for (let seed = 0; seed < 80; seed++) {
    harvest('valley', seed);
    harvest('wind', seed);
  }
});

test('records merge best time, balance and duck count independently', () => {
  const game = harvest('valley', 12);
  assert.deepEqual(records(null, game), { time: game.time, balance: game.balance, shooed: game.shooed });
  assert.deepEqual(records({ time: 19, balance: 100, shooed: 0 }, game),
    { time: 19, balance: 100, shooed: game.shooed });
});

test('paired physical releases survive changed key values and repeats cannot double-toggle', () => {
  const handlers = {};
  const actions = [];
  const clear = keyboard({ addEventListener: (type, fn) => { handlers[type] = fn; } },
    () => false, action => actions.push(action));
  const send = (key, code, extra = {}) => handlers.keydown({ key, code, target: {}, preventDefault() {}, ...extra });
  send('ц', 'KeyW');
  send('Ц', 'KeyW');
  handlers.keyup({ key: 'W', code: 'KeyW' });
  send('w', 'KeyW');
  send(' ', 'Space');
  send(' ', 'Space', { repeat: true });
  handlers.keyup({ key: 'Unidentified', code: 'Space' });
  send('Unidentified', 'Space');
  send('Enter', 'Enter', { target: { closest: () => true } });
  clear();
  send('Enter', 'Enter');
  assert.deepEqual(actions, ['up', 'up', 'use', 'use', 'use']);
  assert.equal(binding({ key: 'd', code: 'KeyS' }).action, 'right');
  assert.equal(binding({ key: 'ArrowLeft' }).action, 'left');
  assert.equal(neighbor(0, 'up'), 8);
  assert.equal(neighbor(9, 'down'), 1);
  assert.equal(neighbor(6, 'right'), 7);
  assert.equal(neighbor(7, 'left'), 6);
});
