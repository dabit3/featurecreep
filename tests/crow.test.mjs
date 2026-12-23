import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, autoAim, BARN, begin, CAPACITY, CORN, covers, FLIGHT, GAZE, LIMIT,
  newShift, PAR, PECK, PERCHES, recall, RETURN, scan, SWOOP, toss, walkTo,
} from '../public/src/features/crow/harvest.js';
import { keyName, walkingKeys } from '../public/src/features/crow/controls.js';

function travel(s, point, useHat = false) {
  walkTo(s, point);
  while (s.target && s.phase === 'playing') {
    if (useHat && !s.hat && s.watchers.length) toss(s);
    if (useHat && s.hat?.age >= 2.4) recall(s);
    advance(s, 1 / 60);
  }
}

test('the gate clock waits for play; each head turn telegraphs the next sweeping arc', () => {
  const s = newShift();
  advance(s, LIMIT + 1);
  assert.equal(s.time, 0);
  assert.deepEqual(s.watchers, []);
  for (const p of PERCHES) {
    const start = p.period - p.offset;
    const away = scan(p, start - GAZE.turn - .1);
    const turn = scan(p, start - .1);
    const first = scan(p, start + .001);
    assert.equal(away.mode, 'away');
    assert.equal(turn.mode, 'turn');
    assert.equal(first.mode, 'watch');
    assert.ok(Math.abs(turn.angle - first.angle) < .001);
    const view = scan(p, start + GAZE.sweep / 2);
    function point(radius, angle) {
      return { x: p.x + p.side * radius * Math.cos(angle), y: p.y + radius * Math.sin(angle) };
    }
    assert.ok(covers(p, view, point(50, view.angle + GAZE.halfAngle - .001)));
    assert.ok(!covers(p, view, point(50, view.angle - GAZE.halfAngle - .001)));
    assert.ok(!covers(p, view, point(GAZE.radius + 1, view.angle)));
    assert.ok(!covers(p, turn, point(20, turn.angle)));
  }
});

test('a watched scarecrow freezes on the way to an ear, then resumes the same walk', () => {
  const s = newShift();
  travel(s, CORN[4]);
  walkTo(s, CORN[2]);
  advance(s, .45);
  assert.deepEqual(s.watchers, [0]);
  const stopped = { ...s.player };
  advance(s, .5);
  assert.deepEqual(s.player, stopped);
  assert.equal(s.walking, false);
  assert.deepEqual(s.target, CORN[2]);
  advance(s, .4);
  assert.ok(s.player.x < stopped.x);
  assert.ok(s.events.some(e => e.type === 'free'));
});

test('quick toss frees the watched lane immediately; aim changes the distracted bird', () => {
  const s = newShift();
  travel(s, CORN[4]);
  walkTo(s, CORN[2]);
  advance(s, .5);
  assert.deepEqual(s.watchers, [0]);
  assert.ok(autoAim(s).x < 50);
  const stopped = s.player.x;
  toss(s);
  assert.deepEqual(s.watchers, []);
  assert.equal(s.views[0].mode, 'lured');
  advance(s, .1);
  assert.ok(s.player.x < stopped);
  const other = newShift();
  toss(other, { x: 93, y: 12 });
  assert.equal(other.views[1].mode, 'lured');
  assert.equal(other.views[0].mode, 'watch');
});

test('a quick throw between two watching crows frees both lanes; a side throw only frees one', () => {
  for (const y of [5, 55]) {
    const s = newShift();
    s.player = { x: 50, y };
    begin(s);
    while (s.watchers.length < 2 && s.phase === 'playing') advance(s, 1 / 60);
    assert.equal(s.watchers.length, 2);
    const side = structuredClone(s);
    toss(s);
    assert.deepEqual(s.watchers, []);
    assert.ok(s.views.every(v => v.mode === 'lured'));
    toss(side, { x: 90, y: 35 });
    assert.deepEqual(side.watchers, [0]);
  }
});

test('a distant crow gives the entire warning window before taking a real ear', () => {
  const s = newShift();
  toss(s, { x: 8, y: 5 });
  advance(s, SWOOP - .1);
  assert.equal(s.attack, null);
  advance(s, .2);
  assert.equal(s.attack.bird, 1);
  assert.equal(s.attack.ear, CORN[3]);
  assert.equal(s.views[1].mode, 'peck');
  advance(s, PECK - .2);
  assert.equal(s.phase, 'playing');
  advance(s, .2);
  assert.equal(s.phase, 'stolen');
  assert.equal(s.ears.length, 5);
  assert.ok(!s.ears.includes(CORN[3]));
  assert.equal(s.stored, 0);
  const end = structuredClone(s);
  recall(s);
  advance(s, 30, { x: 1, y: 0 });
  assert.deepEqual(s, end);
});

