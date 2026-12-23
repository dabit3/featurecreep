import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, capacity, harbors, initial, notes, sample, savedScore, score, stroke, suggestion, tideAfter,
} from '../public/src/features/musicbox/tide.js';
import { keyboard } from '../public/src/features/musicbox/keys.js';

const mel = digits => [...digits].map((d, i) => ({ note: Number(d) - 1, delay: i ? 261 + 105 * (i % 3) : 0 }));

test('all eight orbits have distinct pulls, with the previous tide carried forward', () => {
  for (let tide = 0; tide <= 100; tide++) {
    let previous = -1;
    for (let n = 0; n < notes.length; n++) {
      const next = tideAfter(tide, n);
      assert.ok(next > previous && next <= 100);
      const song = score(harbors[0], [{ note: n, delay: 0 }]);
      const pose = sample(song, stroke);
      assert.equal(pose.orbit, n);
      assert.equal(pose.tide, tideAfter(initial.tide, n));
      previous = next;
    }
  }
  assert.equal(tideAfter(0, 0), 0);
  assert.equal(tideAfter(100, 7), 100);
  assert.notEqual(tideAfter(70, 3), tideAfter(30, 3));
});

const clean = ['875456', '87323674', '8732267634'];
const counts = [
  [15921, 243945, 2420445],
  [12490, 416167, 8108423],
  [208, 12506, 414986],
];

for (const [i, harbor] of harbors.entries()) {
  test(harbor.name + ': clear passage and note-for-note replay, including fast interruptions', () => {
    const pins = mel(clean[i]);
    const song = score(harbor, pins);
    assert.ok(song.end.won);
    assert.equal(song.end.step, harbor.legs.length);
    assert.equal(song.end.x, .92);
    assert.ok(song.frames.every(frame => !frame.impact));
    const replay = savedScore(harbor, JSON.parse(JSON.stringify(song.pins)));
    assert.deepEqual(replay, song);
    assert.deepEqual(sample(replay, -1).frame, initial);
    let at = 0;
    for (const [j, pin] of pins.entries()) {
      at += pin.delay;
      const live = score(harbor, pins.slice(0, j + 1));
      assert.equal(live.end.at, at);
      assert.equal(sample(replay, at - .1).index, j);
      assert.equal(sample(replay, at).frame.note, pin.note);
      for (const ms of [0, 17, 89, 255]) {
        assert.deepEqual(sample(replay, at + ms), sample(live, at + ms));
      }
      const reduced = sample(replay, at, true);
      assert.equal(reduced.x, live.end.x);
      assert.equal(reduced.orbit, pin.note);
    }
    assert.equal(sample(song, song.duration).x, song.end.x);
    assert.deepEqual(score(harbor, pins.concat(mel('1'))), song);
    const retimed = pins.map(pin => ({ ...pin, delay: pin.delay * 2 }));
    const slower = score(harbor, retimed);
    assert.equal(slower.end.at, at * 2);
    assert.equal(slower.end.tide, song.end.tide);
    assert.equal(slower.end.won, true);
    const edited = score(harbor, [{ note: 0, delay: 0 }, ...pins.slice(1)]);
    assert.equal(edited.frames[1].impact, 'ground');
    assert.equal(edited.end.won, false);
    assert.equal(song.frames[1].impact, null);
  });

  test(harbor.name + ': exhaust every cylinder by equivalent (tide, passage) states', () => {
    // All continuations from the same step and water level have the same
    // outcomes. Keep their multiplicity instead of materializing 8^12 songs.
    let states = new Map([['start', { state: initial, paths: 1 }]]);
    const wins = [];
    for (let turn = 0; turn < capacity(harbor); turn++) {
      const next = new Map();
      let finished = 0;
      for (const { state, paths } of states.values()) {
        const target = harbor.legs[state.step];
        if (state.step === turn) {
          const hint = suggestion(harbor, state);
          assert.notEqual(hint, null);
          assert.equal(advance(harbor, state, hint).impact, null);
        }
        for (let n = 0; n < notes.length; n++) {
          const s = advance(harbor, state, n);
          const low = s.tide < target.low;
          const high = s.tide > target.high;
          assert.equal(s.impact, low ? 'ground' : high ? target.obstacle : null);
          assert.equal(s.x, low || high ? state.x : target.x);
          assert.equal(s.step, state.step + Number(!low && !high));
          assert.equal(s.won, s.step === harbor.legs.length);
          if (s.won) {
            finished += paths;
          } else {
            const key = s.step + ':' + s.tide;
            if (!next.has(key)) next.set(key, { state: s, paths: 0 });
            next.get(key).paths += paths;
          }
        }
      }
      wins.push(finished);
      states = next;
    }
    assert.ok(wins.slice(0, -3).every(n => n === 0));
    assert.deepEqual(wins.slice(-3), counts[i]);
    let state = initial;
    for (let j = 0; j < harbor.legs.length; j++) state = advance(harbor, state, suggestion(harbor, state));
    assert.ok(state.won);
    assert.equal(suggestion(harbor, state), null);
    for (const digit of ['8', '1']) {
      const flooded = score(harbor, mel(digit.repeat(20)));
      assert.equal(flooded.pins.length, capacity(harbor));
      assert.ok(!flooded.end.won);
    }
  });
}

