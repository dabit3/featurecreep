import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act, advance, AIR_SECONDS, arc, canClear, floorAt, height, hint, inDome, ledges,
  newRun, nextStep, POUR_TIME, reach, retry, sheltered, SONG_TIME, STAIR_COST, undo,
} from '../public/src/features/candle/climb.js';
import { actionFor, keyId } from '../public/src/features/candle/controls.js';
import { musicBox, notes, played } from '../public/src/features/candle/song.js';

function atEdge(index, wax = 100) {
  const { right, y, stage } = ledges[index];
  const s = { ...newRun(), index, x: right - 20, y, stage };
  advance(s, .2, 1);
  s.wax = wax;
  return s;
}

function jump(s) {
  act(s, 'jump');
  advance(s, 1.8, 1);
}

test('ready is untimed and mute; the first move starts a real-time song', () => {
  const s = newRun();
  advance(s, 120);
  assert.deepEqual(s, newRun());
  const sound = musicBox();
  sound.note(0);
  sound.cue('blown');
  assert.equal(played(s.time), 0);
  advance(s, 1, 1);
  assert.equal(played(s.time), 1);
  assert.ok(s.wax < 100 && height(s.wax) < height(100));
  assert.equal(notes.at(-1).time, SONG_TIME);
  for (let i = 0; i < 60 * (SONG_TIME - 1) - 1; i++) advance(s, 1 / 60);
  assert.equal(played(s.time), notes.length - 1);
  assert.deepEqual(advance(s, 1 / 60), ['blown']);
  assert.equal(played(s.time), notes.length);
  assert.equal(s.phase, 'blown');
  const after = structuredClone(s);
  act(s, 'pour');
  advance(s, 10, 1);
  assert.deepEqual(s, after);
  const stalled = newRun();
  advance(stalled, 57, 1);
  assert.equal(stalled.time, SONG_TIME);
  assert.equal(stalled.phase, 'blown');
});

test('walking or jumping left at the start keeps the candle on the cake', () => {
  const s = newRun();
  advance(s, 2, -1);
  const edge = s.x;
  act(s, 'jump');
  advance(s, .5, -1);
  assert.equal(s.x, edge);
  advance(s, 1);
  assert.ok(s.grounded && s.x >= ledges[0].left);
  advance(s, 2, 1);
  assert.match(hint(s), /Pour a wax stair/);
});

test('a blocked jump, a rising wax stair and the shorter follow-up jump', () => {
  const s = atEdge(0);
  assert.equal(canClear(s), false);
  jump(s);
  assert.equal(s.index, 0);
  const { wax, x } = s;
  const block = nextStep(s);
  assert.deepEqual(act(s, 'pour'), ['pour']);
  act(s, 'pour');
  assert.equal(s.wax, wax - STAIR_COST);
  assert.ok(height(s.wax) < height(wax) && reach(s.wax) < reach(wax));
  advance(s, POUR_TIME * .8, 1);
  assert.ok(s.y > 0 && s.y < block.y);
  advance(s, .5, 1);
  assert.deepEqual(floorAt(s), block);
  assert.equal(s.x, x);
  assert.equal(nextStep(s), null);
  assert.ok(canClear(s));
  assert.ok(arc(s).length > 4);
  jump(s);
  assert.equal(s.index, 1);
});

test('a pour from the middle of a tier waits at its lip and can be climbed on foot', () => {
  const s = newRun();
  act(s, 'pour');
  advance(s, .8);
  assert.equal(s.y, 0);
  assert.equal(s.stairs.length, 1);
  assert.match(hint(s), /step onto/);
  advance(s, 1.5, 1);
  assert.equal(s.onStep, true);
  assert.equal(s.stairs.length, 1);
});

test('the edge hints agree with actual landings at different heights, with or without wax', () => {
  for (let i = 0; i < ledges.length - 1; i++) {
    for (const stair of [false, true]) {
      for (const wax of [15, 23, 32, 40, 41, 48, 55, 67, 75, 86, 94, 100]) {
        const s = atEdge(i);
        if (stair) {
          act(s, 'pour');
          advance(s, 1, 1);
        }
        s.wax = wax;
        const clear = canClear(s);
        assert.equal(arc(s).length > 0, clear);
        jump(s);
        assert.equal(s.index === i + 1, clear, 'ledge ' + i + ', wax ' + wax + ', stair ' + stair);
      }
    }
  }
});

