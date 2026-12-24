import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, shifts, limit, washDuration } from '../public/src/features/windshield/crossing.js';
import { wiperControls } from '../public/src/features/windshield/controls.js';

function cross(index, fps, count = 5) {
  const events = [];
  const run = new Crossing(index, (type, n) => events.push([type, n]));
  while (run.landed < count && !run.result) {
    if (run.water >= .76) run.dump();
    const brake = run.position === 1 && !run.flick;
    run.advance(1 / fps, { direction: 1, brake });
  }
  return { run, events };
}

for (const [i, shift] of shifts.entries()) {
  test(shift.name + ': sweep, brace, flick and re-dock all five before the exit', () => {
    for (const fps of [30, 60, 120]) {
      const { run, events } = cross(i, fps);
      assert.equal(run.result, 'won');
      assert.ok(run.time < 45);
      assert.equal(run.floods, 0);
      assert.deepEqual(events.filter(([type]) => type === 'land').map(([, n]) => n), [1, 2, 3, 4, 5]);
      assert.ok(events.some(([type]) => type === 'spray'));
      const finish = run.time;
      run.advance(60, { direction: -1 });
      assert.equal(run.time, finish);
      assert.equal(cross(i, fps).run.time, finish);
    }
  });
}

test('the dry bridge only opens at rest; braking wins over held steering', () => {
  const run = new Crossing();
  const initial = run.bugs[0].progress;
  run.advance(1, { direction: 1 });
  assert.equal(run.water, 0);
  assert.equal(run.bugs[0].progress, initial);
  const parked = run.position;
  run.advance(1, { direction: 1, brake: true });
  assert.equal(run.position, parked);
  assert.ok(run.dry && run.water > 0 && run.bugs[0].progress > initial);
  run.advance(.25, { direction: -1 });
  assert.equal(run.dry, false);
  assert.equal(run.water, 0);
});

test('a flick empties the pool, but passengers cannot disembark until the next dock', () => {
  const run = new Crossing();
  run.advance(2, { direction: 1 });
  run.advance(4.25);
  assert.ok(run.docked && run.warning);
  run.dump();
  run.advance(.333);
  assert.ok(!run.docked && !run.warning && run.water < .01);
  run.advance(4);
  assert.equal(run.bugs[0].progress, 1);
  assert.equal(run.landed, 0);
  run.advance(1, { direction: 1 });
  assert.equal(run.landed, 1);
});

test('flood washes riders back in motion, without disturbing safe passengers', () => {
  const { run, events } = cross(0, 60, 1);
  const landed = run.bugs[0].landedAt;
  run.advance(.55, { direction: -1 });
  while (!run.wash && !run.result) run.advance(1 / 120);
  assert.equal(run.floods, 1);
  assert.equal(run.warning, false);
  assert.equal(run.dry, false);
  assert.equal(events.at(-1)[0], 'flood');
  const before = run.bugs[1].progress;
  run.advance(washDuration / 2);
  assert.ok(run.bugs[1].progress < before);
  assert.equal(run.landed, 1);
  assert.equal(run.bugs[0].landedAt, landed);
  for (let i = 2; i < 5; i++) assert.ok(run.bugs[i].progress < run.bugs[i - 1].progress);
});

test('hard drags and unbraced gusts can slip, smooth drizzle steering does not', () => {
  for (const [shift, input, expected] of [[0, { direction: 1 }, 0], [0, { target: 1 }, 1], [2, { direction: 1 }, 1]]) {
    let slips = 0;
    const run = new Crossing(shift, type => { if (type === 'slip') slips++; });
    run.advance(2, input);
    assert.equal(slips, expected);
  }
});

test('missing passengers take the bus at 0:00, even with a partial crossing', () => {
  const { run } = cross(0, 60, 2);
  run.advance(.8, { direction: -1 });
  run.advance(limit);
  assert.equal(run.result, 'late');
  assert.equal(run.landed, 2);
  assert.equal(run.left, 0);
  assert.ok(run.floods > 0);
  const retry = new Crossing();
  assert.equal(retry.left, 45);
  assert.equal(retry.landed + retry.floods, 0);
});

function controlsFor(t, run) {
  globalThis.window = globalThis.document = new EventTarget();
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const canvas = Object.assign(new EventTarget(), { focus() {}, setPointerCapture() {} });
  const glass = { canvas, w: 400, shape: { pier: 284 } };
  const input = wiperControls({ querySelectorAll: () => [] }, glass, () => true, () => run.steeringOrigin);
  const pointer = (type, clientX) => canvas.dispatchEvent(Object.assign(new Event(type),
    { button: 0, pointerId: 11, clientX }));
  return { input, pointer };
}

test('a flick drains without returning to a stale drag target, then the same pointer can re-dock', t => {
  const run = new Crossing();
  const { input, pointer } = controlsFor(t, run);
  pointer('pointerdown', 50);
  pointer('pointermove', 145);
  run.advance(3, input.read());
  assert.ok(run.docked && run.water > .2);
  assert.ok(run.dump());
  input.clearTarget();
  run.advance(.5, input.read());
  assert.ok(!run.docked && run.water < .1);
  pointer('pointermove', 168);
  run.advance(.6, input.read());
  assert.ok(run.docked && run.dry);
  pointer('pointerup', 168);
  pointer('pointermove', 50);
  assert.equal(input.read().target, null);
});

test('a short drag during a flick continues from the end of the stroke in either direction', t => {
  for (const direction of [-1, 1]) {
    const run = new Crossing();
    if (direction < 0) run.advance(2, { direction: 1 });
    const { input, pointer } = controlsFor(t, run);
    pointer('pointerdown', 100);
    assert.ok(run.dump());
    input.clearTarget();
    const end = run.flick.from + run.flick.step;
    run.advance(.05, input.read());
    pointer('pointermove', 100 + direction * 5);
    assert.equal(run.dump(), false);
    run.advance(1, input.read());
    assert.ok(Math.abs(run.position - (end + direction * .05)) < 1e-6);
  }
});

test('focused Hold braces on Space and Enter until keyup but other buttons keep native activation', t => {
  const run = new Crossing();
  const { input } = controlsFor(t, run);
  const button = { dataset: { wfControl: 'hold' } };
  window.closest = () => button;
  function key(type, key, code, repeat = false) {
    const e = Object.assign(new Event(type, { cancelable: true }), { key, code, repeat });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  }
  for (const [value, code] of [[' ', 'Space'], ['Enter', 'Enter']]) {
    button.dataset.wfControl = 'hold';
    assert.ok(key('keydown', value, code));
    assert.ok(key('keydown', value, code, true));
    assert.ok(input.read().brake);
    run.advance(.8, input.read());
    assert.ok(run.grip > 1);
    key('keyup', value, code);
    assert.equal(input.read().brake, false);
    button.dataset.wfControl = 'left';
    assert.equal(key('keydown', value, code), false);
    assert.equal(input.read().brake, false);
    assert.ok(key('keydown', value, code, true));
    key('keyup', value, code);
  }
});