test('the arch rejects a high mast; a lower tide frees it and the reef needs a new lift', () => {
  const h = harbors[1];
  const entrance = score(h, mel('873')).end;
  const crash = advance(h, entrance, 7);
  assert.equal(crash.impact, 'arch');
  assert.equal(crash.x, entrance.x);
  const under = advance(h, entrance, 1);
  assert.equal(under.impact, null);
  assert.equal(under.x, h.arch.x);
  assert.equal(score(h, mel('8732331')).end.impact, 'ground');
  assert.equal(score(harbors[0], mel('8888')).end.impact, 'rocks');
  assert.equal(score(harbors[0], mel('1875456')).end.won, true);
});

test('a spare pin sets up passage when no single note can clear the arch', () => {
  const harbor = harbors[2];
  let { end: state, pins } = score(harbor, mel('8638'));
  assert.equal(state.impact, 'arch');
  assert.equal(state.tide, 78);
  assert.equal(suggestion(harbor, state, pins.length), 0);
  assert.equal(suggestion(harbor, state, pins.length + 1), null);
  for (let used = pins.length; used < capacity(harbor); used++) {
    const hint = suggestion(harbor, state, used);
    assert.notEqual(hint, null);
    state = advance(harbor, state, hint);
  }
  assert.ok(state.won);
  const stranded = score(harbor, mel('111'));
  assert.equal(suggestion(harbor, stranded.end, stranded.pins.length), null);
});

test('saved tunes must be complete, bounded and composed of valid pins', () => {
  const h = harbors[0];
  const won = mel(clean[0]);
  for (const data of [null, 1, {}, [], [null], won.slice(1), won.concat(won), won.concat(mel('1')),
    [{ note: -1, delay: 0 }], [{ note: 8, delay: 0 }], [{ note: 4, delay: Infinity }],
    [{ note: 7, delay: -1 }, ...won.slice(1)], [{ note: 7, delay: 1e20 }, ...won.slice(1)]]) {
    assert.equal(savedScore(h, data), null);
  }
});

test('note legends, AZERTY and QWERTZ releases and a missing code never strand a key', () => {
  const keys = keyboard();
  for (const row of ['12345678', 'ASDFGHJK', '&é"\'(-è_']) {
    for (const [i, key] of [...row].entries()) {
      const event = { key, code: 'Digit' + (i + 1) };
      assert.equal(keys.press(event), i);
      assert.equal(keys.press(event), 'repeat');
      assert.equal(keys.release({ ...event, key: 'Shift' }), i);
    }
  }
  assert.equal(keys.press({ key: 'a', code: 'KeyQ' }), 0);
  assert.equal(keys.press({ key: 'z', code: 'KeyY' }), 'undo');
  assert.equal(keys.release({ key: 'Z', code: 'KeyY' }), 'undo');
  assert.equal(keys.release({ key: 'A' }), 0);
  assert.equal(keys.press({ key: 'Unidentified', code: 'KeyK' }), 7);
  keys.clear();
  assert.equal(keys.press({ key: 'u' }), 'undo');
  assert.equal(keys.release({ key: 'U', code: 'KeyU' }), 'undo');
  for (const [key, action] of [[' ', 'play'], ['Enter', 'play'], ['r', 'retry'], ['p', 'pause'], ['m', 'sound']]) {
    assert.equal(keys.press({ key }), action);
    assert.equal(keys.release({ key }), action);
  }
});