test('the window gap only suggests a pour if the shorter candle can clear it', () => {
  for (const wax of [40, 41, 42]) {
    const s = atEdge(7, wax);
    const advice = hint(s);
    act(s, 'pour');
    advance(s, .6, 1);
    assert.ok(s.onStep);
    jump(s);
    assert.equal(s.index === 8, wax === 42);
    assert.match(advice, s.index === 8 ? /Pour a wax stair/ : /Too short/);
  }
});

test('unnecessary stair spending can strand a short candle; undo restores its height', () => {
  const s = atEdge(7, 37);
  const { wax, x, y, time } = s;
  act(s, 'pour');
  advance(s, .8, 1);
  assert.ok(s.onStep);
  assert.equal(canClear(s), false);
  assert.match(hint(s), /Too short/);
  assert.ok(undo(s));
  assert.deepEqual([s.x, s.y, s.wax, s.time, s.stairs.length], [x, y, wax, time, 0]);
  assert.equal(s.phase, 'ready');
  assert.equal(undo(s), false);
  s.wax = STAIR_COST;
  assert.deepEqual(act(s, 'pour'), []);
  assert.equal(s.pour, null);
  advance(s, 14);
  assert.equal(s.phase, 'melted');
});

test('glass shields only a ducked candle; it dims, recovers outside and can run out of air', () => {
  const s = atEdge(1);
  s.x = ledges[1].dome;
  assert.ok(inDome(s));
  advance(s, 1);
  assert.ok(s.wax < 94);
  const { wax } = s;
  advance(s, AIR_SECONDS / 2, 0, true);
  assert.equal(s.wax, wax);
  assert.ok(sheltered(s) && Math.abs(s.air - .5) < 1e-6);
  advance(s, 1, 1, true);
  assert.ok(s.wax < wax && !sheltered(s));
  advance(s, 2);
  assert.equal(s.air, 1);
  s.x = ledges[1].dome;
  advance(s, AIR_SECONDS, 0, true);
  assert.equal(s.phase, 'air');
  assert.equal(s.air, 0);
});

test('stage retry restores the landing, not a spent step or an old held direction', () => {
  const s = atEdge(2);
  jump(s);
  const { time, wax, x } = s.checkpoint;
  assert.equal(s.stage, 1);
  act(s, 'pour');
  advance(s, 2, 1);
  retry(s);
  advance(s, 10);
  assert.equal(s.phase, 'ready');
  assert.deepEqual([s.time, s.wax, s.x, s.vx, s.stairs.length, s.history.length], [time, wax, x, 0, 0, 0]);
});

test('five stairs and a shelter stop reach all three stages before the last note', () => {
  const s = newRun();
  advance(s, 1.8, 1);
  for (let i = 0; i < ledges.length - 1; i++) {
    assert.equal(s.index, i);
    assert.equal(s.stage, ledges[i].stage);
    if (!canClear(s)) {
      act(s, 'pour');
      advance(s, .7, 1);
    }
    act(s, 'jump');
    advance(s, 1.8, 1, i === 0);
    advance(s, .4, 1);
  }
  assert.equal(s.phase, 'won');
  assert.ok(s.saved > 0 && s.wax > 0 && s.time < SONG_TIME);
  assert.deepEqual(s.stairs.map(b => b.index), [0, 3, 4, 7, 9]);
  assert.ok(undo(s));
  assert.equal(s.index, ledges.length - 2);
  advance(s, SONG_TIME - s.time - .05, -1);
  act(s, 'jump');
  advance(s, 1, 1);
  assert.equal(s.phase, 'blown');
});

test('logical controls pair releases by hardware code on US, FR and DE keyboards', () => {
  for (const [key, code, release, action] of [
    ['a', 'KeyA', 'A', 'left'], ['A', 'KeyQ', 'q', 'left'], ['w', 'KeyZ', 'z', 'jump'],
    ['D', 'KeyD', 'd', 'right'], ['s', 'KeyS', 'S', 'duck'], [' ', 'Space', ' ', 'pour'],
    ['x', 'KeyX', 'X', 'pour'], ['e', 'KeyE', 'E', 'pour'], ['z', 'KeyY', 'y', 'undo'],
  ]) {
    assert.equal(actionFor({ key, code }), action);
    assert.equal(keyId({ key, code }), keyId({ key: release, code }));
  }
  assert.equal(keyId({ key: 'W' }), 'w');
  assert.equal(actionFor({ key: 'r', ctrlKey: true }), undefined);
});
