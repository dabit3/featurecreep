import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, cut, grade, hint, levels, newRun, nextLevel, overall, score, surprises, unlocked, verdict,
} from '../public/src/features/slice/kitchen.js';
import { Board } from '../public/src/features/slice/physics.js';
import { binding } from '../public/src/features/slice/controls.js';

test('action letters follow the printed key, with physical fallback for other layouts', () => {
  assert.equal(binding({ key: 'r', code: 'KeyP' }), 'retry');
  assert.equal(binding({ key: 'M', code: 'Semicolon' }), 'sound');
  assert.equal(binding({ key: '&', code: 'Digit1' }), 0);
  assert.equal(binding({ key: 'é', code: 'Digit2' }), 1);
  assert.equal(binding({ key: 'Unidentified', code: 'Space' }), 'slice');
  assert.equal(binding({ key: 'Enter', code: 'NumpadEnter' }), 'slice');
  assert.equal(binding({ key: 'r', code: 'KeyR', ctrlKey: true }), undefined);
});

function play(run, pace = 1, slow = false) {
  const { beat, count } = run.item;
  for (let i = 1; i < count; i++) {
    if (i > 1) advance(run, beat * pace / (slow ? .65 : 1), slow);
    assert.equal(cut(run), true);
  }
  advance(run, 2);
  assert.equal(run.phase, 'result');
}

test('every course has a winnable rhythm, including every leg of the medley', () => {
  for (const slow of [false, true]) {
    const best = [];
    for (const [index, level] of levels.entries()) {
      assert.ok(unlocked(index, best));
      const previous = [];
      for (const item of level.items) {
        const run = newRun(index, previous);
        assert.equal(item, run.item);
        play(run, 1, slow);
        assert.equal(run.pieces.length, item.count);
        assert.equal(score(run), 100);
        assert.ok(verdict(run).photo);
        assert.equal(verdict(run).more, previous.length + 1 < level.items.length);
        previous.push(score(run));
      }
      best[index] = 100;
      assert.equal(nextLevel(index, best), (index + 1) % levels.length);
    }
  }
});

test('produce is playable in any order; soap and each studio unlock must be earned', () => {
  const best = [85, 69, 89, 99];
  assert.equal(unlocked(3, []), true);
  assert.equal(unlocked(4, best), false);
  assert.equal(nextLevel(3, best), 1);
  best[1] = 70;
  assert.equal(unlocked(4, best), true);
  for (let lastFruit = 0; lastFruit < 4; lastFruit++) {
    assert.equal(nextLevel(lastFruit, best), 4);
  }
  assert.equal(unlocked(5, best), false);
  assert.equal(unlocked(7, best), false);
  best[4] = 74;
  assert.equal(unlocked(5, best), false);
  best[4] = 75;
  assert.equal(unlocked(5, best), true);
});

test('measure each real width, including the heel, and penalize missing pieces', () => {
  assert.deepEqual([0, 5, 10, 15, 20, 80].map(n => grade(n, 10)), [0, 50, 100, 50, 0, 0]);
  const run = newRun();
  advance(run, 10);
  assert.equal(run.position, 11);
  assert.ok(cut(run));
  assert.equal(cut(run), false);
  advance(run, .6);
  assert.ok(cut(run));
  assert.deepEqual(run.pieces.map(p => p.width), [11, 5.5]);
  assert.equal(score(run), 75);
  assert.match(hint(run), /remaining/);
  advance(run, 20);
  assert.equal(cut(run), false);
  assert.equal(run.pieces.at(-1).width, 49.5);
  assert.equal(score(run), 25);
  assert.equal(verdict(run).passed, false);
  const thin = newRun();
  play(thin, .75);
  assert.equal(thin.pieces.at(-1).width, 22);
  assert.equal(score(thin), 67);
  assert.equal(verdict(thin).photo, false);
});

test('an emoji belongs only to the cut through the cake centre', () => {
  const run = newRun(7);
  for (let i = 1; i <= 4; i++) {
    assert.equal(run.surprise, undefined);
    if (i > 1) advance(run, run.item.beat);
    cut(run);
  }
  assert.ok(surprises.includes(run.surprise));
  assert.equal(run.pieces[3].surprise, run.surprise);
  assert.equal(run.pieces.filter(p => p.surprise).length, 1);
  const miss = newRun(7);
  play(miss, 1.07);
  assert.ok(score(miss) > miss.level.pass);
  assert.equal(miss.surprise, undefined);
  assert.equal(verdict(miss).passed, false);
  assert.match(hint(miss), /76 mm/);
});

test('the medley averages all three grades, not just the last fruit', () => {
  const run = newRun(8, [50, 60]);
  play(run);
  assert.equal(score(run), 100);
  assert.equal(overall(run), 70);
  assert.equal(verdict(run).passed, false);
});

test('a falling slice tips, collides, transfers momentum and settles on walnut', () => {
  const run = newRun(), board = new Board();
  play(run);
  board.drop(run.item, run.pieces[0]);
  const a = board.bodies[0];
  const height = a.z;
  assert.ok(board.update(.45) > 100);
  assert.ok(Math.abs(Math.sin(a.angle)) < .15 && a.z < height);
  board.update(.8);
  const start = a.x;
  board.drop(run.item, run.pieces[1]);
  board.update(1.4);
  assert.ok(Math.abs(a.x - start) > 1);
  for (const b of board.bodies) {
    assert.ok(b.z >= b.radius - .5 && b.x > 0);
    assert.ok(Math.abs(b.spin) < 1 && Math.abs(b.vx) < 10);
  }
});
