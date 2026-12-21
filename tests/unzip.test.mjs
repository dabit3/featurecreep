import test from 'node:test';
import assert from 'node:assert/strict';
import { Voyage, moons, tab, tau } from '../public/src/features/unzip/voyage.js';

function fly(run, seconds, direction = 1) {
  run.steer(direction);
  run.step(seconds);
  run.steer(0);
}

function hook(index = 0) {
  const run = new Voyage(index);
  fly(run, 1.1);
  assert.equal(run.phase, 'tow');
  assert.equal(run.turn, 0);
  assert.equal(run.angle, tab);
  return run;
}

test('release on the pull to hook it; a missed approach can reverse and retry', () => {
  const run = new Voyage();
  run.launch();
  fly(run, .28);
  assert.equal(run.phase, 'approach');
  fly(run, 1.55);
  assert.equal(run.phase, 'approach');
  assert.ok(run.missed);
  run.steer(-1);
  for (let i = 0; i < 120 && !run.aligned; i++) run.step(1 / 60);
  assert.ok(run.aligned);
  assert.equal(run.phase, 'approach');
  run.steer(0);
  assert.equal(run.phase, 'tow');
  assert.equal(run.water, 100);
});

test('one orbit opens a full seam, accelerating the spill; rewinding cannot recover water', () => {
  const run = hook();
  run.steer(1);
  run.step(2.7);
  const partial = run.turn;
  const firstLoss = 100 - run.water;
  assert.ok(partial > .45 && partial < .51);
  run.step(2.74);
  assert.ok(Math.abs(1 - run.turn) < .015);
  assert.ok(Math.abs(tab - run.angle - tau) < .1);
  assert.ok(run.clear);
  assert.ok(100 - run.water > firstLoss * 3);
  const before = run.water;
  fly(run, 2, -1);
  assert.ok(run.turn < .82);
  assert.ok(!run.clear);
  assert.ok(run.water < before);
  fly(run, 10, -1);
  const shut = run.water;
  assert.equal(run.turn, 0);
  run.step(10);
  assert.equal(run.water, shut);
});

test('a short opening catches the mast, but the player can finish unzipping under sail', () => {
  const snag = hook();
  fly(snag, 4.1);
  snag.launch();
  snag.step(snag.sailingTime);
  assert.equal(snag.phase, 'snagged');
  const saved = hook();
  fly(saved, 4.1);
  saved.launch();
  fly(saved, .65);
  saved.step(2);
  assert.equal(saved.phase, 'escaped');
});

test('a wide opening strands the boat, including when the remaining crossing costs too much', () => {
  const run = hook();
  run.steer(1);
  for (let i = 0; i < 500 && run.afloat; i++) run.step(1 / 60);
  assert.equal(run.phase, 'tow');
  assert.ok(run.gap > run.moon.mast && run.turn > run.limit);
  assert.ok(!run.clear);
  assert.ok(run.water >= run.moon.reserve);
  run.launch();
  run.step(3);
  assert.equal(run.phase, 'drained');
  const open = hook();
  fly(open, 8);
  assert.equal(open.phase, 'drained');
});

test('releasing at the top of the safe band brakes on that tooth before sailing', () => {
  for (const index of moons.keys()) {
    const run = hook(index);
    run.steer(1);
    for (let i = 0; i < 900 && run.limit - run.turn > .005; i++) run.step(1 / 120);
    assert.ok(run.clear);
    const gap = run.gap;
    run.steer(0);
    run.step(.1);
    assert.equal(run.gap, gap);
    run.launch();
    run.step(3);
    assert.equal(run.phase, 'escaped');
  }
});

test('pausing brakes the tug and freezes the spill and crossing', () => {
  const run = hook();
  fly(run, 4.8);
  run.launch();
  run.step(.2);
  run.steer(1);
  run.pause(true);
  const state = { ...run };
  run.steer(-1);
  run.step(10);
  assert.deepEqual({ ...run }, state);
  run.pause(false);
  assert.equal(run.drive, 0);
  run.step(2);
  assert.equal(run.phase, 'escaped');
});

test('each successive vessel can pass through its tighter safe band at different frame rates', () => {
  let previous = Infinity;
  for (const [index, moon] of moons.entries()) {
    const band = new Voyage(index).limit - moon.mast / moon.gain;
    assert.ok(band > 0 && band < previous);
    previous = band;
    for (const hz of [20, 60, 120]) {
      const run = hook(index);
      run.steer(1);
      for (let i = 0; i < 7 * hz && !run.clear; i++) run.step(1 / hz);
      assert.ok(run.clear);
      run.step(.15);
      run.steer(0);
      run.step(.4);
      assert.ok(run.turn <= run.limit);
      run.launch();
      run.step(3);
      assert.equal(run.phase, 'escaped');
      assert.ok(run.water >= moon.reserve);
      const retry = new Voyage(index);
      assert.equal(retry.phase, 'approach');
      assert.equal(retry.water, 100);
    }
  }
});
