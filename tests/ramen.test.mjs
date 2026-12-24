import test from 'node:test';
import assert from 'node:assert/strict';
import { Rescue, bowls, duration, jellyRadius } from '../public/src/features/ramen/bowl.js';

const routes = [
  [[455, 233], [766, 446], [550, 767], [232, 551]],
  [[275, 629], [228, 422], [332, 269], [524, 148], [715, 301], [772, 593]],
  [[201, 477], [175, 362], [254, 241], [370, 155], [531, 193], [661, 152],
    [749, 232], [837, 374], [805, 503], [842, 628], [730, 771], [622, 846], [464, 800]],
];

for (const [i, bowl] of bowls.entries()) {
  test(`${bowl.name}: an unassisted route scoops four before the deadline`, () => {
    for (const fps of [30, 60, 120]) {
      const game = new Rescue(i);
      game.start();
      const events = [];
      for (const point of routes[i]) {
        game.aim(...point);
        for (let frame = 0; frame < 6 * fps && game.target && game.phase === 'playing'; frame++) {
          events.push(...game.advance(1 / fps));
        }
        events.push(...game.advance(0.3));
      }
      assert.equal(game.phase, 'won');
      assert.ok(game.time < 60);
      assert.deepEqual(events.filter(e => e.type === 'scoop').map(e => e.id), [0, 1, 2, 3]);
      assert.equal(events.filter(e => e.type === 'win').length, 1);
      assert.ok(!events.some(e => e.type === 'bump'));
      assert.ok(game.wake.filter(b => b.set).length > 100);
      assert.deepEqual(game.advance(70), []);
      assert.equal(game.phase, 'won');
    }
  });
}

const right = { x: 1, y: 0 };
test('a stroke glides, froths, then hardens into an uncrossable, rebounding wall', () => {
  const game = new Rescue();
  game.start();
  const events = game.advance(0.25, right);
  assert.equal(events.filter(e => e.type === 'stroke').length, 1);
  assert.ok(game.wake.length > 1 && game.wake.every(b => !b.set));
  const { x, vx } = game.boat;
  assert.ok(game.advance(0.45).some(e => e.type === 'set'));
  assert.ok(game.boat.x > x && game.boat.vx < vx);
  const first = game.wake[0];
  assert.ok(first.set);
  const collision = game.advance(0.08, { x: -1, y: 0 });
  assert.ok(collision.some(e => e.kind === 'jelly'));
  assert.ok(game.boat.vx > 0);
  for (let i = 0; i < 100; i++) {
    game.advance(0.1, { x: -1, y: 0 });
    assert.ok(game.boat.x - first.x >= 31 + jellyRadius - 1e-6);
  }
});

test('the minute starts on play, stops on pause and plates only once', () => {
  const game = new Rescue();
  game.advance(10, right);
  game.start();
  game.aim(766, 446);
  game.advance(2);
  assert.equal(game.saved, 1);
  game.phase = 'paused';
  const paused = structuredClone(game.boat);
  game.advance(100, right);
  assert.deepEqual(game.boat, paused);
  assert.equal(game.time, 2);
  game.phase = 'playing';
  game.advance(57.99);
  assert.equal(game.phase, 'playing');
  assert.deepEqual(game.advance(0.02), [{ type: 'plate' }]);
  assert.equal(game.time, duration);
  assert.equal(game.phase, 'plated');
  assert.deepEqual(game.advance(1), []);
});

test('toppings repel the spoon and the guide avoids them', () => {
  const game = new Rescue(1);
  game.start();
  const [egg] = game.toppings.slice(-1);
  game.aim(egg.x, egg.y);
  assert.ok(game.advance(1.5).some(e => e.kind === 'topping'));
  assert.equal(game.target, null);
  const path = game.guide();
  assert.ok(path.length > 1 && game.dumplings.includes(path.at(-1)));
  for (const p of path) {
    assert.ok(game.toppings.every(t => Math.hypot(p.x - t.x, p.y - t.y) >= t.r + 31 - 1e-5));
  }
});

test('rowing a tight spiral boxes the spoon in and plates it before timeout', () => {
  const game = new Rescue();
  game.start();
  const events = [];
  for (const point of [[615, 515], [615, 400], [445, 400], [445, 460], [555, 460]]) {
    game.aim(...point);
    events.push(...game.advance(2));
  }
  assert.deepEqual(game.guide(), []);
  assert.equal(events.filter(e => e.type === 'plate').length, 1);
  assert.ok(game.time < duration);
  assert.equal(game.trapped, true);
  assert.equal(game.phase, 'plated');
});

test('diagonal rowing is normalized and the bowl edge deflects the hull', () => {
  const game = new Rescue();
  game.start();
  const events = game.advance(4, { x: -1, y: -1 });
  assert.ok(events.some(e => e.kind === 'rim'));
  assert.ok(Math.hypot(game.boat.x - 500, game.boat.y - 500) <= 383.001);
  assert.equal(events.filter(e => e.type === 'stroke').length, 9);
});
