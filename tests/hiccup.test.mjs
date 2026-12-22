import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, aim, budget, delay, exhibits, feed, newTour, opening, passages, trace, undo,
} from '../public/src/features/hiccup/tour.js';

function fire(s) {
  assert.deepEqual(advance(s, s.remaining), ['hic']);
  const shot = s.shot;
  assert.equal(s.phase, 'launch');
  const events = advance(s, shot.duration);
  assert.deepEqual(events, [shot.kind, s.phase]);
  return shot;
}

function cross(s) {
  aim(s, opening(s).x);
  if (opening(s).depth === 2) {
    assert.equal(trace(s).kind, 'short');
    assert.ok(feed(s));
  }
  advance(s, s.remaining - .03);
  aim(s, opening(s).x);
  assert.equal(fire(s).kind, 'window');
}

test('the first turn starts the beat, then the neck follows the facing ray at zero', () => {
  const s = newTour();
  advance(s, 10);
  assert.deepEqual(s, newTour());
  aim(s, .45);
  advance(s, s.remaining - .5);
  advance(s, .5, 1);
  const end = s.aim;
  assert.ok(Math.abs(end - .67) < 1e-8);
  assert.equal(s.used, 1);
  assert.equal(s.phase, 'launch');
  aim(s, .83);
  assert.equal(feed(s), false);
  advance(s, .42, -1);
  assert.equal(s.aim, end);
});

test('acacia postpones exactly one beat and lets it break an otherwise unreachable vase', () => {
  const s = newTour();
  const far = exhibits(s).find(v => v.depth > 1);
  aim(s, far.x);
  assert.equal(trace(s).kind, 'short');
  advance(s, s.remaining - .2);
  assert.ok(feed(s));
  assert.equal(feed(s), false);
  assert.equal(trace(s).kind, 'vase');
  advance(s, delay);
  assert.equal(s.phase, 'aim');
  assert.ok(Math.abs(s.remaining - .2) < 1e-8);
  const hit = fire(s);
  assert.equal(hit.vase.slot, far.slot);
  assert.equal(s.broken, 1);
  assert.equal(s.charged, false);
  assert.equal(s.remaining, passages[0].seconds);
  assert.equal(trace(s).kind, 'wall');
  assert.equal(s.used, 1);
  cross(s);
  assert.ok(exhibits(s).every(v => !v.broken));
});

test('missing a far window short costs a beat, but a charged retry gets through', () => {
  const s = newTour();
  cross(s);
  cross(s);
  aim(s, opening(s).center);
  assert.equal(fire(s).kind, 'short');
  assert.equal(s.room, 2);
  assert.equal(s.used, 3);
  cross(s);
  assert.equal(s.room, 3);
  assert.equal(s.meals, 1);
  assert.equal(s.charged, false);
});

test('both tours are winnable in six, or on the seventh and final hiccup after a mistake', () => {
  for (const reverse of [false, true]) {
    for (const miss of [false, true]) {
      const s = newTour(reverse);
      if (miss) {
        aim(s, exhibits(s)[0].x);
        assert.equal(fire(s).kind, 'vase');
      }
      for (let i = 0; i < 6; i++) cross(s);
      assert.equal(s.phase, 'won');
      assert.equal(s.used, miss ? 7 : 6);
      assert.equal(s.broken, Number(miss));
      assert.equal(s.meals, 2);
      const frozen = structuredClone(s);
      aim(s, .4);
      feed(s);
      advance(s, 60, 1);
      assert.deepEqual(s, frozen);
      assert.ok(undo(s));
      assert.equal(s.room, 5);
      assert.equal(s.phase, 'ready');
      cross(s);
      assert.equal(s.phase, 'won');
    }
  }
});

test('a reflected shot follows the moving shutters through every mirror window', () => {
  const normal = newTour();
  const mirror = newTour(true);
  for (const passage of passages) {
    for (const tour of [normal, mirror]) {
      aim(tour, .5);
      if (passage.depth > 1) feed(tour);
      advance(tour, tour.remaining - .03);
    }
    aim(normal, opening(normal).x);
    aim(mirror, 1 - normal.aim);
    assert.equal(fire(normal).kind, 'window');
    assert.equal(fire(mirror).kind, 'window');
  }
  assert.equal(mirror.phase, 'won');
});

test('the seventh miss ends play; undo restores the last aiming opportunity', () => {
  const s = newTour();
  aim(s, .5);
  advance(s, 70);
  assert.equal(s.phase, 'lost');
  assert.equal(s.used, budget);
  assert.equal(s.room, 0);
  assert.equal(feed(s), false);
  assert.ok(undo(s));
  assert.equal(s.used, budget - 1);
  assert.equal(s.phase, 'ready');
  advance(s, 20);
  assert.equal(s.phase, 'ready');
  cross(s);
  assert.equal(s.phase, 'lost');
  assert.equal(s.room, 1);
});

test('undo during impact rewinds broken pottery, passage, charge and budget together', () => {
  const s = newTour();
  const vase = exhibits(s)[0];
  aim(s, vase.x);
  feed(s);
  advance(s, s.remaining + .5);
  assert.equal(s.shot.kind, 'vase');
  assert.ok(undo(s));
  assert.equal(s.phase, 'ready');
  assert.equal(s.meals, 0);
  assert.equal(s.used, 0);
  assert.equal(s.shot, null);
  aim(s, vase.x);
  assert.equal(fire(s).kind, 'vase');
  cross(s);
  assert.ok(undo(s));
  assert.equal(s.room, 0);
  assert.equal(s.broken, 1);
  assert.ok(exhibits(s)[0].broken);
  assert.ok(undo(s));
  assert.equal(s.broken, 0);
  assert.ok(!exhibits(s)[0].broken);
  assert.equal(undo(s), false);
});

test('shutters move across the sight, but not during flight, even on slow frames', () => {
  const s = newTour();
  for (let i = 0; i < 5; i++) cross(s);
  feed(s);
  aim(s, opening(s).center);
  assert.equal(trace(s).kind, 'window');
  advance(s, .56);
  assert.equal(trace(s).kind, 'wall');
  const split = structuredClone(s);
  advance(s, s.remaining + .4);
  advance(split, split.remaining);
  const locked = opening(split).x;
  advance(split, .4);
  assert.equal(opening(split).x, locked);
  assert.equal(s.shot.kind, split.shot.kind);
  assert.equal(s.phase, 'launch');
  assert.equal(s.used, 6);
});
