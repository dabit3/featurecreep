import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, lastKey, letter, midi, moves, octave, shortcut } from '../public/src/features/fox/score.js';
import { keyboard } from '../public/src/features/fox/keybed.js';
import { parlorSound } from '../public/src/features/fox/sound.js';

test('starting the lullaby and playing notes do not request audio before opt-in', () => {
  const sound = parlorSound();
  assert.equal(sound.enabled, false);
  sound.open();
  sound.note(0, false, 'playing');
  sound.snore();
  assert.equal(sound.enabled, false);
});

test('the piano spans A0 to C8 with an exact twelve-semitone lift at each natural', () => {
  assert.equal(midi(0), 21);
  assert.equal(midi(lastKey), 108);
  for (let i = 0; i <= lastKey; i++) {
    assert.equal(letter(i + octave), letter(i));
    assert.equal(midi(i + octave) - midi(i), 12);
  }
});

test('a raised step must be leapt over; a skipped E is then played by the tail to free the path', () => {
  const g = new Crossing();
  assert.equal(g.keyFor('tail'), null);
  assert.equal(g.strike('tail'), false);
  for (const move of ['step', 'leap', 'step', 'leap', 'step']) assert.ok(g.strike(move));
  assert.equal(g.foot, 6);
  assert.equal(g.raised.has(7), true);
  assert.equal(g.strike('step'), false);
  assert.equal(g.beat, 5);
  assert.equal(g.strike('leap'), true);
  assert.equal(g.foot, 8);
  assert.equal(g.raised.has(7), false);
  assert.equal(g.strike('step'), false);
  assert.equal(g.strike('leap'), false);
  assert.equal(g.keyFor('tail'), 4);
  assert.equal(g.strike('tail'), true);
  assert.equal(g.foot, 8);
  assert.equal(g.raised.size, 0);
  assert.equal(g.phrase, 1);
  assert.equal(g.wakes, 0);
});

for (const memory of [false, true]) {
  test((memory ? 'encore' : 'lullaby') + ' has one reachable answer per note and a restorable checkpoint per phrase', () => {
    const g = new Crossing(memory);
    let strikes = 0, releases = 0, blocked = 0;
    const positions = new Set();
    while (g.state === 'playing' && strikes < 50) {
      const legal = Object.keys(moves).filter(m => g.keyFor(m) !== null && !g.raised.has(g.keyFor(m)));
      const options = legal.filter(m => letter(g.keyFor(m)) === g.next);
      assert.deepEqual(options, [g.solution]);
      const foot = g.foot;
      if (!g.beat) {
        const before = [...g.raised];
        const wrong = legal.find(m => m !== g.solution);
        if (wrong) {
          assert.ok(g.strike(wrong));
          assert.equal(g.state, 'awake');
          assert.equal(g.strike(g.solution), false);
          g.retry();
          assert.equal(g.foot, foot);
          assert.deepEqual([...g.raised], before);
          assert.equal(g.beat, 0);
        }
      }
      const move = g.solution;
      if (g.raised.has(foot + 1)) blocked++;
      if (move === 'tail' && !positions.has(g.keyFor(move))) releases++;
      assert.ok(g.strike(move));
      if (move === 'tail') {
        assert.equal(g.foot, foot);
        assert.equal(g.raised.size, 0);
      } else {
        assert.equal(g.foot, foot + moves[move]);
        assert.ok(g.raised.has(g.foot + octave));
        positions.add(g.foot);
      }
      strikes++;
    }
    assert.equal(strikes, 42);
    assert.equal(g.foot, lastKey);
    assert.equal(g.state, 'won');
    assert.equal(g.strike('tail'), false);
    assert.ok(g.wakes > 0 && releases > 0 && blocked > 0);
  });
}

test('shortcuts follow the typed key on alternate layouts; no holds or modified repeats', () => {
  assert.equal(shortcut({ key: 's', code: 'Semicolon' }), 'step');
  assert.equal(shortcut({ key: 'd', code: 'KeyH' }), 'leap');
  assert.equal(shortcut({ key: 'A', code: 'KeyQ', shiftKey: true }), 'tail');
  assert.equal(shortcut({ key: 'o', code: 'KeyS' }), undefined);
  assert.equal(shortcut({ key: 'e', code: 'KeyD' }), undefined);
  for (const flag of ['repeat', 'isComposing', 'altKey', 'metaKey', 'ctrlKey']) {
    assert.equal(shortcut({ key: 'r', [flag]: true }), undefined);
  }
});

test('the black keys mask both neighboring naturals but not their white tips or B/C and E/F seams', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
    const k = keyboard(w, h, w <= h, false);
    k.first = k.follow(-1);
    for (let i = 0; i < octave; i++) {
      for (const side of [-1, 1]) {
        const hit = f => k.hit(k.at(i + 1, f) + side * k.u * .13, k.top + k.length * f);
        const natural = side < 0 ? i : i + 1;
        for (const f of [.05, .25, .51]) {
          assert.equal(hit(f), [1, 4].includes(i) ? natural : null);
        }
        assert.equal(hit(.84), natural);
      }
    }
  }
});

test('the camera keeps the octave in view at landing and the three actions tappable', () => {
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1024, 768], [1440, 900], [2560, 1080]]) {
    const k = keyboard(w, h, w <= h, false);
    for (const encore of [false, true]) {
      const g = new Crossing(encore);
      while (g.state === 'playing') {
        k.first = k.follow(g.foot);
        for (const action in moves) {
          const key = g.keyFor(action);
          if (key === null) continue;
          const x = k.at(key + .5, .84);
          assert.ok(x > 0 && x < w);
          assert.equal(k.hit(x, k.top + k.length * .84), key);
        }
        const move = g.solution;
        const motion = { move, from: g.foot, key: g.keyFor(move), start: 0, duration: .2, landed: .2 };
        assert.ok(g.strike(move));
        k.first = k.camera(motion, g.foot, .2, false);
        assert.ok(k.at(g.foot + octave + .5, .84) < w, w + 'px, key ' + g.foot);
        assert.equal(k.camera(motion, g.foot, .2, true), k.follow(g.foot));
      }
    }
  }
});
