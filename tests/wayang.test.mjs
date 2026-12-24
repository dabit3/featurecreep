import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acts, carve, Lakon, project, steer, traceEdges,
} from '../public/src/features/wayang/lakon.js';

const figure = {
  aspect: .84,
  rows: Array.from({ length: 128 }, (_, i) => ({
    v: i / 127, left: i < 35 ? .08 : .2, right: i > 12 && i < 45 ? 1 : .61,
  })),
};

test('the kelir receives a point-light projection, with the edge-on turn at the rod', () => {
  const far = project({ x: -.5, depth: 0 }, figure.aspect);
  const near = project({ x: -.5, depth: 1 }, figure.aspect);
  const other = project({ x: .5, depth: 1 }, figure.aspect);
  assert.equal(far.height, 255 * 3 / 2);
  assert.ok(Math.abs(near.height - 255 * 1.6 / .6) < 1e-8);
  assert.ok(near.x > far.x && far.x > 0);
  assert.ok(near.tip.y < far.tip.y);
  assert.equal(near.tip.x, -other.tip.x);
  assert.equal(near.tip.y, other.tip.y);
  assert.equal(Math.abs(project({ x: 0, depth: .7 }, 1).width), 0);
  const lamp = {};
  steer(lamp, -4, 2);
  assert.deepEqual(lamp, { x: -1, depth: 1 });
});

test('trace the outside edges of pierced leather, not a rectangular sprite', () => {
  const pixels = new Uint8Array(4 * 4 * 3);
  [1, 3, 6].forEach(i => { pixels[4 * i + 3] = 255; });
  const { rows } = traceEdges(pixels, 4, 3);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { left: .25, right: 1, v: 1 / 6 });
  assert.deepEqual(rows[1], { left: .5, right: .75, v: .5 });
  const slit = carve(figure, { x: .08, depth: .5 }, 40, false);
  const arch = carve(figure, { x: .7, depth: .5 }, 40, false);
  assert.ok(slit.right - slit.left < arch.right - arch.left);
});

function follow(game, fps) {
  const approach = (a, b, step) => a + Math.sign(b - a) * Math.min(step, Math.abs(b - a));
  const seen = new Set();
  for (let frame = 0; frame < fps * 40 && game.phase === 'playing'; frame++) {
    seen.add(game.index);
    steer(game.lamp, approach(game.lamp.x, game.target.x, 1.35 / fps),
      approach(game.lamp.depth, game.target.depth, .78 / fps));
    game.advance(1 / fps);
  }
  return seen;
}

for (const [i, act] of acts.entries()) {
  test(act.name + ' can be won at keyboard speed with time before sunrise', () => {
    for (const fps of [30, 60, 120]) {
      const game = new Lakon(i, figure);
      const seen = follow(game, fps);
      assert.equal(seen.size, act.cues.length);
      assert.equal(game.phase, 'won');
      assert.equal(game.carrying, true);
      assert.ok(game.beat < game.sunrise);
      const beat = game.beat;
      game.advance(2);
      assert.equal(game.beat, beat);
    }
  });
}

test('the gong, not the approach, checks the edge and records feedback for retry', () => {
  const game = new Lakon(0, figure);
  game.advance(5.95);
  assert.equal(game.phase, 'playing');
  assert.match(game.hint, /shrink/);
  game.advance(.1);
  assert.equal(game.phase, 'clipped');
  assert.equal(game.hit.part, 'Crown');
  assert.ok(Number.isFinite(game.hit.x) && Number.isFinite(game.hit.y));
  const retry = new Lakon(0, figure);
  assert.equal(retry.beat, 0);
  assert.equal(retry.index, 0);
  assert.deepEqual(retry.target, game.target);
});

test('matching the lamp early does not skip the two-beat gate approach', () => {
  const game = new Lakon(0, figure);
  Object.assign(game.lamp, game.target);
  game.advance(.75);
  assert.ok(game.aligned && game.approach > 0);
  game.advance(.75);
  assert.equal(game.approach, 0);
  assert.equal(game.index, 0);
  game.advance(4.5);
  assert.equal(game.index, 1);
  assert.equal(game.approach, 1);
  Object.assign(game.lamp, game.target);
  game.advance(6);
  assert.equal(game.moon, true);
  assert.equal(game.approach, 0);
});

test('a folded shadow cannot skip a gate by passing beside its hand seal', () => {
  const game = new Lakon(0, figure);
  steer(game.lamp, 0, game.target.depth);
  game.advance(6);
  assert.equal(game.phase, 'clipped');
  assert.equal(game.hit.part, 'Seal');
});

test('the moon deadline accounts for the final gong rounding up to the beat', () => {
  for (const [i, act] of acts.entries()) {
    for (const late of [false, true]) {
      const game = new Lakon(i, figure);
      game.beat = game.sunrise - act.beats - 1 + (late ? .1 : 0);
      game.enter(game.last - 1);
      assert.equal(game.tooLate, late);
      if (late) assert.match(game.hint, /Sunrise/);
      Object.assign(game.lamp, game.target);
      game.advance(0);
      assert.equal(game.carrying, true);
      Object.assign(game.lamp, game.target);
      game.advance(.1);
      assert.ok(game.aligned);
      assert.equal(game.tooLate, late);
      assert.match(game.hint, late ? /Sunrise/ : /Hold/);
      game.advance(10);
      assert.equal(game.phase, late ? 'dawn' : 'won');
    }
  }
});

test('the moon requires actual hand contact and a late steal still loses at dawn', () => {
  const game = new Lakon(0, figure);
  while (!game.moon) {
    Object.assign(game.lamp, game.target);
    game.advance(6);
  }
  game.advance(10);
  assert.equal(game.moon, true);
  assert.equal(game.carrying, false);
  Object.assign(game.lamp, game.target);
  game.advance(.01);
  assert.equal(game.carrying, true);
  Object.assign(game.lamp, game.target);
  game.advance(6);
  assert.equal(game.phase, 'dawn');
  assert.equal(game.beat, game.sunrise);
});
