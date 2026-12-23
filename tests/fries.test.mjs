import test from 'node:test';
import assert from 'node:assert/strict';
import {
  biteTime, canEat, choose, danger, drop, duration, eat, grab, lesson, moveTime, problem,
  raise, report, risky, rowLabel, step, submit,
} from '../public/src/features/fries/lesson.js';
import { flicked, lessonKeys, tapCandidate } from '../public/src/features/fries/keys.js';

function sneak(run, index) {
  assert.ok(grab(run, index));
  assert.ok(eat(run));
  assert.equal(grab(run, index), false);
  step(run, biteTime);
  assert.ok(run.gone.has(index));
}

function caughtMidBite(run, index) {
  step(run, duration(run) - run.elapsed - biteTime / 2);
  assert.ok(risky(run));
  assert.ok(grab(run, index));
  assert.ok(eat(run));
  step(run, biteTime / 2 + .01);
  assert.ok(danger(run));
}

function answer(run) {
  const math = problem(run);
  assert.equal(submit(run), false);
  for (const invalid of [0, 1.2, 6, '3']) assert.equal(choose(run, invalid), false);
  assert.ok(choose(run, 1));
  assert.ok(choose(run, math[1]));
  assert.ok(submit(run));
  assert.equal(run.phase, 'moving');
  assert.deepEqual(problem(run), math);
  assert.equal(canEat(run), false);
  assert.equal(submit(run), false);
  step(run, moveTime);
}

test('every combination of stealth and close calls scores one of three report cards', () => {
  for (let mask = 0; mask < 32; mask++) {
    const run = lesson(() => mask / 32);
    let calls = 0;
    for (let i = 0; i < 5; i++) {
      const index = [4, 1, 3, 2, 0][i];
      assert.deepEqual(problem(run), run.deck[i]);
      if (mask & (1 << i)) {
        caughtMidBite(run, index);
        step(run, .67);
        assert.ok(raise(run));
        step(run, 40);
        assert.equal(run.phase, 'question');
        assert.equal(run.eaten, i);
        answer(run);
        calls++;
      } else {
        sneak(run, index);
        if (i !== 4) {
          step(run, duration(run) - run.elapsed);
          assert.equal(raise(run), false);
          step(run, duration(run));
          assert.equal(run.phase, 'watching');
          assert.equal(grab(run, index), false);
          step(run, duration(run));
        }
      }
      assert.equal(run.calls, calls);
      assert.equal(run.eaten, i + 1);
      assert.equal(run.row, Math.max(1, 5 - calls));
      assert.equal(grab(run, index), false);
    }
    assert.equal(run.phase, 'result');
    assert.equal(run.gone.size, 5);
    assert.equal(report(run)[1], calls === 0 ? 'Needs to participate more.' :
      calls === 5 ? 'Student of the Month' : 'Honor Roll');
  }
});

test('each board uses all five finger counts and each row shortens both timers', () => {
  for (let n = 0; n < 32; n++) {
    const run = lesson(() => n / 32);
    assert.deepEqual(run.deck.map(([, result]) => result).sort(), [1, 2, 3, 4, 5]);
    let writing = Infinity, turning = Infinity;
    for (let i = 0; i < 5; i++) {
      assert.ok(duration(run) < writing && duration(run) > biteTime);
      writing = duration(run);
      assert.ok(grab(run, i));
      step(run, writing);
      assert.ok(danger(run));
      assert.ok(duration(run) < turning && duration(run) > .9);
      turning = duration(run);
      drop(run);
      assert.ok(raise(run));
      assert.equal(raise(run), false);
      if (i === 4) assert.equal(rowLabel(run), 'Front row');
      answer(run);
    }
  }
});

