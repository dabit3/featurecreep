import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, jewels, pryTime, rush, shifts, signing, workTime } from '../public/src/features/manager/shift.js';
import { keyBindings } from '../public/src/features/manager/keys.js';
import { controls } from '../public/src/features/manager/controls.js';

function tap(game) { game.press(); game.release(); }
function close(a, b) { assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b); }

for (const [index, brief] of shifts.entries()) {
  test(brief.name + ': every legal order requires a separate approval per step', () => {
    let wins = 0;
    function visit(prefix) {
      const game = new Shift(index);
      game.ring('emerald');
      for (const station of prefix) {
        game.select(station);
        const step = game.step;
        game.press();
        game.advance(signing[1] / rush);
        assert.equal(game.phase, 'approved');
        assert.equal(game.done.includes(step), false);
        game.release();
        assert.equal(game.phase, 'making');
        game.advance(workTime);
        assert.equal(game.done.at(-1), step);
      }
      if (game.over) {
        assert.equal(game.phase, 'won');
        assert.equal(game.done.at(-1).id, 'knife');
        assert.equal(new Set(game.done).size, brief.steps.length);
        wins++;
        return;
      }
      for (let i = 0; i < 6; i++) {
        if (game.available(game.at(i))) visit([...prefix, i]);
        else {
          if (!game.select(i)) continue;
          tap(game);
          assert.equal(game.phase, 'idle');
        }
      }
    }
    visit([]);
    assert.equal(wins, [12, 60, 1][index]);
  });

  test(brief.name + ': ring strategy wins with reaction time, independently of frame rate', () => {
    function play(slice) {
      const events = [];
      const g = new Shift(index, name => events.push(name));
      function wait(s) {
        while (s > 0) {
          g.advance(Math.min(slice, s));
          s -= slice;
        }
      }
      g.ring('emerald');
      for (const step of brief.steps) {
        if (step.id !== 'bread' && !step.messy && !g.tooFancy) {
          g.ring('sapphire');
          wait(0.3);
        }
        if (g.tooFancy && step.messy) {
          g.ring('sapphire');
          wait(pryTime + 0.25);
        }
        wait(0.2);
        g.press();
        wait(g.signTime / rush + 0.23);
        g.release();
        wait(workTime);
      }
      assert.equal(g.phase, 'won');
      assert.ok(g.remaining > 3);
      assert.equal(events.filter(e => e === 'stamp').length, brief.steps.length);
      assert.equal(events.at(-1), 'won');
      return { events, left: g.remaining };
    }
    const once = play(Infinity);
    for (const fps of [12, 30, 60, 144]) {
      const frames = play(1 / fps);
      assert.deepEqual(frames.events, once.events);
      close(frames.left, once.left);
    }
  });

  test(brief.name + ': exact clearance boundary, explicit clap and timeout are final', () => {
    for (let n = 0; n <= jewels.length; n++) {
      const g = new Shift(index);
      jewels.slice(0, n).forEach(id => g.ring(id));
      g.press();
      g.advance(signing[n] / rush + brief.clearance - 0.001);
      assert.equal(g.phase, 'approved');
      g.advance(0.001);
      assert.equal(g.phase, 'quit');
      const left = g.remaining;
      g.release();
      g.undo();
      g.advance(80);
      assert.equal(g.phase, 'quit');
      close(g.remaining, left);
    }
    const slow = new Shift(index);
    slow.advance(100);
    close(slow.remaining, brief.seconds);
    tap(slow);
    slow.advance(brief.seconds);
    slow.finish('quit');
    assert.equal(slow.phase, 'time');
    const instant = new Shift(index);
    instant.finish('quit');
    tap(instant);
    assert.equal(instant.phase, 'quit');
  });
}

