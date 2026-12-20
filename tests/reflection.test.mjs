import test from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, Journey, LAND, STEP, TIDE, duration } from '../public/src/features/reflection/journey.js';
import { descent, portrait } from '../public/src/features/reflection/lunar.js';

function hold(game, direction, seconds, reduced = false) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) game.tick(direction, reduced);
}

function land(tide = false) {
  const game = new Journey();
  game.jump(tide);
  game.skip();
  return game;
}

function collect(game) {
  hold(game, -1, .8);
  hold(game, 1, 2.3);
}

test('the fall stays in frame and the lifted tear clears the face in both orientations', () => {
  for (const [w, h] of [[1366, 768], [390, 844], [844, 390], [320, 640], [768, 1024]]) {
    const ground = h * (h < 500 ? .626 : .677);
    let previous = 0;
    for (let age = 0; age <= LAND + STEP; age += STEP) {
      const { y, height } = descent(w, h, age);
      assert.ok(ground + y - height > 0);
      assert.ok(ground + y >= previous && y <= 0);
      previous = ground + y;
    }
    const { x, y, width, zoom, r, pearl } = portrait(w, h);
    assert.ok(y <= 0 && y + zoom >= h);
    assert.ok(x + width * .516 > 0);
    assert.ok(pearl + r < w && pearl - r > x + .69 * width);
  }
});

test('the reflection leads to a fall, a tear and a quiet landing before the clock starts', () => {
  const game = new Journey();
  game.skip();
  game.blink();
  assert.equal(game.phase, 'pool');
  game.jump(true);
  assert.equal(game.phase, 'jump');
  hold(game, 1, 1.5);
  assert.equal(game.phase, 'fall');
  game.blink();
  hold(game, -1, 2);
  assert.equal(game.phase, 'cheek');
  hold(game, 0, TIDE + 2);
  assert.equal(game.phase, 'roll');
  assert.equal(game.elapsed, 0);
  assert.equal(game.eyes, 0);
  assert.equal(game.picked.length, 0);
});

test('tilt builds momentum, braking takes distance and the tear rebounds at the edges', () => {
  const game = land();
  hold(game, -1, .35);
  assert.ok(game.tilt < 0 && game.velocity < 0);
  const before = game.x;
  hold(game, 0, .15);
  assert.ok(game.x < before);
  hold(game, -1, 2);
  assert.ok(game.x >= -1 && game.x < -.99);
  assert.deepEqual(game.picked.map(p => p.i), [0]);
  assert.ok(game.impact > 0);
  hold(game, 1, 2.7);
  assert.deepEqual(game.picked.map(p => p.i), [0, 1, 2]);
  assert.ok(game.x <= 1);
  assert.equal(game.charged, true);
  assert.ok(game.radius > EARTH);
  assert.equal(game.fits, false);
});

test('a flyby or partial overlap is not enough; releasing over Earth completes the ring', () => {
  const game = land();
  collect(game);
  hold(game, -1, 2.4);
  assert.equal(game.phase, 'roll');
  assert.equal(game.settle, 0);
  assert.equal(game.fits, false);
  hold(game, 1, 2.3);
  hold(game, -1, .9);
  hold(game, 0, .5);
  assert.equal(game.fits, true);
  assert.ok(game.settle > 0 && game.settle < 1);
  hold(game, 0, 1);
  assert.equal(game.phase, 'catch');
  assert.equal(game.ending, 'tear');
  assert.ok(Math.hypot(game.center.x - game.planet.x, game.center.y - game.planet.y)
    + EARTH <= game.radius);
  game.blink();
  hold(game, 0, duration.catch);
  assert.equal(game.phase, 'result');
  assert.equal(game.ending, 'tear');
});

test('all three stars are necessary even when the first two were collected in reverse', () => {
  const game = land();
  hold(game, 1, 2);
  hold(game, -1, .9);
  hold(game, 0, 2);
  assert.deepEqual(game.picked.map(p => p.i), [1, 2]);
  assert.equal(game.focus, 0);
  assert.equal(game.fits, false);
  assert.equal(game.phase, 'roll');
});

test('blinking is a deliberate two-step return with no star requirement; replay clears the ending', () => {
  const game = land(true);
  game.blink();
  hold(game, 1, .3);
  game.blink();
  hold(game, 1, TIDE + 1);
  assert.equal(game.phase, 'roll');
  assert.equal(game.eyes, 1);
  assert.equal(game.elapsed, 0);
  assert.equal(game.ending, '');
  game.blink();
  hold(game, 0, 1.2);
  assert.equal(game.phase, 'result');
  assert.equal(game.ending, 'blink');
  assert.equal(game.eyes, 0);
  game.jump();
  assert.equal(game.phase, 'jump');
  assert.equal(game.tide, false);
  assert.equal(game.closing, false);
  assert.equal(game.ending, '');
});

test('high tide can be beaten with real holds but expires without braking', () => {
  const game = land(true);
  collect(game);
  hold(game, -1, 1.15);
  hold(game, 0, 7);
  assert.equal(game.ending, 'tear');
  assert.ok(game.elapsed < TIDE);
  assert.equal(game.phase, 'result');
  game.jump(true);
  game.skip();
  assert.equal(game.picked.length, 0);
  hold(game, -1, TIDE + .1);
  assert.equal(game.phase, 'result');
  assert.equal(game.ending, 'dawn');
});

test('reduced motion shortens travel but does not automate gameplay or either return', () => {
  const game = new Journey();
  game.jump();
  hold(game, 0, .7, true);
  assert.equal(game.phase, 'roll');
  assert.equal(game.charged, false);
  game.blink();
  hold(game, 0, .2, true);
  assert.equal(game.eyes, 1);
  game.blink();
  hold(game, 0, .2, true);
  assert.equal(game.phase, 'result');
  assert.equal(game.ending, 'blink');
});
