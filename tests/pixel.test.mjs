import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, pigments, step } from '../public/src/features/pixel/run.js';

function until(game, check, direction = 1, seconds = 4) {
  for (let i = 0; i < seconds / step; i++) {
    if (check()) return;
    game.advance(direction);
  }
  assert.fail(`Stuck on bank ${game.index} after ${game.time}s (${game.outcome})`);
}

test('the wave waits for input, catches a stopped player and freezes the outcome', () => {
  const game = new Run();
  for (let i = 0; i < 10 / step; i++) game.advance(0);
  assert.equal(game.time, 0);
  const start = game.wall;
  game.pulse();
  game.advance(0);
  assert.ok(game.wall > start);
  until(game, () => game.outcome, 0, 8);
  assert.equal(game.outcome, 'deleted');
  assert.ok(game.lead <= 0);
  const time = game.time;
  game.pulse();
  game.jump();
  game.advance(1);
  assert.equal(game.time, time);
  assert.equal(game.painted, 0);
});

test('a stolen charge must be spent to extend the ground, even when jumping', () => {
  const game = new Run();
  assert.ok(game.reachable);
  game.pulse();
  assert.equal(game.ink, game.bank.ink);
  assert.equal(game.painted, 0);
  until(game, () => game.x >= game.bank.end - 10);
  game.jump();
  game.advance(1);
  assert.ok(game.y < game.bank.y);
  until(game, () => game.grounded);
  assert.ok(game.x < game.bank.end);
  game.pulse();
  game.pulse();
  assert.equal(game.ink, -1);
  assert.equal(game.painted, 1);
  until(game, () => game.x > game.bank.end);
  assert.equal(game.grounded, true);
  assert.equal(game.index, 0);
});

test('missing a jump costs distance, not restored color', () => {
  const game = new Run();
  game.pulse();
  game.pulse();
  until(game, () => game.x >= game.bank.lip - 8);
  const lead = game.lead;
  game.jump();
  until(game, () => game.x > game.bank.lip + 20);
  until(game, () => game.falls, 0);
  assert.ok(game.lead < lead);
  assert.equal(game.index, 0);
  assert.ok(game.rebuilt && game.grounded && game.x < game.bank.lip);
});

test('running into a diving carrier knocks the player back without granting a charge', () => {
  const game = new Run();
  until(game, () => game.stun);
  assert.ok(game.vx < 0);
  assert.equal(game.ink, -1);
  assert.equal(game.events.at(-1).kind, 'bump');
  game.pulse();
  assert.equal(game.ink, -1);
});

test('a single pointer can let go of Right at the lip before jumping', () => {
  const game = new Run();
  game.pulse();
  game.pulse();
  until(game, () => game.x >= game.bank.lip - 8);
  until(game, () => !game.vx, 0);
  game.jump();
  until(game, () => game.index === 1, 0);
  assert.ok(game.grounded && !game.falls);
});

for (const rush of [false, true]) {
  test(`${rush ? 'Rush' : 'Classic'}: reach, steal, rebuild and cross all six gaps`, () => {
    const game = new Run(rush);
    const charges = new Set();
    for (let i = 0; i < 6; i++) {
      if (game.bank.high) {
        until(game, () => game.x > game.bank.end - 170);
        assert.equal(game.reachable, false);
        game.jump();
      }
      until(game, () => game.reachable);
      game.pulse();
      assert.equal(game.ink, game.bank.ink);
      charges.add(game.ink);
      game.pulse();
      assert.equal(game.painted, i + 1);
      assert.equal(game.outcome, '');
      until(game, () => game.x >= game.bank.lip - 8);
      game.jump();
      until(game, () => game.index === i + 1);
      assert.ok(game.grounded && game.lead > 0);
    }
    assert.deepEqual(charges, new Set(pigments.keys()));
    assert.equal(game.falls, 0);
    assert.equal(game.outcome, 'restored');
    assert.deepEqual(game.events.filter(e => e.kind === 'build').map(e => e.ink), [...charges]);
  });
}
