import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, orbits, clearance, distance, RUNS, LOCK, SPEED } from '../public/src/features/eclipse/flight.js';
import { frame } from '../public/src/features/eclipse/chart.js';

test('the edge of each moving umbra is a solar tangent, not the penumbra or the planet', () => {
  for (const [level, run] of RUNS.entries()) {
    for (const t of [0, 7, run.window / 2, run.window]) {
      for (const b of orbits(level, t)) {
        const point = (depth, side) => ({
          x: b.x + depth * b.sin + side * b.cos,
          y: b.y + depth * b.cos - side * b.sin,
        });
        const depth = b.r + 50;
        const width = b.base - depth * b.slope;
        assert.ok(clearance(b, b) < 0);
        assert.ok(clearance(b, point(-depth, 0)) < 0);
        assert.ok(clearance(b, point(b.base / b.slope + 1, 0)) < 0);
        for (const sign of [-1, 1]) {
          assert.ok(clearance(b, point(depth, sign * (width - .1))) > 0);
          assert.ok(clearance(b, point(depth, sign * (width + .1))) < 0);
        }
      }
    }
  }
});

test('exactly five consecutive seconds in the open intercepts the ship, even on long frames', () => {
  const f = new Flight();
  assert.deepEqual(f.advance(1.6, { x: 1 }), ['scan']);
  const left = LOCK - f.exposed;
  assert.equal(LOCK, 5);
  assert.deepEqual(f.advance(left - .001, { brake: true }), []);
  assert.equal(f.result, null);
  assert.deepEqual(f.advance(.001), ['caught']);
  assert.equal(f.exposed, LOCK);
  const end = f.time;
  assert.deepEqual(f.advance(14), []);
  assert.equal(f.time, end);
  assert.equal(new Flight().exposed, 0);
});

test('returning to Earth breaks a scan; the next dash starts with a full allowance', () => {
  const f = new Flight();
  f.advance(1.6, { x: 1 });
  f.advance(2, { brake: true });
  assert.ok(f.exposed > 3);
  f.plot(f.bodies[0].aim);
  assert.deepEqual(f.advance(1.9), ['hide']);
  assert.equal(f.exposed, 0);
  assert.equal(f.breaks, 1);
  assert.deepEqual(f.advance(1.5, { x: 1 }), ['scan']);
  assert.ok(f.exposed > 0 && f.exposed < 1.5);
  assert.deepEqual(f.advance(3.45, { brake: true }), []);
});

test('diagonal thrust has no speed bonus; braking and manual steering override a plotted course', () => {
  const f = new Flight();
  f.plot(f.bodies[1].aim);
  f.advance(.62, { x: 1, y: 1 });
  assert.equal(f.target, null);
  assert.ok(Math.hypot(f.ship.vx, f.ship.vy) <= SPEED);
  const vx = f.ship.vx;
  f.advance(.1);
  assert.ok(f.ship.vx > vx / 2 && f.ship.vx < vx);
  f.plot(f.bodies[1].aim);
  f.advance(.2, { brake: true });
  assert.equal(f.target, null);
  assert.ok(Math.hypot(f.ship.vx, f.ship.vy) < 1);
});

test('flight past the Moon in one long frame sees the shadow but cannot skip the asteroid belt', () => {
  const f = new Flight();
  const events = f.advance(30, { x: 1 });
  assert.ok(events.includes('hide'));
  assert.ok(f.visited.has('Moon'));
  assert.equal(f.result, 'caught');
});

test('all three alignments are winnable by leading each moving shadow and the drop zone', () => {
  for (const level of RUNS.keys()) {
    for (const fps of [15, 30, 60, 120]) {
      const f = new Flight(level);
      const events = [];
      for (let i = 1; i < f.bodies.length; i++) {
        f.plot(orbits(level, f.time + 3.6)[i].aim);
        for (let frame = 0; frame < 4.1 * fps && !f.result; frame++) {
          events.push(...f.advance(1 / fps));
        }
      }
      assert.equal(f.result, 'delivered');
      assert.deepEqual([...f.visited], f.bodies.map(b => b.name));
      assert.ok(f.worst > 2 && f.worst < LOCK);
      assert.equal(events.at(-1), 'delivered');
      assert.equal(f.shadow, f.mars);
      assert.ok(distance(f.ship, f.mars.dock) <= f.mars.dock.radius);
    }
  }
});

test('the dock sweeps across Mars’s shadow; waiting under Earth misses the orbital deadline', () => {
  for (const [level, run] of RUNS.entries()) {
    const f = new Flight(level);
    const start = f.mars.dock;
    f.advance(run.window / 2);
    assert.ok(distance(start, f.mars.dock) > 5);
    assert.ok(clearance(f.mars, f.mars.dock) > f.mars.dock.radius);
    assert.deepEqual(f.advance(run.window), ['missed']);
    assert.ok(Math.abs(clearance(f.mars, f.mars.dock)) < 1e-8);
    assert.equal(f.time, run.window);
    assert.equal(f.worst, 0);
  }
});

test('portrait and landscape input invert the moving camera, including the turn at Mars', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [768, 1024]]) {
    const bodies = orbits(0, 22);
    for (const [i, b] of bodies.entries()) {
      const v = frame(w, h, b.aim);
      const target = (bodies[i + 1] || b).aim;
      const { x, y } = v.screen(target);
      assert.ok(x > 0 && x < w && y > 0 && y < h);
      assert.ok(distance(v.point(x, y), target) < 1e-6);
    }
  }
});

test('portrait labels stay above the launch hint and clear of the window and route rail', () => {
  const f = new Flight();
  for (const [w, h] of [[360, 640], [393, 852], [768, 1024]]) {
    const v = frame(w, h, f.ship);
    assert.ok(v.planetLabel(f.bodies[0]));
    assert.ok(v.planetLabel(f.bodies[1]));
    for (let x = f.ship.x; x < 3200; x += 20) {
      const camera = frame(w, h, { x, y: 300 });
      for (const b of f.bodies) {
        const anchor = camera.planetLabel(b);
        if (!anchor) continue;
        const p = camera.screen(anchor);
        assert.ok(p.y > 105 && p.y < h - 130);
      }
    }
  }
});
