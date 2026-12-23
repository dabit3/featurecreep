import test from 'node:test';
import assert from 'node:assert/strict';
import { clearance, finished, pivot, players, preview, rad, routes, start, step, turnAt, turns, undo }
  from '../public/src/features/parade/march.js';
import { notes, voices } from '../public/src/features/parade/band.js';
import { keyAction, keyId } from '../public/src/features/parade/controls.js';

test('Shift+1 selects by key but pairs by physical key even when Shift is released first', () => {
  const down = { key: '1', code: 'Digit1', shiftKey: true };
  const up = { key: '&', code: 'Digit1' };
  assert.equal(keyAction(down), 0);
  assert.equal(keyId(down), keyId(up));
  assert.equal(keyAction(up), undefined);
  assert.equal(keyAction({ key: 's', code: 'KeyD' }), 'down');
  assert.equal(keyId({ key: 'W' }), 'w');
  assert.equal(keyAction({ key: 'r', ctrlKey: true }), undefined);
});

function conduct(s, score) {
  for (const n of score) {
    assert.ok(!finished(s));
    s.selected = Number(n) - 1;
    step(s);
  }
  return s;
}

test('the resting shoe is the pivot along the whole arc, not just at landing', () => {
  for (const [i, swing] of turns.entries()) {
    const s = start();
    s.angle = -12;
    for (const t of [.25, .5, 1]) {
      const p = pivot(s, i, t);
      const dx = (i - 1.5) * (Math.cos(s.angle * rad) - Math.cos(p.angle * rad));
      const dy = (i - 1.5) * (Math.sin(p.angle * rad) - Math.sin(s.angle * rad));
      assert.ok(Math.abs(dx - p.offset) < 1e-12);
      assert.ok(Math.abs(dy - p.distance) < 1e-12);
      assert.equal(p.angle - s.angle, swing * t);
    }
  }
});

test('selection is a preview: just one inhalation and one missed part per beat', () => {
  const s = conduct(start(), '3');
  const before = structuredClone(s);
  const p = preview(s, 1);
  assert.deepEqual(s, before);
  assert.deepEqual(s.air, [8, 8, 9, 8]);
  assert.deepEqual(p.air, [7, 9, 8, 7]);
  conduct(s, '2');
  assert.deepEqual(s.air, p.air);
  assert.deepEqual(clearance(s.route, s), clearance(s.route, p));
  for (const [stage] of routes.entries()) {
    const state = start(stage);
    for (; state.beat < state.length; state.beat++) {
      for (let i = 0; i < players.length; i++) {
        state.selected = i;
        const playing = voices(state);
        assert.deepEqual([...new Set(playing.map(v => v.part))], [0, 1, 2, 3].filter(n => n !== i));
        for (const v of playing) {
          assert.ok(Number.isFinite(v.pitch));
          assert.ok(v.delay + v.length <= 1);
          assert.equal(v.length, 1 / notes(v.part, state.beat, state.length).length);
        }
      }
    }
  }
});

test('the bakery turn swings the tuba into glass unless the inside rank holds', () => {
  const s = conduct(start(), '1234');
  assert.equal(turnAt(s), 15);
  assert.equal(preview(s, 0).side, -1);
  assert.equal(preview(s, 3).side, 0);
  const before = structuredClone(s);
  conduct(s, '1');
  assert.equal(s.status, 'glass');
  assert.ok(s.fraction < 1);
  step(s);
  assert.equal(s.beat, 5);
  undo(s);
  assert.deepEqual(s, { ...before, selected: 0 });
  conduct(s, '4');
  assert.equal(s.status, 'playing');
  assert.equal(conduct(start(), '44').side, 1);
});

test('repeating one part can run others out of air without hitting glass', () => {
  const s = conduct(start(), '333333333');
  assert.equal(s.status, 'air');
  assert.equal(s.out, 0);
  assert.equal(s.side, 0);
  undo(s);
  assert.equal(s.air[0], 1);
  while (s.history.length) undo(s);
  assert.deepEqual(s, start());
});

test('three distinct, escalating routes are playable from their opening downbeats', () => {
  const scores = ['3241344423143232', '324134442314121132412323', '32413444241344424134244413423142'];
  assert.equal(scores.length, routes.length);
  for (const [i, score] of scores.entries()) {
    const s = conduct(start(i), score);
    assert.equal(s.status, i === scores.length - 1 ? 'won' : 'clear');
    assert.equal(s.beat, s.length);
    assert.ok(s.closest > 0);
    assert.ok(finished(s));
    if (i) {
      assert.ok(s.route.air < routes[i - 1].air);
      assert.ok(s.route.margin < routes[i - 1].margin);
      assert.ok(s.route.bpm > routes[i - 1].bpm);
    }
  }
  assert.equal(conduct(start(), '2341434412341234').status, 'clear');
});
