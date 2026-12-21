import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Journey, routes, ground, pad, contact, beyond, pose,
} from '../public/src/features/parkour/journey.js';

function start(mode = 0) {
  const run = new Journey(routes[mode]);
  run.start();
  return run;
}

function approach(run, remaining = 302) {
  run.advance((run.approaching - remaining) / run.route.speed);
}

test('day needs five landings and sunset needs two, with no score in the air', () => {
  for (const [mode, goal] of [[0, 5], [1, 2]]) {
    for (const remaining of [379, 302, 225]) {
      const run = start(mode);
      for (let i = 0; i < goal; i++) {
        const target = run.house;
        approach(run, remaining);
        assert.ok(run.cue);
        run.press();
        const flight = run.air;
        run.advance(flight.duration - .025);
        run.press();
        assert.equal(run.air, flight);
        assert.equal(run.score, i);
        assert.ok(beyond(pose(run).tips, target, run.distance));
        run.advance(.03);
        assert.equal(run.score, i + 1);
        assert.equal(run.phase, i + 1 === goal ? 'won' : 'running');
      }
      run.advance(30);
      assert.equal(run.score, goal);
    }
  }
});

test('clearance requires the trailing edge of each fingertip to be past the whole house', () => {
  const house = routes[0].houses[0];
  const edge = house.center + house.width / 2;
  const clear = { x: edge + pad + .1 };
  const clipped = { x: edge + pad - .1 };
  assert.ok(!beyond([clear, clipped], house, 0));
  assert.ok(!beyond([clipped, clear], house, 0));
  assert.ok(beyond([clipped, clear], house, 1));
  for (const obstacle of routes.flatMap(route => route.houses)) {
    const x = obstacle.center, roof = ground - .99 * obstacle.height;
    assert.equal(contact({ x, y: roof - pad - 1 }, obstacle, 0), null);
    assert.equal(contact({ x, y: roof - pad + 1 }, obstacle, 0), 'roof');
    assert.equal(contact({ x, y: ground - pad }, obstacle, 0), 'wall');
  }
});

test('roof or wall contact wipes the streak even across a skipped frame; retry starts clean', () => {
  for (const hit of ['roof', 'wall']) {
    const run = start();
    approach(run);
    run.press();
    run.advance(run.air.duration + .02);
    assert.equal(run.score, 1);
    if (hit === 'roof') {
      approach(run, 510);
      run.press();
    }
    run.advance(5);
    assert.equal(run.phase, 'miss');
    assert.equal(run.impact.hit, hit);
    assert.equal(run.impact.cleared, 1);
    assert.equal(run.score, 0);
    const retry = start();
    assert.equal(retry.score, 0);
    assert.equal(retry.air, null);
    assert.equal(retry.distance, 0);
    assert.equal(retry.impact, undefined);
  }
});

test('moon requires charging and releasing, not tapping or holding through the cue', () => {
  for (const variant of ['tap', 'hold', 'early', 'release']) {
    const run = start(2);
    if (variant !== 'tap') run.press();
    approach(run, variant === 'early' ? 515 : 302);
    if (variant === 'tap') run.press();
    assert.equal(run.cue, variant === 'hold' || variant === 'release');
    if (variant !== 'hold') run.release();
    run.advance(5);
    assert.equal(run.phase, variant === 'release' ? 'won' : 'miss');
    assert.equal(run.score, variant === 'release' ? 1 : 0);
  }
});

test('the moon cue only prompts a held, fully charged jump that clears the roof', () => {
  const late = start(2);
  approach(late, 302 + .45 * late.route.speed);
  late.press();
  late.advance(.45);
  assert.equal(late.cue, false);
  late.release();
  late.advance(3);
  assert.equal(late.impact.hit, 'roof');

  for (const remaining of [379, 302, 225]) {
    const run = start(2);
    run.press();
    approach(run, remaining);
    assert.ok(run.cue);
    run.release();
    run.advance(3);
    assert.equal(run.phase, 'won');
  }
});

test('pausing freezes the run, preserves charge and ignores release until resumed', () => {
  const run = start(2);
  run.press();
  run.advance(.48);
  const { distance, power, time } = run;
  run.pause();
  run.advance(8);
  run.release();
  assert.deepEqual([run.distance, run.power, run.time], [distance, power, time]);
  assert.equal(run.air, null);
  run.start();
  run.advance(.06);
  run.release();
  assert.equal(run.air, null);
  assert.equal(run.power, power);
  run.press();
  approach(run);
  run.release();
  run.advance(3);
  assert.equal(run.phase, 'won');
});
