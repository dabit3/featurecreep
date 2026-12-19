import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, GATE_X, MOON_X, mix, nights, STEP, wakePose } from '../public/src/features/moon/flight.js';
import { bearing, layout, wakeCamera } from '../public/src/features/moon/scene.js';
import { mergeScores } from '../public/src/features/moon/index.js';

test('saving a replay preserves the best stars and unlocked nights across tabs', () => {
  assert.deepEqual(mergeScores([1], [3, 2, 0]), [3, 2, 0]);
  assert.deepEqual(mergeScores([3, 2, 0], [1, 3]), [3, 3, 0]);
  for (const invalid of [null, {}, [4], [null], Array(8).fill(2)]) {
    assert.deepEqual(mergeScores([2], invalid), [2]);
  }
});

function run(flight, seconds, burn = false) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) flight.step(burn);
}

test('every night has a three-star coast with room for human timing', () => {
  const bearings = [29, -30, 38, -20, 13, -37, 34];
  for (const [index, night] of nights.entries()) {
    for (const offset of [-0.14, 0, 0.14]) {
      const flight = new Flight(night);
      flight.aim(bearings[index]);
      assert.equal(flight.predict().result, 'gate', night.name);
      run(flight, night.preview + offset, true);
      const { result, end } = flight.predict();
      assert.equal(result, 'gate', night.name);
      run(flight, 8);
      assert.deepEqual(flight.ship, end);
      assert.equal(flight.phase, 'won');
      assert.equal(flight.collected.size, 3);
      assert.equal(flight.ship.noise, 0);
      assert.ok(flight.peak > 0 && flight.peak < 1);
    }
  }
});

test('holding thrust wakes the Moon on every starting line; releasing lets noise decay', () => {
  for (const night of nights) {
    const flight = new Flight(night);
    run(flight, 0.8, true);
    const noisy = flight.ship.noise;
    run(flight, 0.1);
    assert.ok(flight.ship.noise < noisy);
    run(flight, 2.3, true);
    assert.equal(flight.result, 'noise', night.name);
    assert.equal(flight.phase, 'wake');
    assert.equal(flight.thrust, false);
    run(flight, 4, true);
    assert.equal(flight.phase, 'retry');
  }
});

test('the Moon covers the gate, blinks exactly once and rolls back asleep', () => {
  const poses = Array.from({ length: 427 }, (_, i) => wakePose(i * STEP));
  assert.equal(poses.filter(({ frame }, i) => frame === 5 && poses[i - 1].frame !== 5).length, 1);
  for (const { frame, roll } of poses) if (frame >= 4) assert.equal(roll, 1);
  assert.deepEqual(poses.at(-1), { roll: 0, angle: 0, frame: -1 });
});

test('waiting is safe; impact wakes the Moon but a wide miss does not', () => {
  const flight = new Flight(nights[0]);
  run(flight, 15);
  assert.equal(flight.ship.time, 0);
  flight.aim(0);
  run(flight, 1.5, true);
  run(flight, 2);
  assert.equal(flight.result, 'bump');
  assert.equal(flight.phase, 'wake');
  const wide = new Flight(nights[0]);
  wide.aim(135);
  assert.equal(wide.angle, 60);
  run(wide, 1.8, true);
  run(wide, 5);
  assert.equal(wide.result, 'miss');
  assert.equal(wide.phase, 'retry');
});

test('the portrait camera keeps the wake glow in frame and stays fixed for reduced motion', () => {
  const view = layout(390, 590);
  for (const night of nights) {
    const flight = new Flight(night);
    const resting = wakeCamera(flight, true);
    for (let tick = 0; !flight.result && tick < 4 / STEP; tick++) flight.step(true);
    assert.equal(flight.phase, 'wake');
    while (flight.phase === 'wake') {
      const x = mix(MOON_X, GATE_X, wakePose(flight.elapsed).roll);
      const camera = wakeCamera(flight, false);
      const extent = Math.abs(x - camera.x) + night.radius * 1.46;
      assert.ok(extent * view.scale * camera.zoom < view.h / 2, night.name);
      assert.deepEqual(wakeCamera(flight, true), resting);
      flight.step(false);
    }
  }
});

test('touch and desktop agree on a bearing; release banks into the coast without changing the next burn', () => {
  const flight = new Flight(nights[0]);
  const center = wakeCamera(flight, false).x;
  const desktop = layout(996, 478);
  const phone = layout(239, 498);
  const offset = center - 200;
  assert.equal(bearing(desktop, flight.ship, 498 - offset, 239 - 175), 45);
  assert.equal(bearing(phone, flight.ship, 119.5 - 87.5, 249 + offset / 2), 45);
  run(flight, 1.7, true);
  run(flight, 1.8);
  assert.ok(flight.heading < 0);
  assert.equal(flight.angle, 29);
  flight.aim(30);
  run(flight, 0.1);
  assert.equal(flight.heading, 30);
  assert.equal(flight.launchAngle, 29);
});
