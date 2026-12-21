import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, limit, project, sites } from '../public/src/features/peekaboo/flight.js';
import { mirrors } from '../public/src/features/peekaboo/optics.js';

const desktop = [1440, 900];
const portrait = [390, 844];
const landscape = [844, 390];

for (const size of [desktop, portrait, landscape]) {
  const [w, h] = size;
  test(size.join('×') + ': the planet, pad and mirrors have distinct sight lines', () => {
    const f = new Flight();
    for (const altitude of [72, 41, 5]) {
      f.altitude = altitude;
      if (altitude < 60) f.x = 0;
      const { globeX, globeY, padX, padY, radius } = project(f, w, h);
      f.gaze(globeX, globeY - Math.min(radius * .5, Math.min(w, h) * .19), w, h);
      assert.equal(f.hidden, 'planet');
      f.gaze(padX, padY, w, h);
      assert.equal(f.hidden, 'pad');
      f.gaze(.04 * w, .08 * h, w, h);
      assert.equal(f.hidden, '');
      for (const { x, y, side } of mirrors(w, h, false)) {
        assert.ok(x > 0 && x < w && y > 0 && y < h);
        f.gaze(x, y, w, h, side);
        assert.equal(f.hidden, '');
        assert.equal(f.eye.mirror, side);
      }
    }
  });
}

test('orbit is safe while reading or looking straight at the planet', () => {
  const f = new Flight();
  f.advance(8, 1, true, ...desktop);
  assert.equal(f.phase, 'orbit');
  assert.equal(f.elapsed, 0);
  f.gaze(100, 250, ...desktop, -1);
  f.advance(2, 0, false, ...desktop);
  assert.equal(f.phase, 'orbit');
  f.advance(.2, 1, false, ...desktop);
  assert.equal(f.phase, 'flight');
  assert.ok(f.bank > 0 && f.vx > 0);
});

function descend({ steerFor = 2.15, brake = true, fps = 60, gaze } = {}) {
  const f = new Flight();
  f.gaze(1100, 415, ...desktop, 1);
  for (let i = 0; i < fps * 36 && f.active; i++) {
    if (gaze && f.altitude < 4) {
      const { padX, padY, globeX } = project(f, ...desktop);
      if (gaze === 'pad') f.gaze(padX, padY, ...desktop);
      else f.gaze(globeX, .35 * desktop[1], ...desktop);
    }
    f.advance(1 / fps, Number(i / fps < steerFor), brake && f.elapsed > 8, ...desktop);
  }
  return f;
}

test('a real approach coasts, brakes and touches down at a consistent rate', () => {
  const runs = [20, 60, 120].map(fps => descend({ fps }));
  for (const f of runs) {
    assert.equal(f.phase, 'landed');
    assert.equal(f.altitude, 0);
    assert.ok(f.fuel > 0 && f.fuel < f.site.fuel);
    assert.ok(f.aligned && f.steady && f.sink <= limit.sink);
    assert.ok(Math.abs(f.x - runs[0].x) < .001);
    assert.ok(Math.abs(f.elapsed - runs[0].elapsed) < .23);
  }
});

test('overspeed, missing the mark and losing either surface are distinct failures', () => {
  assert.equal(descend({ brake: false }).phase, 'crashed');
  assert.equal(descend({ steerFor: .15 }).phase, 'missed');
  for (const gaze of ['pad', 'planet']) {
    const f = descend({ gaze });
    assert.equal(f.phase, 'vanished');
    assert.equal(f.hidden, gaze);
    assert.ok(f.aligned && f.steady && f.sink <= limit.sink);
    f.gaze(0, 0, ...desktop);
    f.advance(2, 1, true, ...desktop);
    assert.equal(f.hidden, gaze);
    assert.equal(f.phase, 'vanished');
  }
});

test('burning from orbit depletes the tank, then gravity takes over', () => {
  const f = new Flight();
  f.gaze(100, 250, ...desktop, -1);
  f.advance(7, 0, true, ...desktop);
  const slow = f.sink;
  f.advance(3, 0, true, ...desktop);
  assert.equal(f.fuel, 0);
  assert.equal(f.burning, false);
  assert.ok(f.sink > slow);
});

test('wind and moving-pad approaches can be flown by correcting in short taps', () => {
  for (const level of sites.keys()) {
    const f = new Flight(level);
    f.gaze(20, 20, ...portrait);
    let braking = false;
    for (let i = 0; f.active && i < 110; i++) {
      const aim = f.offset + .42 * f.drift;
      const steer = Math.abs(aim) < 1.45 ? 0 : -Math.sign(aim);
      if (f.brakeNow) braking = true;
      f.advance(.2, steer, braking, ...portrait);
    }
    assert.equal(f.phase, 'landed', f.site.name);
  }
});
