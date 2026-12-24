import test from 'node:test';
import assert from 'node:assert/strict';
import { Heist, exit, wings, laser } from '../public/src/features/sound-thief/heist.js';

function wait(game, seconds, dx, dy) {
  for (let t = 0; t < Math.round(60 * seconds); t++) game.advance(1 / 60, dx, dy);
}

function visit(game, id, tag = false) {
  const item = id === 'exit' ? exit : id === 'shoes' ? game.player : game.items[id];
  game.walk(item, item, tag);
  for (let i = 0; i < 600 && game.path.length; i++) game.advance(1 / 60);
  assert.equal(game.path.length, 0);
}

for (const [index, wing] of wings.entries()) {
  test(wing.name + ': silent round trip using only taps and satchel choices', () => {
    for (const delay of [0, 0.6, 2.5, 6]) {
      const events = [];
      const game = new Heist(index, 'Jazz', event => events.push(event));
      wait(game, delay);
      function tap(id) {
        visit(game, id);
        wait(game, delay);
        assert.notEqual(game.phase, 'caught', id);
      }
      tap('shoes');
      assert.equal(game.player.sound, null);
      tap('statue');
      if (index) {
        tap('cat');
        tap('alarm');
        assert.equal(game.items.alarm.sound, 'Purr');
        assert.equal(game.slots[1], 'Wail');
      }
      tap('gramophone');
      if (index === 2) {
        assert.deepEqual(game.slots, ['Footstep', 'Wail', 'Lullaby']);
        game.select(0);
        tap('muse');
        game.select(2);
      }
      tap('diamond');
      assert.ok(game.sleeping);
      assert.ok(game.slots.includes('Name-Hum'));
      tap('diamond');
      assert.ok(game.carrying);
      tap('exit');
      assert.equal(game.phase, 'won');
      assert.equal(game.frisked.size, game.guards.length);
      assert.equal(game.purred, index > 0);
      assert.equal(game.noisySteps, 0);
      assert.ok(events.some(e => e.text === 'Jazz…'));
      assert.ok(events.some(e => e.text === 'Pat pat!'));
    }
  });
}

test('a tap approaches the lyre side and leaves the ankle visible to the guard', () => {
  for (const index of [0, 1, 2]) {
    const game = new Heist(index);
    visit(game, 'shoes');
    game.walk({ x: 350, y: 358 });
    wait(game, 1.5);
    visit(game, 'statue');
    wait(game, 3);
    assert.equal(game.guards[0].mode, 'frisk');
    assert.ok(game.player.x < game.items.statue.x - 65);
    assert.ok(game.guards[0].x > game.items.statue.x + 65);
    game.interact();
    wait(game, .1);
    assert.equal(game.guards[0].mode, 'patrol');
  }
});

test('peel, deselect, swap and restore any of the three sounds, never a fourth', () => {
  const notes = [];
  const game = new Heist(2, 'Echo', event => notes.push(event.text));
  visit(game, 'shoes');
  visit(game, 'statue');
  visit(game, 'cat');
  game.select(2);
  visit(game, 'gramophone');
  game.select(2);
  visit(game, 'rope');
  assert.equal(game.items.rope.sound, 'Chime');
  assert.deepEqual(game.slots, ['Footstep', 'Purr', 'Lullaby']);
  assert.ok(notes.some(note => note?.includes('full')));
  game.select(1);
  visit(game, 'rope');
  assert.equal(game.items.rope.sound, 'Purr');
  assert.deepEqual(game.slots, ['Footstep', 'Chime', 'Lullaby']);
  game.select(0);
  visit(game, 'shoes');
  assert.equal(game.player.sound, 'Footstep');
  assert.deepEqual(game.slots, [null, 'Chime', 'Lullaby']);
  game.select(12);
  assert.equal(game.slots.length, 3);
});

test('keyboard steps direct a guard to the noise, then capture and advise', () => {
  const game = new Heist(0);
  wait(game, 0.4, 1, 0);
  assert.equal(game.guards[0].heard.sound, 'Squeak');
  assert.equal(game.guards[0].target.x > 220, true);
  wait(game, 5);
  assert.equal(game.phase, 'caught');
  assert.equal(game.failure.who, 'Bert');
  assert.match(game.failure.advice, /shoes/);
  const retry = new Heist(0);
  retry.interact();
  wait(retry, 0.4, 1, 0);
  assert.equal(retry.guards[0].mode, 'patrol');
  assert.equal(retry.noisySteps, 0);
});

