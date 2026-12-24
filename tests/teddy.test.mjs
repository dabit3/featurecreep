import test from 'node:test';
import assert from 'node:assert/strict';
import { at, cabinets, LENGTH, Machine, predict, STEP } from '../public/src/features/teddy/machine.js';
import { controls, tap } from '../public/src/features/teddy/controls.js';

function until(machine, predicate, push = 0) {
  for (let i = 0; i < 12 / STEP; i++) {
    if (predicate(machine)) return;
    machine.tick(push);
  }
  assert.fail(`Timed out in ${machine.phase}`);
}

function grab(index, delay = 0.3) {
  const machine = new Machine(index);
  machine.press();
  until(machine, m => m.phase === 'opening' && m.t >= delay);
  machine.press();
  until(machine, m => m.phase === 'swing');
  return machine;
}

for (const [index, cabinet] of cabinets.entries()) {
  test(`${cabinet.name}: the rig opens before the chute, even if you keep holding from the start`, () => {
    const m = new Machine(index);
    m.press();
    until(m, s => s.phase === 'lift');
    assert.equal(m.open, 0);
    const floor = m.y;
    until(m, s => s.phase === 'opening' && s.open === 1);
    assert.ok(m.y < floor - 100);
    assert.ok(m.clawX < cabinet.wall - 250);
    until(m, s => !s.active);
    assert.equal(m.phase, 'miss');
    assert.equal(m.reason, 'slip');
  });

  test(`${cabinet.name}: one paw stays pinned, pumping right and releasing at 1 s wins`, () => {
    for (const delay of [0.08, 0.32, cabinet.open - 0.04]) {
      const m = grab(index, delay);
      until(m, s => {
        const dx = s.x - (s.clawX + 106);
        const dy = s.y - (s.clawY + 78);
        assert.ok(Math.abs(Math.hypot(dx, dy) - LENGTH) < 1e-8);
        return s.t >= 1;
      }, 1);
      assert.equal(m.shot.hit, 'chute');
      const predicted = at(m.shot, m.shot.time);
      m.release();
      until(m, s => s.phase === 'drop');
      assert.deepEqual(m.contact, predicted);
      assert.ok(m.x > cabinet.wall && m.y < cabinet.lip);
      until(m, s => s.phase === 'won');
      assert.ok(m.y > 600);
    }
  });

  test(`${cabinet.name}: reverse and pump back for a second chance`, () => {
    const m = grab(index);
    until(m, s => s.speed < 0, 1);
    until(m, s => s.speed > 0, -1);
    until(m, s => s.shot.hit === 'chute', 1);
    assert.ok(m.grip < 0.65);
    m.release();
    until(m, s => s.phase === 'won');
  });
}

test('a pre-snap grip can be buffered, but letting go cancels it', () => {
  for (const hold of [false, true]) {
    const m = new Machine();
    m.press();
    until(m, s => s.canGrab);
    assert.equal(m.phase, 'lift');
    m.press();
    if (!hold) m.release();
    until(m, s => s.phase === 'swing' || !s.active);
    assert.equal(m.phase, hold ? 'swing' : 'miss');
  }
});

test('mistimed releases distinguish the pile, a rim bounce, returning too late and a tired paw', () => {
  for (const [time, reason] of [[0, 'short'], [0.65, 'rim'], [1.8, 'late'], [null, 'spent']]) {
    const m = grab(0);
    if (time !== null) {
      until(m, s => s.t >= time, 1);
      m.release();
    }
    if (reason === 'rim') until(m, s => s.phase === 'bounce');
    until(m, s => !s.active);
    assert.equal(m.phase, 'miss');
    assert.equal(m.reason, reason);
    assert.ok(m.x < m.cabinet.wall);
  }
});

test('a weak or wrong-way push cannot clear the taller cabinets', () => {
  for (const index of [1, 2]) {
    const m = grab(index);
    for (let i = 0; i < 250; ++i) {
      m.tick();
      assert.notEqual(m.shot.hit, 'chute');
    }
    m.release();
    until(m, s => s.phase === 'miss');
  }
});

test('a throw can clear the corner after the bottom of the bear passes the lip', () => {
  for (const [index, tick] of [[0, 84], [1, 92], [2, 94]]) {
    const m = grab(index);
    for (let i = 0; i < tick; i++) m.tick(1);
    assert.equal(m.shot.hit, 'chute', m.cabinet.name);
    m.release();
    until(m, s => s.phase === 'won');
  }
});