test('calling at the warning deadline is safe, and a short throw can be picked up on foot', () => {
  const s = newShift();
  toss(s);
  advance(s, SWOOP + PECK - .04);
  assert.ok(s.attack);
  recall(s);
  assert.equal(s.attack, null);
  assert.equal(s.views[s.fleeing.bird].mode, 'flee');
  advance(s, RETURN + .02);
  assert.equal(s.hat, null);
  assert.equal(s.fleeing, null);
  assert.equal(s.phase, 'playing');
  assert.ok(s.events.some(e => e.type === 'shoo'));

  const short = newShift();
  toss(short, { x: 61, y: 56 });
  advance(short, FLIGHT + .01);
  assert.ok(short.hat);
  travel(short, short.hat.to);
  assert.equal(short.hat, null);
  assert.equal(short.throws, 1);
  assert.ok(short.events.some(e => e.type === 'pickup'));
});

test('picking the warned ear cancels the raid, never transferring an expiring timer', () => {
  const s = newShift();
  toss(s, { x: 7, y: 6 });
  advance(s, SWOOP + .1);
  const ear = s.attack.ear;
  travel(s, ear);
  assert.equal(s.phase, 'playing');
  assert.equal(s.attack, null);
  assert.ok(!s.ears.includes(ear));
  advance(s, SWOOP);
  assert.ok(s.attack);
  assert.notEqual(s.attack.ear, ear);
  assert.ok(s.time - s.attack.at < .6);
});

test('a full load leaves the next ear in the field and only the barn banks the load', () => {
  const s = newShift();
  for (const i of [4, 2, 0, 1]) travel(s, CORN[i]);
  assert.equal(s.carried, CAPACITY);
  assert.equal(s.stored, 0);
  assert.ok(s.ears.includes(CORN[1]));
  travel(s, BARN);
  assert.equal(s.stored, CAPACITY);
  assert.equal(s.carried, 0);
  assert.equal(s.ears.length, 3);
});

test('two trips win, timing the hat beats par, and no corn can be stolen from a full bag', () => {
  for (const useHat of [false, true]) {
    const s = newShift();
    for (const point of [CORN[4], CORN[2], CORN[0], BARN, CORN[5], CORN[3], CORN[1]]) {
      travel(s, point, useHat);
      assert.equal(s.stored + s.carried + s.ears.length, 6);
    }
    assert.equal(s.phase, 'playing');
    assert.equal(s.ears.length, 0);
    if (!useHat) {
      toss(s);
      advance(s, 6);
      assert.equal(s.attack, null);
    }
    travel(s, BARN, useHat);
    assert.equal(s.phase, 'won');
    assert.equal(s.stored, 6);
    if (useHat) {
      assert.ok(s.throws > 0);
      assert.ok(s.time < PAR);
    }
  }
});

test('the farmer ends an unfinished run, even across a long frame; retry starts clean', () => {
  const s = newShift();
  begin(s);
  advance(s, LIMIT + 1);
  assert.equal(s.time, LIMIT);
  assert.equal(s.phase, 'late');
  const retry = newShift();
  assert.equal(retry.stored, 0);
  assert.equal(retry.phase, 'ready');
  assert.equal(retry.ears.length, 6);
});

test('use printed legends on alternate layouts, pair by physical code and fall back without it', () => {
  const keys = walkingKeys();
  assert.ok(keys.press({ key: 'W', code: 'KeyZ' }));
  assert.ok(!keys.press({ key: 'z', code: 'KeyW' }));
  keys.press({ key: 'D', code: 'KeyH' });
  assert.deepEqual(keys.axis(), { x: 1, y: -1 });
  keys.release({ key: '&', code: 'KeyZ' });
  keys.release({ key: 'd' });
  assert.deepEqual(keys.axis(), { x: 0, y: 0 });
  keys.press({ key: 'A', code: 'Unidentified' });
  keys.release({ key: 'a', code: 'KeyQ' });
  assert.deepEqual(keys.axis(), { x: 0, y: 0 });
  assert.equal(keyName({ key: 'E', code: 'KeyD' }), 'e');
  assert.equal(keyName({ code: 'Space' }), ' ');
  assert.equal(keyName({ key: 'Unidentified', code: 'ArrowUp' }), 'arrowup');
});