test('exposed laser broadcasts Wail and a bare sensor cannot bypass its backup', () => {
  for (const peel of [true, false]) {
    const game = new Heist(1);
    visit(game, 'shoes');
    visit(game, 'statue');
    if (peel) visit(game, 'alarm');
    visit(game, 'diamond');
    assert.equal(game.phase, 'alert');
    assert.equal(game.failure.source, 'alarm');
    assert.equal(game.failure.sound, 'Wail');
    assert.match(game.failure.advice, /Purr/);
    assert.ok(game.player.x >= laser);
    wait(game, 4);
    assert.equal(game.phase, 'caught');
  }
});

test('stealing the humming stone wakes every guard, including mid-frisk and mid-nap', () => {
  const events = [];
  const game = new Heist(2, 'Pip', e => events.push(e));
  for (const id of ['shoes', 'statue', 'cat', 'alarm', 'diamond']) visit(game, id);
  assert.equal(game.phase, 'alert');
  assert.ok(game.guards.every(g => g.mode === 'chase'));
  assert.match(game.failure.who, /Bert & Gil/);
  assert.equal(game.failure.sound, 'Name-Hum');
  assert.ok(events.some(e => e.loud && e.text === 'Pip!'));
  wait(game, 4);
  assert.equal(game.phase, 'caught');
  assert.match(game.failure.advice, /Lullaby/);
});

test('the gem tag can be peeled, but silence alone will not keep the diamond asleep', () => {
  const game = new Heist(0);
  for (const id of ['shoes', 'statue']) visit(game, id);
  visit(game, 'diamond', true);
  assert.equal(game.items.diamond.sound, null);
  assert.ok(game.slots.includes('Name-Hum'));
  assert.equal(game.carrying, false);
  game.select(1);
  game.interact();
  assert.equal(game.phase, 'alert');
  assert.equal(game.failure.source, 'diamond');
});

test('a hand on the controls cancels a pending walk; no remote peels', () => {
  const game = new Heist(0);
  game.interact(game.items.statue);
  assert.equal(game.items.statue.sound, 'Chime');
  game.interact();
  game.walk(game.items.statue, game.items.statue);
  wait(game, 0.2);
  wait(game, 0.1, 1, 0);
  wait(game, 1);
  assert.equal(game.items.statue.sound, 'Chime');
  assert.equal(game.destination, null);
  assert.equal(game.slots[0], 'Squeak');
});

test('tap navigation goes around a plinth, keyboard travel stops at its foot', () => {
  const game = new Heist(0);
  game.interact();
  game.walk({ x: 510, y: 452 });
  assert.ok(game.path.length > 1);
  wait(game, 2);
  assert.equal(game.player.x, 510);
  assert.equal(game.player.y, 452);
  wait(game, 3, 0, -1);
  assert.equal(game.player.y, 204);
  for (const o of game.objects) {
    assert.ok(Math.hypot(game.player.x - o.x, game.player.y - o.y) >= o.radius - 0.01);
  }
});

test('edge taps and keyboard steps stay navigable beside ropes and clocks', () => {
  for (const [index, id, y] of [[0, 'rope', 553], [2, 'rope', 553], [1, 'clock', 204], [1, 'cat', 553]]) {
    for (const side of [-1, 1]) {
      const game = new Heist(index);
      const item = game.items[id];
      const clearance = p => Math.hypot(p.x - item.x, p.y - item.y) - item.radius;
      game.walk({ x: item.x + side, y });
      assert.ok(game.path.length, id);
      const goal = game.path.at(-1);
      assert.equal(goal.y, y);
      assert.ok(clearance(goal) >= -0.01 && (goal.x - item.x) * side > 0);

      game.interact(game.player);
      Object.assign(game.player, { x: item.x + side * (item.radius + 3), y });
      wait(game, 0.3, -side, 0);
      game.advance(0.05, -side, 0);
      assert.ok(clearance(game.player) >= -0.01);
      assert.ok((game.player.x - item.x) * side > 0);
      game.walk({ x: 220, y: 498 });
      assert.ok(game.path.length, 'can still walk away by tapping');
    }
  }
});
