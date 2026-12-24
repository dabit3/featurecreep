import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKey, courses, forms, Run } from '../public/src/features/affinity/course.js';
import { layout } from '../public/src/features/affinity/track.js';

const start = (course = courses[0]) => {
  const run = new Run(course);
  run.phase = 'running';
  return run;
};

function cross(run) {
  return run.advance(run.next.at - run.time + .00001)[0];
}

test('the three courses escalate and offer distinct paths on every beat', () => {
  assert.deepEqual(courses.map(c => c.gates.length), [24, 32, 40]);
  let tempo = Infinity;
  for (const course of courses) {
    assert.ok(course.tempo < tempo);
    tempo = course.tempo;
    let at = 0;
    for (const gate of course.gates) {
      assert.match(gate.lanes, /^[qwer]{3}$/);
      assert.equal(new Set(gate.lanes).size, 3);
      assert.ok(gate.at - at >= .7);
      at = gate.at;
    }
    for (const lane of [0, 1, 2]) {
      assert.equal(new Set(course.gates.map(gate => gate.lanes[lane])).size, 4);
    }
  }
});

test('morphing on any one lane can ace every course, and the bonus caps at 200', () => {
  for (const course of courses) {
    for (let lane = 0; lane < 3; lane++) {
      const run = start(course);
      run.steer(lane);
      while (run.next) {
        run.steer(run.next.lanes[lane]);
        const event = cross(run);
        assert.equal(event.points, Math.min(200, 90 + 10 * run.matches));
      }
      assert.equal(run.score, course.gates.length * 200 - 550);
      assert.equal(run.longest, course.gates.length);
      assert.equal(run.lives, 3);
      assert.equal(run.phase, 'won');
      assert.equal(run.steer('w'), false);
      assert.deepEqual(run.advance(10), []);
    }
  }
});

test('a hop just before the line counts the landing lane only, just after never scores twice', () => {
  const run = start();
  run.advance(run.next.at - .002);
  run.steer('w');
  assert.equal(run.steer('arrowup'), true);
  assert.equal(run.steer('arrowup'), false);
  assert.equal(run.passed, 0);
  assert.equal(run.advance(.003)[0].points, 100);
  run.steer('arrowdown');
  run.steer('arrowdown');
  assert.equal(run.lane, 2);
  assert.equal(run.steer('arrowdown'), false);
  assert.equal(run.steer(3), false);
  assert.deepEqual(run.advance(.01), []);
  assert.equal(run.lives, 3);
  assert.equal(run.score, 100);
});

test('lateral routes keep a form across multiple beats and can avoid a mismatch', () => {
  const run = start();
  assert.equal(cross(run).points, 100);
  assert.equal(cross(run).points, 110);
  run.steer('arrowup');
  assert.equal(cross(run).points, 120);
  assert.equal(run.form, 'q');
  assert.equal(run.score, 330);
  assert.equal(run.longest, 3);
});

test('misses break the streak but keep the best chain; loss stops the simulation and retry is clean', () => {
  const run = start();
  const events = run.advance(100);
  assert.equal(events.length, 5);
  assert.equal(run.lives, 0);
  assert.equal(run.longest, 2);
  assert.equal(run.streak, 0);
  assert.equal(run.score, 210);
  assert.equal(run.phase, 'lost');
  assert.equal(run.time, run.course.gates[4].at);
  assert.deepEqual(run.advance(10), []);
  const retry = new Run(run.course);
  assert.deepEqual([retry.phase, retry.lane, retry.form, retry.lives, retry.passed, retry.time, retry.score],
    ['ready', 1, 'q', 3, 0, 0, 0]);
});

test('the shield absorbs a close second miss but never cancels a valid match', () => {
  const run = start(courses[2]);
  run.steer('r');
  assert.equal(cross(run).points, 0);
  assert.equal(run.lives, 2);
  assert.equal(cross(run).protectedMiss, true);
  assert.equal(run.lives, 2);
  assert.equal(cross(run).points, 100);
  assert.equal(cross(run).points, 0);
  assert.equal(run.lives, 1);
  run.steer(run.next.lanes[1]);
  assert.ok(run.next.at < run.shieldUntil);
  assert.equal(cross(run).points, 100);
  assert.equal(run.streak, 1);
});

test('the final gate is mandatory; a third miss loses even on the last beat', () => {
  for (const misses of [1, 2, 3]) {
    const run = start();
    while (!run.finished) {
      run.steer(run.next.lanes[run.course.gates.length - run.passed <= misses ? 0 : 1]);
      cross(run);
    }
    assert.equal(run.phase, misses === 3 ? 'lost' : 'won');
    assert.equal(run.passed, 24);
    assert.equal(run.lives, 3 - misses);
    assert.equal(run.matches, 24 - misses);
  }
});

test('preview allows positioning; pause freezes gates, controls and score', () => {
  const run = new Run(courses[1]);
  assert.equal(run.steer(0), true);
  assert.equal(run.steer('e'), true);
  run.advance(3);
  assert.equal(run.time, 0);
  run.phase = 'running';
  run.advance(1);
  run.phase = 'paused';
  assert.equal(run.steer('arrowdown'), false);
  assert.equal(run.steer('q'), false);
  assert.deepEqual(run.advance(20), []);
  assert.equal(run.time, 1);
  run.phase = 'running';
  assert.equal(cross(run).points, 100);
});

test('printed keys win over physical locations, including alternate layouts', () => {
  assert.equal(actionKey({ key: 'Q', code: 'KeyA' }), 'q');
  assert.equal(actionKey({ key: 'w', code: 'KeyZ' }), 'w');
  assert.equal(actionKey({ key: 'e', code: 'KeyR' }), 'e');
  assert.equal(actionKey({ key: 'Unidentified', code: 'KeyR' }), 'r');
  assert.equal(actionKey({ key: 'z', code: 'KeyW' }), 'w');
  assert.equal(actionKey({ code: 'ArrowUp' }), 'arrowup');
  assert.equal(actionKey({ key: 's', code: 'KeyS' }), undefined);
  assert.deepEqual(Object.values(forms).map(f => f.label), ['Circle', 'Square', 'Triangle', 'Pentagon']);
});

test('pointer targets cover the three rails and preview upcoming choices even on narrow screens', () => {
  for (const [width, height, top] of [[1320, 512, 60], [362, 394, 48], [810, 207, 38], [384, 174, 38]]) {
    const view = layout(width, height, top);
    assert.ok(view.top >= top + 5);
    assert.ok(view.size >= 24);
    assert.equal(view.laneAt(0), 0);
    assert.equal(view.laneAt(height), 2);
    for (let lane = 0; lane < 3; lane++) {
      assert.equal(view.laneAt(view.ground(lane)), lane);
      assert.equal(view.laneAt(view.ground(lane) - view.size * .85), lane);
    }
    for (const course of courses) {
      const third = view.x + view.step * course.gates[2].at / course.tempo;
      assert.ok(third + view.size * .535 < width);
    }
    assert.ok(view.step * .85 > 1.35 * view.size);
  }
});