test('messy work stalls with any pair; prying costs real time and keeps the stamp', () => {
  for (const spare of jewels) {
    const g = new Shift(0);
    g.select(1);
    assert.equal(g.step.id, 'jar');
    const pair = jewels.filter(id => id !== spare);
    pair.forEach(id => g.ring(id));
    g.press();
    g.advance(4);
    assert.ok(g.refused);
    assert.ok(!g.held);
    g.release();
    g.ring(spare);
    tap(g);
    g.undo();
    g.advance(pryTime);
    assert.ok(g.refused);
    g.ring(pair[0]);
    g.advance(pryTime - 0.01);
    assert.equal(g.rings.length, 2);
    g.advance(0.01);
    close(g.remaining, g.brief.seconds - 4 - 2 * pryTime);
    assert.equal(g.refused, false);
    assert.equal(g.phase, 'approved');
    tap(g);
    g.advance(workTime);
    assert.equal(g.done[0].id, 'jar');
  }
});

test('ring switches preserve signing fraction; undo never recovers time or removes rings', () => {
  const g = new Shift(0);
  tap(g);
  for (let i = 0; i < 4; i++) {
    g.advance(g.signTime / 4);
    close(g.progress, (i + 1) / 4);
    if (i < 3) g.ring(jewels[i]);
  }
  assert.equal(g.phase, 'approved');
  tap(g);
  g.advance(workTime);
  tap(g);
  const clock = g.remaining;
  g.undo();
  assert.equal(g.done.length, 1);
  g.undo();
  assert.equal(g.done.length, 0);
  close(g.remaining, clock);
  assert.equal(g.rings.length, 3);
});

test('a late frame cannot turn a missed review into a win', () => {
  const g = new Shift(0);
  g.ring('emerald');
  for (const step of g.brief.steps) {
    tap(g);
    g.advance(g.signTime);
    if (step.id === 'knife') g.advance(g.remaining - workTime);
    tap(g);
    g.advance(workTime);
  }
  assert.equal(g.phase, 'time');
  assert.equal(g.done.length, g.brief.steps.length - 1);
});

test('keyboard follows legends, releases by physical key, and tolerates missing codes', () => {
  const keys = keyBindings();
  for (const [key, code, expected] of [['A', 'KeyQ', 'left'], ['q', 'KeyA', 'add'],
    ['z', 'KeyY', 'undo'], ['&', 'Digit1', 0], ['É', 'Digit2', 1],
    ['1', 'Digit1', 0], ['Unidentified', 'Numpad5', 4], [' ', 'Space', 'act']]) {
    assert.equal(keys.press({ key, code }), expected);
    assert.equal(keys.press({ key, code }), 'repeat');
    assert.equal(keys.release({ key: '?', code }), expected);
  }
  assert.equal(keys.press({ key: 'Enter' }), 'act');
  assert.equal(keys.release({ key: 'Enter', code: 'Enter' }), 'act');
  assert.equal(keys.press({ key: ' ', code: 'Space' }), 'act');
  assert.equal(keys.press({ key: 'Enter', code: 'Enter' }), 'repeat');
  assert.equal(keys.release({ key: 'Enter', code: 'Enter' }), null);
  assert.equal(keys.release({ key: ' ' }), 'act');
  assert.equal(keys.press({ key: 'x', code: 'KeyC' }), null);
});

test('Tab-focused slips and stations hold until keyup; other buttons keep native clicks', t => {
  const page = new EventTarget();
  page.querySelector = selector => selector === 'dialog[open]' ? null : page;
  page.closest = () => page;
  page.focus = () => {};
  globalThis.document = globalThis.window = page;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const actions = [];
  controls(page, {}, () => new Shift(0), (...args) => actions.push(args));
  const send = (type, key, code) => page.dispatchEvent(Object.assign(
    new Event(type, { cancelable: true }), { key, code }));
  for (const [key, code] of [[' ', 'Space'], ['Enter', 'Enter']]) {
    for (const dataset of [{ lm: 'act' }, { lm: 'station', index: '1' }]) {
      page.dataset = dataset;
      assert.equal(send('keydown', key, code), false);
      assert.deepEqual(actions.splice(0), [['act', dataset.index]]);
      send('keyup', key, code);
      assert.deepEqual(actions.splice(0), [['release']]);
    }
    for (const lm of ['help', 'ring', undefined]) {
      page.dataset = { lm };
      assert.equal(send('keydown', key, code), true);
      send('keyup', key, code);
      assert.deepEqual(actions, []);
    }
  }
});