test('a dropped fry is safe; a late fry or wrong finger count earns detention', () => {
  const run = lesson();
  assert.equal(eat(run), false);
  assert.equal(grab(run, -1), false);
  assert.equal(grab(run, 5), false);
  assert.equal(grab(run, 2.1), false);
  assert.ok(grab(run, 1));
  drop(run);
  step(run, duration(run));
  assert.equal(danger(run), false);
  step(run, duration(run) + 1.21);
  assert.ok(grab(run, 1));
  step(run, 10);
  assert.equal(run.outcome, 'caught');
  assert.equal(report(run)[1], 'Put the fries away — detention!');
  assert.equal(raise(run), false);
  const wrong = lesson();
  caughtMidBite(wrong, 2);
  assert.ok(raise(wrong));
  choose(wrong, 4);
  submit(wrong);
  assert.equal(wrong.outcome, 'wrong');
  assert.match(report(wrong)[2], /2 \+ 3 = 5/);
  assert.equal(wrong.eaten, 0);
  assert.equal(wrong.calls, 0);
});

test('a slow frame across a head turn resolves chewing in chronological order', () => {
  for (const margin of [-.01, 0, .01]) {
    const run = lesson();
    step(run, duration(run) - biteTime - margin);
    grab(run, 0);
    eat(run);
    step(run, biteTime + .2);
    assert.equal(run.phase, 'turning');
    assert.equal(danger(run), margin < 0);
    assert.equal(run.eaten, margin < 0 ? 0 : 1);
  }
});

test('pause freezes the turn, and neither a spare tap nor time submits an answer', () => {
  const run = lesson();
  caughtMidBite(run, 0);
  const elapsed = run.elapsed;
  run.paused = true;
  step(run, 6);
  assert.equal(run.elapsed, elapsed);
  assert.equal(raise(run), false);
  run.paused = false;
  raise(run);
  choose(run, 5);
  run.paused = true;
  assert.equal(choose(run, 3), false);
  assert.equal(submit(run), false);
  assert.equal(run.choice, 5);
  step(run, 100);
  assert.equal(run.eaten, 0);
});

test('dragging a fry away and back cancels a tap even if released on the carton', () => {
  const down = { clientX: 210, clientY: 490 };
  const up = { clientX: 212, clientY: 490 };
  assert.equal([up].reduce(tapCandidate, down), down);
  assert.equal([{ clientX: 218, clientY: 488 }, up].reduce(tapCandidate, down), down);
  assert.equal([{ clientX: 380, clientY: 450 }, up].reduce(tapCandidate, down), null);
  assert.equal(tapCandidate(down, { clientX: 210, clientY: 504 }), null);
});

test('a flick is a quick upward gesture, not a sideways drag, tap or slow stroke', () => {
  const start = { clientX: 10, clientY: 105, timeStamp: 900 };
  const end = { clientX: 20, clientY: 50, timeStamp: 1000 };
  assert.ok(flicked(start, end));
  assert.ok(!flicked(start, start));
  assert.ok(!flicked(start, { ...end, clientX: 120 }));
  assert.ok(!flicked(start, { ...end, clientY: 160 }));
  assert.ok(!flicked(start, { ...end, timeStamp: 1400 }));
});

test('actions follow the typed key; releases follow physical keys even after Shift changes', () => {
  const keys = lessonKeys();
  for (const [key, code, up, action] of [
    ['1', 'Digit1', '&', 1], ['5', 'Digit5', '(', 5], ['W', 'KeyZ', 'z', 'raise'],
    ['e', 'KeyD', 'E', 'eat'], ['?', 'KeyM', ',', 'help'], ['p', '', 'P', 'pause'],
    ['ArrowDown', 'Unidentified', 'ArrowDown', 'eat'],
  ]) {
    assert.equal(keys.press({ key, code }), action);
    assert.equal(keys.press({ key, code }), null);
    keys.release({ key: up, code });
    assert.equal(keys.press({ key, code }), action);
    keys.release({ key });
    assert.equal(keys.press({ key, code, repeat: true }), null);
    assert.equal(keys.press({ key, code }), action);
    keys.clear();
  }
  assert.equal(keys.press({ key: 'z', code: 'KeyW' }), undefined);
});
