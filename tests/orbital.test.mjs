import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, PANELS, WELDS, TERMINUS, TRAIN_LENGTH, elevation } from '../public/src/features/orbital/crossing.js';

function advance(run, until, fps = 120) {
  for (let n = 0; n < 60 * fps; n++) {
    if (until()) return;
    run.step(1 / fps);
  }
  assert.fail('Did not reach requested state: ' + run.phase);
}

test('both moons move, stretching and reshaping the bridge', () => {
  const run = new Crossing();
  const start = run.moons;
  advance(run, () => run.time >= 1);
  for (const key of ['frost', 'ember', 'stretch']) assert.notDeepEqual(run.moons[key], start[key]);
  const grade = moons => elevation(moons, 6) - elevation(moons, 5);
  assert.notEqual(grade(run.moons), grade(start));
});

for (const express of [false, true]) {
  test((express ? 'express' : 'local') + ' recycles only cleared panels and stops at Cinder', () => {
    for (const fps of [30, 60, 120]) {
      const run = new Crossing(express);
      const speeds = [];
      for (let i = 0; i < WELDS; i++) {
        advance(run, () => run.phase === 'lift', fps);
        assert.ok(run.position - TRAIN_LENGTH >= i + 1);
        assert.equal(run.end - i, PANELS);
        run.weld();
        assert.equal(run.welds, i);
        advance(run, () => run.phase === 'aim' && Math.abs(run.fit.error) < .06, fps);
        speeds.push(run.speed);
        run.weld();
        if (run.phase === 'brake') assert.ok(run.speed <= speeds.at(-1));
        run.weld();
        assert.equal(run.welds, i + 1);
      }
      assert.ok(Math.max(...speeds) > 1.2 * Math.min(...speeds));
      assert.equal(run.perfect, WELDS);
      assert.equal(run.streak, WELDS);
      advance(run, () => run.phase === 'docked', fps);
      assert.equal(run.position, TERMINUS);
      assert.equal(run.speed, 0);
    }
  });
}

test('a mistimed weld stays broken until the wheels reach the joint', () => {
  const run = new Crossing();
  advance(run, () => run.phase === 'aim' && run.fit.aligned);
  run.weld();
  advance(run, () => run.phase === 'aim');
  assert.equal(run.fit.aligned, false);
  run.weld();
  assert.equal(run.phase, 'broken');
  assert.ok(run.position < run.end);
  run.weld();
  advance(run, () => run.phase === 'flight');
  assert.equal(run.position, PANELS + 1);
  assert.equal(run.reason, 'Misaligned rail');
});

test('inaction reaches the open void, and a retry starts with fresh steel', () => {
  const run = new Crossing();
  advance(run, () => run.phase === 'flight');
  assert.equal(run.reason, 'Missing rail');
  assert.equal(run.position, PANELS);
  run.weld();
  assert.equal(run.phase, 'flight');
  const retry = new Crossing();
  assert.equal(retry.phase, 'lift');
  assert.equal(retry.reason, undefined);
  assert.ok(retry.position < retry.end);
});
