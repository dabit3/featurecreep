import assert from 'node:assert/strict';
import test from 'node:test';
import { Pinball } from '../public/src/features/woodpecker/game.js';
import { keyBindings } from '../public/src/features/woodpecker/controls.js';
import {
  BUMPER, LIMIT, STEP, angleTo, canPeck, copy, forecast, nestOpen, newRun,
  peck, shoot, step, tables,
} from '../public/src/features/woodpecker/physics.js';

function settle(game, fps = 60) {
  for (let n = 0; n <= fps * 15 && game.moving; n++) game.advance(1 / fps);
  assert.ok(!game.moving);
}

test('held controls follow printed keys and pair releases with physical switches', () => {
  const keys = keyBindings();
  assert.equal(keys.press({ key: 'z', code: 'KeyW' }), 'undo');
  keys.release({ key: 'Z', code: 'KeyW' });
  assert.equal(keys.press({ key: 'W', code: 'KeyZ' }), 'steer');
  assert.equal(keys.press({ key: 'a', code: 'KeyQ' }), 'steer');
  assert.deepEqual(keys.direction(), [-1, -1]);
  keys.release({ key: 'ß', code: 'KeyZ' });
  assert.deepEqual(keys.direction(), [-1, 0]);
  keys.release({ key: 'A' });
  assert.deepEqual(keys.direction(), [0, 0]);
  assert.equal(keys.press({ key: 'Unidentified', code: 'KeyS' }), 'steer');
  assert.deepEqual(keys.direction(), [0, 1]);
  keys.clear();
  assert.equal(keys.press({ key: 'ArrowLeft' }), 'steer');
  keys.release({ key: 'ArrowLeft', code: 'ArrowLeft' });
  assert.deepEqual(keys.direction(), [0, 0]);
  assert.equal(keys.press({ key: ' ', code: 'Space' }), 'play');
  assert.equal(keys.press({ key: ' ', code: 'Space', repeat: true }), 'repeat');
  keys.release({ code: 'Space' });
  assert.equal(keys.press({ code: 'Space' }), 'play');
});

function playLine(index, fps, incremental, offset) {
  const events = [];
  const game = new Pinball(index, type => events.push(type));
  game.hint();
  const run = game.run;
  for (let shot = 0; shot <= LIMIT; shot++) {
    while (game.marker) {
      const { x, y } = game.marker;
      assert.ok(game.strike({ x: x + offset, y: y - offset }));
      if (incremental) break;
    }
    const before = copy(run);
    const preview = forecast(run);
    assert.deepEqual(run, before, 'forecast must not spend the shot');
    game.launch();
    settle(game, fps);
    assert.equal(run.phase, preview.phase);
    assert.equal(run.ball.x, preview.points.at(-1).x);
    assert.equal(run.ball.y, preview.points.at(-1).y);
    if (run.phase === 'won') break;
    assert.equal(run.phase, 'caught');
    assert.equal(run.source, shot);
    assert.ok(run.holes[shot].caught);
    const cradle = copy(run);
    game.advance(20);
    assert.deepEqual(run, cradle, 'catch waits for player input indefinitely');
  }
  assert.equal(run.phase, 'won');
  assert.equal(run.holes.length, [1, 2, 5][index]);
  assert.equal(run.banks, run.table.banks);
  assert.equal(events.filter(t => t === 'bank').length, run.table.banks);
  assert.equal(events.filter(t => t === 'catch').length, run.holes.length);
  assert.ok(run.holes.every(h => h.caught));
  assert.ok(nestOpen(run));
  return run;
}

for (const [index, table] of tables.entries()) {
  test(table.name + ': every guided shot matches the real contacts and nest win', () => {
    const reference = playLine(index, 60, false, 0);
    for (const fps of [15, 24, 30, 50, 59, 60, 75, 90, 120, 144, 165, 240]) {
      for (const incremental of [false, true]) {
        assert.deepEqual(playLine(index, fps, incremental, incremental ? -9 : 9), reference);
      }
    }
  });

  test(table.name + ': no free win, and shots from every heading terminate', () => {
    const game = new Pinball(index);
    game.launch();
    settle(game);
    assert.equal(game.run.phase, 'lost');
    game.undo();
    assert.equal(game.run.phase, 'ready');
    assert.ok(game.strike());
    game.launch();
    settle(game);
    assert.equal(game.run.phase, 'caught');
    for (let degree = 0; degree < 360; degree++) {
      const sim = copy(game.run);
      sim.angle = degree * Math.PI / 180;
      shoot(sim);
      for (let n = 0; sim.phase === 'rolling' && n < 15 / STEP; n++) step(sim);
      assert.ok(['won', 'lost'].includes(sim.phase));
      assert.ok(Number.isFinite(sim.ball.x + sim.ball.y + sim.ball.spin));
      assert.equal(sim.banks, 0, 'the ejecting cap cannot award its own bank');
      if (index) assert.equal(sim.phase, 'lost', 'locked nest cannot be bypassed');
    }
  });
}

