import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAT, DELAY, HEIGHT, HZ, WARNING, WIDTH, distance, newRun, poseAt, step,
} from '../public/src/features/behind/chase.js';
import { projection } from '../public/src/features/behind/projection.js';

const stop = { x: 0, y: 0 };
const right = { x: 1, y: 0 };
const left = { x: -1, y: 0 };
const down = { x: 0, y: 1 };
const up = { x: 0, y: -1 };

function emptyCourt() {
  const run = newRun(() => 0.5);
  run.dolls.length = 0;
  run.nextDoll = Infinity;
  return run;
}

function travel(run, input, ticks) {
  for (let i = 0; i < ticks; i++) step(run, input);
}

test('the shadow replays poses exactly five seconds later, through stops, turns and buffer wraps', () => {
  const run = emptyCourt();
  const recorded = [{ ...run.cat }];
  const route = [right, down, left, left, up, up, right, right, down, left];
  assert.equal(DELAY, 5 * HZ);
  const events = [];
  for (let i = 0; i < 15 * HZ; i++) {
    const key = route[Math.floor(i / HZ) % route.length];
    step(run, i % HZ < 6 ? stop : key, kind => {
      if (kind === 'awaken') events.push(run.tick);
    });
    recorded.push({ ...run.cat });
    assert.equal(run.lost, null);
    assert.deepEqual(run.shadow, recorded[run.tick - DELAY] ?? null);
    assert.equal(poseAt(run, run.tick - DELAY - 1), null);
  }
  assert.deepEqual(events, [DELAY]);
  assert.equal(run.poses.length, DELAY + 1);
  assert.ok(run.marks.length > 0 && run.marks.every(mark => run.tick - mark.tick < DELAY));
});

test('a stationary cat is caught, and a moving cat cannot run through its double', () => {
  for (const [action, reason] of [[stop, 'caught'], [left, 'crossed']]) {
    const run = emptyCourt();
    travel(run, right, HZ);
    travel(run, stop, DELAY - HZ);
    assert.equal(run.lost, null);
    travel(run, action, HZ);
    assert.equal(run.lost, reason);
    const end = run.tick;
    assert.ok(end > DELAY && end < DELAY + HZ);
    travel(run, down, HZ);
    assert.equal(run.tick, end);
  }
  const run = emptyCourt();
  travel(run, right, HZ);
  travel(run, left, HZ);
  travel(run, stop, DELAY - 2 * HZ - 1);
  assert.equal(run.lost, null);
  step(run, stop);
  assert.equal(run.lost, 'caught');
});

test('the enclosed court resolves glancing doll impacts before recording each pose', () => {
  const run = emptyCourt();
  const doll = { x: 10, y: 5.35, r: 0.72, lands: -HZ, solid: true, hit: -HZ };
  run.dolls.push(doll);
  let bumps = 0;
  const poses = [];
  for (let tick = 0; tick < 2 * HZ; tick++) {
    step(run, right, kind => { if (kind === 'bump') bumps++; });
    assert.ok(distance(run.cat, doll) >= CAT + doll.r - 1e-9);
    poses.push({ ...run.cat });
  }
  assert.ok(bumps);
  assert.ok(run.cat.y < 5);
  assert.equal(run.cat.x, WIDTH - CAT);
  run.dolls.length = 0;
  travel(run, down, 2 * HZ);
  assert.equal(run.cat.y, HEIGHT - CAT);
  travel(run, left, HZ);
  for (const pose of poses) {
    step(run, left);
    assert.deepEqual(run.shadow, pose);
  }
  travel(run, left, HZ);
  assert.equal(run.cat.x, CAT);
  travel(run, up, 3 * HZ);
  assert.equal(run.cat.y, CAT);
});

test('first coin is accessible, scoring replaces it immediately at a fresh, clear spot', () => {
  let seed = 183;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spots = new Set();
  for (let i = 0; i < 100; i++) {
    const run = newRun(i === 0 ? () => 0.5 : random);
    const first = run.coin;
    assert.equal(run.dolls.length, 3);
    let count = 0;
    while (!run.score && run.tick < 3 * HZ) {
      step(run, { to: first }, (event, point) => {
        if (event !== 'coin') return;
        assert.equal(point, first);
        assert.equal(run.score, 1);
        assert.ok(distance(run.coin, run.cat) > 3.5);
        assert.ok(run.dolls.every(d => distance(d, run.coin) > d.r + 0.92));
        spots.add(run.coin.x);
        count++;
      });
    }
    assert.equal(count, 1);
    assert.ok(distance(first, run.coin) > 2.6);
  }
  assert.ok(spots.size > 90);
});

test('dolls warn before landing and never appear on a fresh track', () => {
  const run = newRun(() => 0.32);
  travel(run, right, 2 * HZ);
  const warning = run.dolls.find(d => !d.solid);
  assert.equal(warning.lands, run.tick + WARNING);
  assert.ok(distance(run.cat, warning) > 2.35);
  assert.ok(distance(run.coin, warning) > warning.r + 1.05);
  travel(run, stop, WARNING - 1);
  assert.equal(warning.solid, false);
  step(run, stop);
  assert.equal(warning.solid, true);
  const other = emptyCourt();
  const crossing = { x: 10, y: 5, r: 0.65, lands: WARNING, solid: false };
  other.dolls.push(crossing);
  travel(other, right, WARNING);
  assert.equal(other.dolls.length, 0);
  assert.ok(other.cat.x > 12);
});

test('keyboard, drag and tap correspond to the same court on both sides of a rotation', () => {
  for (const [width, height] of [[1280,720], [390,844], [1024,768], [320,568], [914,412], [768,1024]]) {
    const view = projection(width, height);
    const px = p => {
      const point = view.point(p);
      return [view.x + point.x * view.unit, view.y + point.y * view.unit];
    };
    const center = { x: 8, y: 5 };
    const [cx, cy] = px(center);
    for (const key of [up, down, left, right]) {
      const delta = view.keys(key.x, key.y);
      const world = { x: center.x + delta.x, y: center.y + delta.y };
      const [x, y] = px(world);
      assert.ok(distance(view.target(x, y), world) < 1e-10);
      assert.equal(Math.sign(x - cx), key.x);
      assert.equal(Math.sign(y - cy), key.y);
    }
    for (const p of [{ x: 0, y: 0 }, { x: WIDTH, y: HEIGHT }]) {
      const [x, y] = px(p);
      assert.ok(x >= 0 && x < width && y >= 0 && y < height);
    }
  }
});

test('the desktop and touch playtest route can both thread the moving chase', () => {
  const times = [0, 1.75, 5, 7.5, 9.25, 11, 12, 14];
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const view = projection(w, h);
    let seed = 3013;
    const run = newRun(() => (seed = seed * 16807 % 2147483647) / 2147483647);
    let target;
    let nearest = Infinity;
    let landings = 0;
    for (let tick = 0; tick < 16 * HZ; tick++) {
      if (times.includes(tick / HZ)) {
        const point = view.point(run.coin);
        target = view.target(Math.round(view.x + point.x * view.unit), Math.round(view.y + point.y * view.unit));
      }
      step(run, { to: target }, kind => { if (kind === 'land') landings++; });
      if (run.shadow) nearest = Math.min(nearest, distance(run.cat, run.shadow));
    }
    assert.equal(run.lost, null);
    assert.ok(run.score >= 7 && landings >= 3);
    assert.ok(nearest < 2 && nearest > CAT * 2);
  }
});
