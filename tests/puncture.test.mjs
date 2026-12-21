import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Run, bridges, clearance, minimum, lip, command, keyId, radius, stacks, contact, roof,
} from '../public/src/features/puncture/run.js';

function playUntil(run, done, drive = () => {}, dt = .05) {
  for (let i = 0; i < 60 / dt; i++) {
    if (done()) return;
    drive();
    run.advance(dt);
  }
  assert.fail(`No progress at ${run.x} (${run.phase})`);
}

function aim(run) {
  const { low, high } = run.goal;
  if (run.pressure < low) run.press('pump');
  else run.release('pump');
  if (run.pressure > high) run.press('vent');
  else run.release('vent');
}

test('no tide clock until the first stroke; tap, leak, hold and release the valve', () => {
  const g = new Run();
  g.press('vent');
  g.advance(10);
  assert.equal(g.phase, 'ready');
  assert.equal(g.tide, 0);
  const before = g.diameter;
  g.press('pump');
  g.release('pump');
  assert.ok(g.diameter > before);
  assert.ok(g.tide > 0);
  const inflated = g.diameter;
  g.advance(1);
  assert.ok(g.diameter < inflated && g.diameter > before);
  assert.equal(g.strokes, 1);
  g.press('pump');
  g.advance(1);
  g.release('pump');
  assert.equal(g.strokes, 4);
  const tide = g.tide;
  assert.ok(g.x > 0 && g.spin > 0 && g.lift > 0);
  g.press('vent');
  g.advance(1);
  g.release('vent');
  assert.ok(g.diameter < inflated);
  assert.equal(g.strokes, 4);
  assert.ok(g.tide > tide);
});

test('an oversize moon wedges, can be freed, then can jam again under the bridge', () => {
  const g = new Run();
  g.press('pump');
  playUntil(g, () => g.jammed);
  g.release('pump');
  assert.equal(g.x, bridges[0].x - clearance);
  assert.ok(g.pressure > g.limit);
  g.press('vent');
  playUntil(g, () => !g.jammed);
  g.release('vent');
  g.advance(.16);
  assert.ok(g.x > bridges[0].x - clearance && g.atBridge);
  g.press('pump');
  g.advance(.15);
  g.release('pump');
  assert.ok(g.jammed);
  playUntil(g, () => g.cleared === 1, () => aim(g));
  assert.equal(g.clean, 0);
});

test('inflated rubber rolls onto the brick cap earlier than a flat moon', () => {
  for (const stack of stacks) {
    const x = stack.x - 70;
    assert.equal(contact(stack.x, radius(50)), stack.top);
    assert.ok(contact(x, radius(90)) > contact(x, radius(10)));
    assert.equal(contact(x, radius(10)), roof(x));
  }
});

test('leaving the moon flat or holding the pump continuously floats the shop', () => {
  for (const held of [true, false]) {
    const g = new Run();
    g.press('pump');
    if (!held) g.release('pump');
    g.advance(40);
    assert.equal(g.phase, 'lost');
    assert.equal(g.tide, 100);
    assert.ok(held ? g.jammed : g.pressure < minimum);
    const strokes = g.strokes;
    g.press('pump');
    g.advance(1);
    assert.equal(g.strokes, strokes);
  }
});

test('the final ramp still needs a full launch charge at its lip', () => {
  const g = new Run();
  playUntil(g, () => !g.bridge && g.charged, () => aim(g));
  g.release('pump');
  g.press('vent');
  g.advance(.3);
  g.release('vent');
  g.advance(5);
  assert.equal(g.x, lip);
  assert.equal(g.phase, 'playing');
  g.press('pump');
  g.advance(1);
  assert.equal(g.phase, 'won');
});

test('three clean arches, launch and tide retreat at different cadences and both tides', () => {
  for (const spring of [false, true]) {
    for (const dt of [1 / 60, .1, .18]) {
      let bounces = 0;
      const g = new Run(spring, event => { if (event === 'bounce') bounces++; });
      playUntil(g, () => g.phase === 'won', () => {
        if (g.atBridge) assert.ok(g.diameter <= 2 * radius(g.limit));
        aim(g);
      }, dt);
      assert.equal(g.clean, 3);
      assert.ok(bounces > 3 && g.spin > 30 && g.tide < 100);
      assert.ok(g.pressure >= 90);
      g.advance(3);
      assert.equal(g.tide, 0);
    }
  }
});

test('bindings are semantic on alternate layouts', () => {
  assert.deepEqual([' ', 'ArrowUp', 'W', 'ArrowRight'].map(command), Array(4).fill('pump'));
  assert.deepEqual(['v', 'S', 'ArrowLeft', 'ArrowDown'].map(command), Array(4).fill('vent'));
  assert.equal(command('R'), 'retry');
  assert.equal(command(','), undefined);
  assert.equal(keyId({ code: 'KeyS', key: 'w' }), keyId({ code: 'KeyS', key: 'W' }));
  assert.equal(keyId({ code: 'KeyC', key: 'S' }), keyId({ code: 'KeyC', key: 'c' }));
  assert.equal(keyId({ code: 'Unidentified', key: 'V' }), keyId({ key: 'v' }));
});
