import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, dockRadius, start } from '../public/src/features/cursor/courses.js';
import { Bench } from '../public/src/features/cursor/game.js';
import { Steering } from '../public/src/features/cursor/controls.js';
import { TAU, arrow, distance, inSweep, linearHit, mineAt, nearest, orbitalHit, slice,
  starAt } from '../public/src/features/cursor/geometry.js';

const point = (x, y) => ({ x, y });
const pin = (x, y, r) => ({ x, y, r, speed: 0, phase: 0, orbit: 0 });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} ≠ ${b}`);

test('steering follows the typed layout and releases the physical key even if the key changes', () => {
  const steering = new Steering();
  assert.ok(!steering.press({ key: 'z', code: 'KeyW' }));
  assert.ok(steering.press({ key: 'w', code: 'KeyZ' }));
  assert.deepEqual(steering.delta(1), point(0, -314));
  steering.press({ key: 'Shift', code: 'ShiftLeft' });
  steering.press({ key: 'D', code: 'KeyD' });
  const delta = steering.delta(1);
  near(delta.x, -delta.y);
  near(Math.hypot(delta.x, delta.y), 78);
  steering.release({ key: 'Z', code: 'KeyZ' });
  assert.deepEqual(steering.delta(1), point(78, 0));
  steering.release({ key: 'd', code: 'KeyD' });
  assert.equal(steering.delta(1), null);
  steering.press({ key: 'ArrowLeft' });
  steering.release({ key: 'ArrowLeft' });
  assert.equal(steering.delta(1), null);
});

test('overlapping key bindings release independently without doubling speed', () => {
  const steering = new Steering();
  steering.press({ key: 'ArrowUp', code: 'ArrowUp' });
  steering.press({ key: 'w', code: 'KeyW' });
  const expected = steering.delta(1);
  steering.release({ key: 'w', code: 'KeyW' });
  assert.deepEqual(steering.delta(1), expected);
  steering.press({ key: 's', code: 'KeyS' });
  assert.equal(steering.delta(1), null);
});

const square = [point(0, 0), point(10, 0), point(10, 10), point(0, 10)];

test('continuous edge, vertex, inside and grazing tests distinguish a subpixel miss', () => {
  near(linearHit(square, point(-21, 9), 1000, 0, 1), .02);
  near(linearHit(square, point(110, 11), -300, 0, 1), 1 / 3);
  assert.equal(linearHit(square, point(110, 11.001), -300, 0, 1), Infinity);
  assert.equal(linearHit(square, point(4, 5), 0, 0, 1), 0);
  near(nearest(square, point(14, 13)).distance, 5);
  assert.ok(nearest(arrow(point(0, 0), 6), point(39, 115)).distance > 7);
});

test('an orbit tangent to the middle of an edge is lethal in either direction, even across a full revolution', () => {
  for (const speed of [1, -1]) {
    const rotor = { x: 5, y: 31, r: 1, orbit: 20, phase: Math.PI / 2, speed };
    near(orbitalHit(square, rotor, 0, TAU), Math.PI);
    near(orbitalHit(square, rotor, 2, 2), Math.PI - 2);
    assert.equal(orbitalHit(square, rotor, 0, 3), Infinity);
    assert.equal(inSweep(square, rotor), true);
    rotor.y += .001;
    assert.equal(orbitalHit(square, rotor, 0, TAU), Infinity);
    assert.equal(inSweep(square, rotor), false);
  }
});

test('docking protects the whole starting arrow on all five layouts', () => {
  assert.equal(courses.length, 5);
  for (const c of courses) {
    const g = new Bench(c);
    assert.equal(c.stars.length, 7);
    g.advance(120);
    g.move(c.stars[0]);
    assert.equal(g.time, 0);
    assert.equal(g.tip, start);
    assert.equal(g.shed(), false);
    for (const m of c.mines) {
      assert.ok(!inSweep(g.body, { ...m, r: m.r + dockRadius }), c.name);
    }
  }
});

test('only the moving tip collects, in any order; one fast sample may hit multiple stars', () => {
  const stars = [[400, 328], [200, 328], [300, 328]].map(starAt);
  const g = new Bench({ stars, mines: [] });
  g.start();
  g.move(point(174, 328));
  assert.equal(g.stars.length, 0);
  assert.equal(nearest(g.body, point(192, 340)).distance, 0);
  assert.equal(nearest(stars[1].outline, point(192, 340)).distance, 0);
  const original = g.body;
  g.move(point(650, 328));
  assert.deepEqual(g.stars, [stars[1], stars[2], stars[0]]);
  assert.ok(distance(g.tip, g.body[3]) > 2 * distance(original[0], original[3]));
  assert.equal(g.phase, 'won');
});

test('a single large jump stops on the first silhouette contact, before a later star', () => {
  const mine = pin(355, 353, 6);
  const g = new Bench({ stars: [starAt([500, 328])], mines: [pin(450, 328, 20), mine] });
  g.start();
  g.move(point(825, 328));
  assert.equal(g.phase, 'lost');
  assert.equal(g.contact.mine, mine);
  near(distance(g.contact.point, mine), mine.r);
  assert.equal(g.stars.length, 0);
  assert.ok(g.tip.x < mine.x);
});

test('even the last star can cause an exact growth collision', () => {
  const star = starAt([300, 328]);
  const x = start.x + linearHit(star.outline, start, 300, 0, 0) * 300;
  const mine = pin(x + 26, 372, 5);
  const g = new Bench({ stars: [star], mines: [mine] });
  g.start();
  g.move(star);
  assert.equal(g.phase, 'lost');
  assert.ok(g.contact.growth);
  assert.equal(g.stars.length, 1);
  near(distance(g.contact.point, mine), mine.r);
});

test('a shed piece exactly fills the difference of the two silhouettes', () => {
  function area(poly) {
    return Math.abs(poly.reduce((sum, p, i) => {
      const q = poly.at(i - 1);
      return sum + p.x * q.y - p.y * q.x;
    }, 0)) / 2;
  }
  for (let mass = 1; mass <= 7; mass++) {
    near(area(slice(start, mass)) + area(arrow(start, 0)), area(arrow(start, mass)));
  }
});

test('a forgotten chunk explodes later while the arrow is home; undo restores the cut and clock', () => {
  const g = new Bench();
  g.start();
  g.advance(.5);
  g.move(g.course.stars[0]);
  const drop = point(129, 156);
  g.move(drop);
  assert.equal(g.risky, true);
  assert.ok(g.shed());
  assert.equal(g.mass, 0);
  assert.equal(g.shed(), false);
  g.move(start);
  g.advance(3);
  assert.equal(g.phase, 'running');
  assert.deepEqual(g.chunks[0].poly, slice(drop, 1));
  g.advance(12);
  assert.equal(g.phase, 'lost');
  assert.equal(g.contact.chunk, g.chunks[0]);
  near(distance(g.contact.point, mineAt(g.contact.mine, g.time)), g.contact.mine.r);
  assert.deepEqual(g.tip, start);
  g.undo();
  assert.equal(g.phase, 'ready');
  assert.equal(g.time, .5);
  assert.equal(g.mass, 1);
  assert.deepEqual(g.tip, drop);
  assert.equal(g.chunks.length, 0);
  g.undo();
  assert.equal(g.stars.length, 0);
  assert.equal(g.mass, 0);
});

// [star number or waypoint, frames at 60 Hz, wait in seconds, shed here].
// These are input paths, not special cases in the engine or an autoplay mode.
const routes = [
  [[1], [2,48,0,true], [3], [4,48,0,true], [5], [6,48,0,true], [7]],
  [[1,48,0,true], [2,48,0,true], [3,48,0,true], [4,48,0,true], [5,36,0,true], [6,36,0,true], [7,36]],
  [[1,48,0,true], [2,48,0,true], [3], [4], [5], [6,36,0,true], [7,24]],
  [[1,60,0,true], [2,48,.4,true], [3,48,.8,true], [4,48,0,true], [5,48,0,true], [6,48,0,true], [7]],
  [[1,48,.8,true], [2], [[205,445],48,0,true], [3,48,0,true], [[485,338]], [4,60,.8],
    [[741,460],24], [5,36], [6], [7]],
];
for (const [i, c] of courses.entries()) {
  test(`${c.name} has a timed seven-star route with room to spare`, () => {
    const g = new Bench({ ...c, mines: c.mines.map(m => ({ ...m, r: m.r + 10 })) });
    g.start();
    for (const [goal, frames = 48, wait = 0, shed] of routes[i]) {
      const { x, y } = g.tip;
      const target = Array.isArray(goal) ? point(...goal) : c.stars[goal - 1];
      g.advance(wait);
      for (let j = 1; j <= frames; j++) {
        g.advance(1 / 60);
        g.move(point(x + (target.x - x) * j / frames, y + (target.y - y) * j / frames));
      }
      if (shed) {
        assert.equal(g.risky, false);
        assert.ok(g.shed());
      }
    }
    assert.equal(g.phase, 'won');
    assert.equal(g.stars.length, 7);
  });
}
