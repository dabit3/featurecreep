import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAR, Flight, START, TARGET, WORLDS } from '../public/src/features/burrito/flight.js';

function hold(flight, thrust, lift, seconds) {
  for (let i = 0; i < seconds * 120; i++) flight.step(1 / 120, thrust, lift);
}

test('waiting for input keeps the lunch frozen; a dive changes pitch before height', () => {
  const f = new Flight();
  hold(f, 0, 0, 20);
  assert.equal(f.phase, 'ready');
  assert.equal(f.distance, 0);
  assert.equal(f.core, START);
  hold(f, 0, -1, .5);
  assert.ok(f.pitch < 0 && f.altitude < 80);
  assert.ok(f.crust > f.core && f.core < 0);
  hold(f, 0, 0, 1);
  assert.ok(Math.abs(f.pitch) < .01);
});

test('the projected band tracks speed cubed and local atmospheric depth', () => {
  const f = new Flight();
  f.altitude = f.band();
  assert.equal(f.heat, 1);
  assert.ok(f.inBand);
  f.speed *= 1.5;
  assert.ok(Math.abs(f.heat - 1.5 ** 3) < 1e-10);
  assert.ok(!f.inBand);
  f.altitude = f.band();
  assert.equal(f.heat, 1);
  f.altitude -= 5;
  assert.ok(f.heat > 1);
});

test('braking out of orbit and passing too high both leave ice in the middle', () => {
  for (const [thrust, pitch] of [[-1, 0], [0, 1]]) {
    const f = new Flight();
    hold(f, thrust, pitch, 30);
    assert.equal(f.phase, 'cold');
    assert.ok(f.core < 0);
    assert.equal(f.remaining > 0, thrust === -1);
  }
});

test('full thrust or a steep plunge scorches the tortilla before the center is hot', () => {
  for (const [thrust, pitch] of [[1, 0], [0, -1]]) {
    const f = new Flight();
    hold(f, thrust, pitch, 8);
    assert.equal(f.phase, 'burnt');
    assert.ok(f.crust >= CHAR && f.core < TARGET);
    const time = f.time;
    hold(f, -1, 1, 1);
    assert.equal(f.time, time);
    assert.deepEqual(new Flight(f.level), new Flight());
  }
});

test('following the gold band cooks a golden 65°C burrito on every planet', () => {
  for (const level of WORLDS.keys()) {
    const f = new Flight(level);
    for (let i = 0; i < 200; i++) {
      const dy = f.band() - f.altitude;
      hold(f, f.speed < 7.5 ? 1 : f.speed > 8.2 ? -1 : 0, Math.abs(dy) > 1 ? Math.sign(dy) : 0, .125);
    }
    assert.equal(f.phase, 'served', f.world.name);
    assert.equal(f.core, TARGET);
    assert.ok(f.accuracy > 80 && f.remaining > 0);
    assert.equal(f.toast, 1);
    assert.ok(f.crust < CHAR);
  }
});