test('the projection hits each piece of the cabinet and preserves launch velocity', () => {
  for (const [vx, hit] of [[0, 'pile'], [136, 'wall'], [160, 'rim'], [340, 'rim'], [600, 'chute'], [900, 'glass']]) {
    const shot = predict({ x: 800, y: 280, vx, vy: 0 }, cabinets[0]);
    assert.equal(shot.hit, hit);
    assert.equal(at(shot, 0.2).x, 800 + vx / 5);
    assert.equal(at(shot, 0.2).y, 298);
    const { x, y } = at(shot, shot.time);
    if (hit === 'wall') assert.ok(y >= cabinets[0].lip);
    if (hit === 'rim') {
      const distance = Math.hypot(x - cabinets[0].wall, y - cabinets[0].lip);
      assert.ok(Math.abs(distance - 54) < .01, 'contact on the circular corner');
    }
  }
});

test('turning back after a winning window advises an earlier release, even before the apex', () => {
  const m = grab(1);
  until(m, s => s.shot.hit === 'chute', 1);
  until(m, s => s.shot.hit !== 'chute', 1);
  assert.ok(m.speed > 0);
  m.release();
  assert.equal(m.reason, 'late');
});

test('alternate layouts pair physical key releases and overlapping holds let go only once', t => {
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  const buttons = new Map();
  const get = name => {
    if (!buttons.has(name)) buttons.set(name, Object.assign(new EventTarget(), {
      focus() {}, classList: { toggle() {} }, setPointerCapture() {},
    }));
    return buttons.get(name);
  };
  const calls = [];
  let push;
  const input = controls(get, {
    blocked: () => false, external: () => false, running: () => true,
    push: value => { push = value; },
    press: () => calls.push('grab'), release: () => calls.push('release'),
    command: name => calls.push(name),
  });
  function key(type, key, code, repeat = false) {
    const event = Object.assign(new Event(type, { cancelable: true }), { key, code, repeat });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  key('keydown', 'a', 'KeyQ');
  assert.equal(push, -1);
  key('keyup', 'q', 'KeyQ');
  assert.equal(push, 0);
  key('keydown', 'D', 'KeyE');
  assert.equal(push, 1);
  key('keyup', 'e', 'KeyE');
  assert.equal(push, 0);
  key('keydown', ' ', 'Space');
  key('keydown', 'Enter', 'Enter');
  key('keyup', ' ', 'Space');
  assert.ok(input.down());
  key('keyup', 'Enter', 'Enter');
  input.clear();
  assert.ok(key('keydown', ' ', 'Space', true));
  assert.ok(key('keydown', 'Enter', 'Enter', true));
  key('keydown', 'R', 'KeyA');
  assert.deepEqual(calls, ['grab', 'release', 'retry']);
  window.closest = () => get('help');
  assert.equal(key('keydown', ' ', 'Space'), false);
  assert.equal(key('keydown', 'Enter', 'Enter'), false);
  assert.equal(calls.length, 3);
  function pointer(type, name, pointerId, clientX) {
    get(name).dispatchEvent(Object.assign(new Event(type), { pointerId, clientX }));
  }
  pointer('pointerdown', 'action', 8, 100);
  pointer('pointermove', 'action', 8, 140);
  assert.equal(push, 1);
  pointer('pointerdown', 'left', 10, 10);
  assert.equal(push, 0);
  pointer('pointercancel', 'left', 10, 10);
  assert.equal(push, 1);
  pointer('pointerup', 'action', 8, 140);
  pointer('lostpointercapture', 'action', 8, 140);
  assert.deepEqual(calls.slice(3), ['grab', 'release']);
  assert.equal(push, 0);
});

test('in-bounds touchend fires once and suppresses only compatibility clicks', () => {
  const button = new EventTarget();
  const click = detail => button.dispatchEvent(Object.assign(new Event('click'), { detail }));
  button.click = () => click(0);
  button.getBoundingClientRect = () => ({ left: 0, right: 48, top: 0, bottom: 48 });
  const activations = [];
  tap(button, pointer => activations.push(pointer));
  function touch(clientX) {
    button.dispatchEvent(Object.assign(new Event('touchend'), {
      changedTouches: [{ clientX, clientY: 10 }],
    }));
  }
  touch(65);
  click(1);
  assert.deepEqual(activations, []);
  touch(10);
  click(1);
  click(0);
  assert.deepEqual(activations, [true, false]);
});
