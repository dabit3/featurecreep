import test from 'node:test';
import assert from 'node:assert/strict';
import { Rescue, SEW_TIME, distance, metres, onRoute } from '../public/src/features/spool/route.js';
import { Scene } from '../public/src/features/spool/scene.js';

function lead(run, time, choice) {
  assert.equal(run.mode, 'choose');
  assert.ok(run.time <= time);
  run.advance(time - run.time);
  const before = run.thread;
  const pin = run.options[choice];
  assert.ok(run.stitch(choice));
  assert.equal(run.thread, before - pin.cost);
  run.advance(SEW_TIME + .2);
  run.auto = true;
  while (run.mode !== 'choose' && !run.result) run.advance(.02);
}

test('the price follows the chasm; sewing spends the quote exactly once and snipping refunds it', () => {
  const run = new Rescue(0);
  const { thread } = run;
  const start = run.options[0].cost;
  run.advance(12);
  const [low, high] = run.options;
  assert.ok(start < low.cost && low.cost < high.cost);
  assert.ok(low.depth > high.depth);
  assert.equal(metres(thread), '11.2 m');
  assert.ok(!run.stitch(2));
  assert.ok(run.stitch(1));
  assert.ok(!run.stitch(0));
  assert.equal(run.spool, 1);
  run.advance(SEW_TIME / 2, 1);
  assert.equal(run.travel, run.floor);
  assert.equal(run.thread, thread - high.cost);
  assert.ok(run.thread / thread < run.spool && run.spool < 1);
  assert.ok(!run.snip());
  assert.deepEqual(run.advance(SEW_TIME / 2 + .01), ['cinch']);
  assert.equal(run.spool, run.thread / thread);
  assert.ok(run.snip());
  assert.ok(!run.snip());
  assert.equal(run.thread, thread);
  assert.equal(run.spool, 1);
  assert.equal(run.seams.length, 0);
  assert.ok(run.time > 12);
});

test('the stitch pulls the roof to the wall, takes strain, and bends the actual walking path', () => {
  const run = new Rescue(0);
  run.stitch(0);
  const loose = run.layout().links[0];
  run.advance(SEW_TIME + .01);
  const { links: [sewn], points } = run.layout();
  assert.ok(distance(sewn.a, sewn.b) < distance(loose.a, loose.b) / 2);
  assert.equal(sewn.a.y, sewn.b.y);
  const [, lip, corner] = points;
  assert.equal(onRoute(points, 28).angle, 0);
  assert.equal(onRoute(points, lip.s).angle, -Math.PI / 4);
  assert.equal(onRoute(points, lip.s + 55).angle, -Math.PI / 2);
  assert.equal(onRoute(points, corner.s + 45).angle, 0);
  run.advance(1.2, 1);
  assert.ok(run.travel > lip.s && run.travel < corner.s);
  assert.ok(run.walkers[1] > 0 && run.walkers[1] < run.travel);
  assert.ok(!run.snip());
  const tight = run.layout().links[0];
  assert.ok(distance(tight.a, tight.b) > distance(sewn.a, sewn.b));
  run.advance(1.4, -1);
  assert.equal(run.travel, run.floor);
  assert.ok(run.snip());
});

test('all three districts are solvable with one spool; everyone crosses before success', () => {
  const routes = [
    [[1, 0], [7, 0]],
    [[1, 1], [5.8, 0], [11.3, 0]],
    [[2.6, 0], [11, 1], [15.3, 0], [22, 0]],
  ];
  for (const [index, route] of routes.entries()) {
    const run = new Rescue(index);
    for (const [time, pin] of route) lead(run, time, pin);
    assert.equal(run.result, 'safe');
    assert.equal(run.saved, run.district.people);
    assert.ok(run.remaining > 0 && run.thread >= 0);
    assert.equal(run.thread + run.seams.reduce((sum, seam) => sum + seam.cost, 0), run.district.thread);
    const points = run.layout().points;
    assert.ok(run.walkers.every(s => s > points.at(-2).s));
    assert.deepEqual(run.advance(55), []);
    assert.equal(run.result, 'safe');
  }
});

test('a ledge can swing back into reach, but picking the long route can strand the town', () => {
  const run = new Rescue(1);
  lead(run, 1, 1);
  lead(run, 5.8, 0);
  run.advance(14.5 - run.time);
  assert.ok(run.options[0].cost > run.thread);
  assert.ok(!run.outOfThread());
  assert.ok(!run.stitch(0));
  lead(run, 17, 0);
  assert.equal(run.result, 'safe');

  const long = new Rescue(1);
  lead(long, 1, 0);
  lead(long, 5.8, 0);
  assert.equal(long.result, 'thread');
  assert.ok(long.remaining > 0);
  assert.ok(!long.stitch(0));
});

test('drift can interrupt a last-second evacuation; a new attempt is independent', () => {
  const run = new Rescue(0);
  lead(run, 1, 0);
  assert.ok(run.stitch(0));
  run.advance(run.remaining - 2);
  run.auto = true;
  run.advance(4);
  assert.equal(run.result, 'drift');
  assert.equal(run.remaining, 0);
  assert.ok(run.saved < run.district.people);
  const retry = new Rescue(run.index);
  assert.equal(retry.result, null);
  assert.equal(retry.saved, 0);
  assert.equal(retry.remaining, 50);
  assert.equal(retry.thread, retry.district.thread);
  assert.equal(retry.seams.length, 0);
});

test('narrow portrait frames the last villager and keeps both prices above the controls', () => {
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const scene = Object.assign(Object.create(Scene.prototype), { w, h, reduced: { matches: true } });
    const run = new Rescue(2);
    for (const [time, pin] of [[2.6, 0], [11, 1]]) {
      run.advance(time - run.time);
      const layout = run.layout();
      scene.focus(run, layout, onRoute(layout.points, run.travel), 0);
      if (!run.seams.length) assert.ok(scene.project(onRoute(layout.points, run.walkers.at(-1))).x > 10);
      for (const option of run.options) {
        const { x, y } = scene.project(option);
        assert.ok(x + 89 < w && y > 150 && y < h - 210);
      }
      lead(run, time, pin);
    }
  }
});