test('five valid pecks only; metal, hardware, nest and overlapping holes cost nothing', () => {
  const game = new Pinball(0);
  for (const p of [{ x: 516, y: 416 }, game.run.table.nest, game.run.ball,
    ...game.run.table.stars, { x: 119, y: 625 }, { x: 23, y: 13 }]) {
    assert.ok(!game.strike(p));
  }
  assert.equal(game.history.length, 0);
  for (const x of [140, 220, 300, 380, 460]) {
    assert.ok(game.strike({ x, y: 560 }));
    assert.ok(!game.strike({ x: x - BUMPER / 2, y: 560 }));
  }
  assert.equal(game.remaining, 0);
  assert.ok(!game.strike({ x: 240, y: 420 }));
  game.undo();
  assert.equal(game.remaining, 1);
  assert.ok(game.strike({ x: 240, y: 420 }));
});

test('live peck catches under the acorn; undo restores the exact moving instant on hold', () => {
  const game = new Pinball(0);
  game.launch();
  game.advance(1.35);
  const approach = copy(game.run);
  assert.ok(game.strike(game.run.ball));
  game.advance(STEP);
  assert.equal(game.run.phase, 'caught');
  game.undo();
  assert.ok(game.held);
  game.advance(5);
  assert.deepEqual(game.run, approach);
  game.held = false;
  assert.ok(game.strike(game.run.ball));
  game.advance(STEP);
  game.aim(game.run.table.nest);
  const aimed = copy(game.run);
  game.launch();
  settle(game);
  assert.equal(game.run.phase, 'won');
  game.undo();
  assert.deepEqual(game.run, aimed);
  game.launch();
  settle(game, 30);
  assert.equal(game.run.phase, 'won');
});

test('a caught hole kicks again, lights only once, and a bank is undoable', () => {
  const game = new Pinball(1);
  game.hint();
  while (game.marker) game.strike();
  game.launch();
  settle(game);
  game.launch();
  settle(game);
  const second = copy(game.run);
  assert.equal(nestOpen(second), false);
  game.launch();
  settle(game);
  assert.equal(game.run.holes[0].lit, true);
  assert.equal(nestOpen(game.run), true);
  game.undo();
  assert.deepEqual(game.run, second);
  game.run.holes[0].lit = true;
  game.run.banks = 1;
  game.launch();
  settle(game);
  assert.equal(game.run.banks, 1);
  assert.equal(game.run.phase, 'won', 'lit bumper still deflects');
});

test('custom shots still get a usable hint; the guide never silently replaces a peck', () => {
  const game = new Pinball(0);
  game.strike({ x: 410, y: 256 });
  game.launch();
  settle(game);
  assert.equal(game.run.phase, 'caught');
  game.hint();
  game.launch();
  settle(game);
  assert.equal(game.run.phase, 'won');
  assert.equal(game.run.holes[0].x, 410);
  const second = new Pinball(0);
  second.hint();
  second.strike();
  second.strike({ x: 422, y: 340 });
  assert.equal(second.guided, false);
});

test('a freehand bank hint must lead to a catch or win, not a drain', () => {
  const game = new Pinball(2);
  game.strike();
  game.launch();
  settle(game);
  game.placing = true;
  assert.ok(game.strike({ x: 440, y: 382 }));
  game.launch();
  settle(game);
  assert.equal(game.run.source, 1);
  assert.equal(game.hint(), 'Peck the ring for a catch.');
  assert.ok(game.strike());
  game.launch();
  settle(game);
  assert.equal(game.run.phase, 'caught');
  assert.equal(game.run.source, 2);
  assert.equal(game.run.banks, 1);
});

test('Hint prefers the nest to a three-bank catch in the last hole', () => {
  const game = new Pinball(1);
  for (const [x, y] of [[450, 235], [365, 165], [375, 465], [465, 435]]) {
    game.placing = game.aiming;
    assert.ok(game.strike({ x, y }));
    game.launch();
    settle(game);
    assert.equal(game.run.phase, 'caught');
  }
  game.placing = true;
  assert.ok(game.strike({ x: 452, y: 319 }));
  assert.equal(game.remaining, 0);
  game.hint();
  game.launch();
  settle(game);
  assert.equal(game.run.phase, 'won');
});

test('a freehand second peck lines up a catch, and undo restores peck mode', () => {
  const game = new Pinball(1);
  assert.ok(game.targeting);
  game.strike();
  assert.ok(!game.targeting);
  game.launch();
  settle(game);
  assert.ok(game.aiming);
  game.placing = true;
  game.cursor = { x: 394, y: 393 };
  assert.ok(game.strike());
  assert.equal(forecast(game.run).phase, 'caught');
  assert.ok(!game.targeting);
  game.undo();
  assert.ok(game.targeting);
  assert.deepEqual(game.cursor, { x: 394, y: 393 });
  assert.equal(game.remaining, 4);
  game.strike();
  game.launch();
  settle(game);
  assert.equal(game.run.source, 1);
});

test('an unused hole remains a catch, not a bumper, until the ball reaches it', () => {
  const run = newRun(0);
  const p = { x: 365, y: 275 };
  const q = { x: 317, y: 543 };
  assert.ok(canPeck(run, p) && peck(run, p) && peck(run, q));
  shoot(run);
  while (run.phase === 'rolling') step(run);
  assert.deepEqual(run.holes.map(h => h.caught), [true, false]);
  run.angle = angleTo(run.ball, q);
  shoot(run);
  while (run.phase === 'rolling') step(run);
  assert.deepEqual(run.holes.map(h => h.caught), [true, true]);
});
