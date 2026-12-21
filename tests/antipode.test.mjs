import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rescue, pieces, stages, trace, point } from '../public/src/features/antipode/mission.js';

const solutions = [
  ['stairs', 'bridge', 'bridge'],
  ['stairs', 'bridge', 'ramp', 'ramp'],
  ['wall', 'bridge', 'bridge', 'ramp'],
  ['ramp', 'bridge', 'wall', 'stairs', 'ramp'],
  ['stairs', 'wall', 'ramp', 'ramp', 'bridge', 'ramp'],
  ['ramp', 'ramp', 'wall', 'bridge', 'stairs', 'ramp'],
];

function advance(game, seconds, fps = 60) {
  for (let i = 0; i < seconds * fps && game.phase === 'run'; i++) game.step(1 / fps);
}

function assemble(game, parts) {
  parts.forEach((kind, i) => assert.equal(game.place(i, kind), ''));
}

test('all missions have a playable route for both explorers at varied frame rates', () => {
  assert.equal(solutions.length, stages.length);
  for (const [level, parts] of solutions.entries()) {
    for (const fps of [30, 60, 120]) {
      const game = new Rescue(level);
      assemble(game, parts);
      game.launch();
      advance(game, 20, fps);
      assert.equal(game.phase, 'won', game.stage.name + ': ' + game.reason);
      assert.ok(game.crew.every(person => person.saved));
      assert.ok(game.air > 0);
      assert.equal(game.collected.size, game.stage.rings.length);
    }
  }
});

test('preview flips the whole route without committing, with the same endpoint for every grip', () => {
  const game = new Rescue(1);
  for (const [kind, part] of Object.entries(pieces)) {
    const preview = game.preview(0, kind);
    assert.equal(preview.path[1], game.stage.start + part.step);
    assert.equal(game.slots[0], null);
    assert.equal(point(kind, 0).x, 0);
    assert.deepEqual(point(kind, 1), { x: 1, drop: part.step });
  }
  assert.deepEqual(point('wall', .5), { x: .5, drop: 1 });
  assemble(game, ['stairs', 'bridge']);
  assert.match(game.place(1, 'wall'), /Too high/);
  assert.deepEqual(trace(1, game.slots), [1, 2, 2, 2, 2]);
  game.place(0, 'ramp');
  assert.match(game.preview(1, 'ramp').error, /crust/);
  game.undo();
  const before = game.slots;
  game.clear();
  assert.ok(game.slots.every(v => v === null));
  game.undo();
  assert.deepEqual(game.slots, before);
});

test('arrows start at and wrap between editable sockets during a rescue', () => {
  const game = new Rescue();
  assemble(game, solutions[0]);
  game.launch();
  advance(game, .6);
  assert.equal(game.nextSocket(null, 1), 1);
  assert.equal(game.nextSocket(null, -1), 2);
  assert.equal(game.nextSocket(2, 1), 1);
  assert.equal(game.nextSocket(1, -1), 2);
  advance(game, 3.5);
  assert.equal(game.nextSocket(null, 1), null);
});

test('crew lock used segments but leave a gap editable during a rescue', () => {
  const game = new Rescue();
  game.place(0, 'stairs');
  game.place(2, 'bridge');
  game.launch();
  advance(game, 2.55);
  assert.ok(game.wait > 0);
  assert.match(game.place(0, 'bridge'), /crew/);
  assert.equal(game.place(1, 'bridge'), '');
  advance(game, 8);
  assert.equal(game.phase, 'won');
});

test('undo only changes the route ahead, not the crew, oxygen or consumed rings', () => {
  const game = new Rescue();
  assemble(game, solutions[0]);
  game.launch();
  advance(game, 2.4);
  const air = game.air;
  const crew = structuredClone(game.crew);
  assert.equal(game.place(2, 'ramp'), '');
  assert.ok(game.canUndo);
  game.undo();
  assert.equal(game.phase, 'run');
  assert.equal(game.air, air);
  assert.deepEqual(game.collected, new Set([1]));
  assert.deepEqual(game.crew, crew);
  assert.deepEqual(game.slots, solutions[0]);
  advance(game, 1.5);
  assert.equal(game.canUndo, false);
  game.undo();
  assert.deepEqual(game.slots, solutions[0]);
  advance(game, 4);
  assert.equal(game.phase, 'won');
});

test('failures explain gaps, rocks, wrong height or oxygen; retry resets air, rings and crew', () => {
  for (const [level, parts, reason] of [
    [0, [], /Gap/],
    [1, ['ramp'], /Hot rock/],
    [0, ['stairs', 'stairs', 'bridge'], /Too low/],
    [0, ['stairs', 'ramp', 'bridge'], /Too high/],
    [0, ['bridge', 'bridge', 'bridge'], /Out of air/],
  ]) {
    const game = new Rescue(level);
    assemble(game, parts);
    game.launch();
    advance(game, 10);
    assert.equal(game.phase, 'lost');
    assert.match(game.reason, reason);
    game.launch();
    assert.equal(game.air, game.stage.air);
    assert.equal(game.collected.size, 0);
    assert.ok(game.crew.every(person => person.span === 0 && !person.saved));
    assert.deepEqual(game.slots.slice(0, parts.length), parts);
  }
});
