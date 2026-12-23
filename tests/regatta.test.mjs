import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, bail, CAPACITY, createRace, forecast, HZ, LEAKS, plug, pressure, REGATTAS, SCOOP, step }
  from '../public/src/features/regatta/race.js';
import { controls, keyId, shortcut } from '../public/src/features/regatta/controls.js';

function advance(race, seconds, held = true) {
  for (let i = 0; i < HZ * seconds; i++) step(race, held);
}

test('no water moves at the start and only the bow can be plugged', () => {
  const race = createRace();
  assert.deepEqual(LEAKS, ['Bow', 'Port', 'Starboard', 'Midship', 'Stern']);
  for (const n of [0, -1, 2, 6, 1.2]) plug(race, n);
  advance(race, 10);
  assert.equal(race.mode, 'ready');
  assert.equal(race.tick, 0);
  assert.equal(pressure(race, 2), 0);
  assert.equal(race.inflow, 12);
  plug(race, 1);
  assert.equal(race.inflow, 0);
  assert.equal(race.mode, 'racing');
  plug(race, 1);
  assert.equal(race.inflow, 12);
});

test('one tap completes one scoop; continuous or rapid taps cannot beat two per second', () => {
  const race = createRace();
  bail(race);
  advance(race, 1, false);
  assert.equal(race.scoops, 1);
  assert.equal(race.removed, SCOOP * HZ);
  assert.equal(race.level, race.course.water + 12 - SCOOP);
  for (let i = 0; i < 2 * HZ; i++) {
    bail(race);
    step(race, false);
  }
  assert.equal(race.scoops, 5);
  assert.equal(race.level, race.course.water + 6);
});

test('a thumb stops exactly its leak and halves the stroke rate without resetting partial strokes', () => {
  const race = createRace();
  bail(race);
  advance(race, .25);
  assert.equal(race.progress, HZ / 2);
  plug(race, 1);
  assert.equal(race.speed, 6);
  assert.equal(race.inflow, 0);
  advance(race, .5);
  assert.equal(race.scoops, 1);
  assert.equal(race.progress, 0);
  advance(race, 2);
  assert.equal(race.scoops, 3);
  plug(race, 0);
  assert.equal(race.speed, 12);
  advance(race, 2);
  assert.equal(race.scoops, 7);
  advance(race, 3.25);
  assert.equal(race.lap, 2);
  assert.equal(race.inflow, 15);
  plug(race, 1);
  assert.equal(race.inflow, 11);
  plug(race, 2);
  assert.equal(race.inflow, 4);
  assert.equal(race.speed, 6);
  assert.equal(race.inflow + pressure(race, 2), 15);
});

test('hint responds to surge, current plug, calm and approaching finish', () => {
  const race = createRace();
  assert.match(advice(race), /Plug #1.*12%/);
  assert.equal(forecast(race), 'Calm water in 6.0s.');
  plug(race, 1);
  assert.match(advice(race), /Keep your thumb on #1/);
  advance(race, 6);
  assert.match(advice(race), /Lift/);
  assert.equal(forecast(race), 'Surge at #2 in 2.0s.');
  plug(race, 0);
  assert.match(advice(race), /full speed/);
  race.tick = 39 * HZ;
  assert.equal(forecast(race), 'Finish line in 1.0s.');
});

test('100% sinks even on a scoop or finish tick, never just below 100%', () => {
  for (const end of [1, 5]) {
    for (const spare of [0, 1]) {
      const race = createRace();
      bail(race);
      race.tick = end * race.lapTicks - 1;
      race.progress = HZ - 2;
      race.water = CAPACITY - race.inflow - spare;
      step(race, true);
      assert.equal(race.mode, spare ? (end === 5 ? 'won' : 'racing') : 'sunk');
      assert.equal(race.level, spare ? 93 : 100);
      assert.equal(race.scoops, spare);
      assert.equal(race.lap, spare ? Math.min(5, end + 1) : end);
    }
  }
});

function sail(course, strategy, delay = 0) {
  const race = createRace(course);
  bail(race);
  let previous, due;
  while (race.tick < 5 * race.lapTicks && !race.finished) {
    const want = strategy(race);
    if (want !== previous) {
      previous = want;
      due = race.tick + delay * HZ;
    }
    if (race.tick >= due && want !== race.thumb) plug(race, want);
    step(race, true);
  }
  return race;
}

for (const [i, course] of REGATTAS.entries()) {
  test(course.name + ': one new jet per full lap, then win only at the fifth crossing', () => {
    const race = createRace(course);
    bail(race);
    for (let lap = 1; lap <= 5; ++lap) {
      assert.equal(race.lap, lap);
      assert.equal(race.fraction, 0);
      assert.equal(race.surge, lap);
      for (let n = 1; n <= 5; n++) assert.equal(pressure(race, n) > 0, n <= lap);
      for (let j = 0; j < race.lapTicks; ++j) {
        assert.equal(race.mode, 'racing');
        assert.equal(race.lap, lap);
        if (race.surge !== race.thumb) plug(race, race.surge);
        step(race, true);
        assert.ok(race.water >= 0 && race.water < CAPACITY);
      }
    }
    assert.equal(race.mode, 'won');
    assert.equal(race.lap, 5);
    assert.equal(race.fraction, 1);
    assert.equal(race.level, [36, 56, 58][i]);
    const final = JSON.stringify(race);
    plug(race, 5);
    bail(race);
    advance(race, 3);
    assert.equal(JSON.stringify(race), final);
  });

  test(course.name + ': reacting to red jets wins; always bailing or blindly plugging loses', () => {
    assert.equal(sail(course, race => race.surge, [.8, .5, .4][i]).mode, 'won');
    for (const strategy of [() => 0, () => 1, race => race.lap]) {
      const race = sail(course, strategy);
      assert.equal(race.mode, 'sunk');
      assert.equal(race.water, CAPACITY);
      assert.ok(race.tick < 5 * race.lapTicks);
    }
  });
}

test('Drainpipe Derby requires lifting in calm water, even when always sealing the strongest jet', () => {
  const course = REGATTAS[2];
  const neverLift = race => {
    const flows = Array.from({ length: race.lap }, (_, i) => pressure(race, i + 1));
    return 1 + flows.indexOf(Math.max(...flows));
  };
  assert.equal(sail(course, neverLift).mode, 'sunk');
  assert.equal(sail(course, race => race.surge).mode, 'won');
});

test('shortcuts follow the typed key, but held releases follow the physical code', () => {
  for (const [key, code, up] of [['B', 'KeyN', 'n'], ['b', 'KeyX', 'x'], [' ', 'Space', ' '], ['Enter', 'NumpadEnter', 'Enter']]) {
    assert.equal(shortcut({ key, code }), 'bail');
    assert.equal(keyId({ key, code }), keyId({ key: up, code }));
  }
  assert.equal(keyId({ key: 'B' }), keyId({ key: 'b' }));
  assert.equal(shortcut({ key: '1', code: 'Digit1', shiftKey: true }), 1);
  assert.equal(shortcut({ key: '&', code: 'Digit1' }), undefined);
  assert.equal(shortcut({ key: 'n', code: 'KeyB' }), undefined);
  assert.equal(shortcut({ key: 'B', ctrlKey: true }), undefined);
  for (const key of ['u', 'X', '0']) assert.equal(shortcut({ key }), 'lift');
  for (const [key, action] of Object.entries({ H: 'help', I: 'hint', P: 'pause', R: 'retry', M: 'sound' })) {
    assert.equal(shortcut({ key }), action);
  }
});

test('bailing, plugging and lifting leave Enter and Space for a Tab-focused button', t => {
  const page = new EventTarget();
  page.querySelector = () => Object.assign(new EventTarget(), { toggleAttribute() {} });
  page.querySelectorAll = () => [];
  page.closest = () => page;
  globalThis.document = globalThis.window = page;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const actions = [];
  controls(page, () => false, action => actions.push(action));
  const press = key => {
    const down = Object.assign(new Event('keydown', { cancelable: true }), { key });
    page.dispatchEvent(down);
    page.dispatchEvent(Object.assign(new Event('keyup'), { key }));
    return down.defaultPrevented;
  };
  press('Tab');
  for (const key of ['b', '1', 'u']) {
    assert.equal(press(key), true);
    assert.equal(press('Enter'), false);
    assert.equal(press(' '), false);
  }
  assert.deepEqual(actions, ['bail', 1, 'lift']);
  page.dispatchEvent(new Event('pointerdown'));
  assert.equal(press(' '), true);
  assert.equal(actions.at(-1), 'bail');
});
