import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  HZ, approaches, glideHeight, logLanding, newFlight, pavement, percentage,
  room, runwayDistance, step, stoppingDistance,
} from '../public/src/features/runway/flight.js';
import { brakingMargin, guidance, logbook } from '../public/src/features/runway/instruments.js';
import { artUrl, framing } from '../public/src/features/runway/scene.js';

function flight(strip, control) {
  const s = newFlight(strip);
  for (let i = 0; !s.result && i < 18 * HZ; i++) step(s, ...control(s));
  assert.ok(s.result, 'The approach should have resolved');
  return s;
}

const [calm] = approaches;
const fly = (strip, hold, flare = 0) => flight(strip, s => [
  s.time < hold || (s.height < flare && s.vertical < 0),
  s.load >= 99.6 || !!s.contact,
]);

test('the portal gives the pilot time to find the controls before Mars starts loading', () => {
  const s = newFlight(calm);
  for (let i = 0; i < HZ; i++) step(s, true, false);
  assert.equal(s.load, calm.start);
  assert.equal(s.time, 0);
  assert.ok(s.lifting);
  assert.equal(s.x, 0);
  assert.ok(s.entry > 0);
  assert.equal(guidance(s)[0], 'Hold Lift');
  assert.ok(room(s) < 0);
  assert.ok(glideHeight(s) < 0);
});

test('canvas and accessible runway telemetry use the same edge and near-stop precision', () => {
  assert.equal(runwayDistance(room(newFlight(calm))), 'NO STRIP');
  assert.equal(runwayDistance(0), '0.0 m');
  assert.equal(runwayDistance(4.68), '4.7 m');
  assert.equal(runwayDistance(31.9), '31 m');
});

test('braking clearance is only announced once the wheels are on the strip', () => {
  const high = newFlight(calm);
  while (room(high) < stoppingDistance(high)) step(high, true, false);
  assert.ok(high.height > 50);
  assert.equal(brakingMargin(high), '');
  while (!high.result) step(high, false, true);
  assert.equal(high.result, 'short');
  const low = newFlight(calm);
  while (!low.contact) step(low, low.time < 3.1, false);
  assert.equal(brakingMargin(low), 'Enough runway to stop.');
  while (room(low) >= stoppingDistance(low)) step(low, false, false);
  assert.equal(brakingMargin(low), 'Not enough runway to stop.');
});

test('the brake pins the real edge but the plane keeps travelling, even with Lift held', () => {
  const s = newFlight(calm);
  while (s.load < 93) step(s, true, false);
  const edge = pavement(s), before = room(s), height = s.height;
  for (let i = 0; i < HZ; i++) step(s, true, true);
  assert.equal(pavement(s), edge);
  assert.ok(Math.abs(room(s) - before + calm.speed) < 1e-8);
  assert.ok(s.height < height);
  assert.ok(!s.lifting);
  step(s, false, false);
  assert.ok(pavement(s) > edge);
});

test('early lock misses the deck, early contact overruns, and staying aloft cooks at 100%', () => {
  for (const strip of approaches) {
    const short = flight(strip, () => [false, true]);
    assert.equal(short.result, 'short');
    assert.ok(short.contact.room < 0);
    const over = flight(strip, s => [false, !!s.contact]);
    assert.equal(over.result, 'overrun');
    assert.ok(over.contact.room > 0);
    assert.ok(over.speed > 0);
    const hot = flight(strip, () => [true, false]);
    assert.equal(hot.result, 'cooked');
    assert.equal(hot.contact, null);
    assert.equal(hot.load, 100);
    assert.equal(percentage(hot.load), '100.00');
    const ended = structuredClone(hot);
    step(hot, false, true);
    assert.deepEqual(hot, ended);
  }
  assert.equal(percentage(99.999999999999), '99.99');
});

test('touchdown stops construction, not the aircraft; impact skid costs real runway', () => {
  const s = newFlight(calm);
  while (!s.contact) step(s, s.time < 3.1, false);
  const edge = pavement(s);
  assert.ok(s.skid > 0);
  assert.equal(s.contact.frozen, false);
  assert.equal(guidance(s)[0], 'Hold Brake');
  assert.ok(stoppingDistance(s) > calm.speed ** 2 / (2 * calm.grip));
  while (!s.result) step(s, true, false);
  assert.equal(s.result, 'overrun');
  assert.equal(pavement(s), edge);
  assert.ok(!s.lifting);
});

test('on each strip the 99%, soft landing and edge marks can all be flown and banked', () => {
  const flights = [
    [[2.8, 4], [4.2, 0]],
    [[1, 6], [2.1, 6]],
    [[1.2, 4], [1.4, 6]],
  ];
  for (const [i, strip] of approaches.entries()) {
    const [soft, close] = flights[i].map(inputs => fly(strip, ...inputs));
    for (const s of [soft, close]) {
      assert.equal(s.result, 'landed', strip.name);
      assert.equal(s.speed, 0);
      assert.ok(s.load >= 99 && s.load < 100);
      assert.ok(room(s) >= 0);
      assert.ok(Math.abs(room(s) - (s.contact.room - s.contact.stop)) < 1e-8);
      assert.deepEqual(s.trace.at(-1), [s.load, 0]);
    }
    assert.ok(soft.contact.sink <= 4);
    assert.ok(room(close) <= 5);
    const record = logLanding(close, logLanding(soft));
    assert.deepEqual(record.marks, [true, true, true]);
    assert.equal(record.best, Math.max(soft.load, close.load));
    assert.deepEqual(logLanding(flight(strip, () => [true, false]), record), record);
  }
});

test('a stale pilot keeps the higher score and marks banked by another tab', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const empty = { best: 0, marks: [] };
  const stale = logbook(calm, empty);
  logbook(calm, { best: 99.81, marks: [true, true, false] }, true);
  const slower = logbook(calm, { ...stale, best: 98, marks: [false, false, true] }, true);
  assert.deepEqual(slower, { best: 99.81, marks: [true, true, true] });
  assert.deepEqual(logbook(calm, empty), slower);
  assert.deepEqual(logbook(approaches[1], empty), empty);
});

test('following the flight director can land in each weather', () => {
  for (const strip of approaches) for (const interval of [1, HZ / 10, HZ / 5, HZ / 4]) {
    let ticks = 0, order;
    const s = flight(strip, state => {
      if (ticks++ % interval === 0) order = guidance(state)[0];
      return [
        ['Hold Lift', 'Tap Lift', 'Flare'].includes(order),
        ['Brake now!', 'Load frozen', 'Hold Brake', 'Braking', 'Hard landing'].includes(order),
      ];
    });
    assert.equal(s.result, 'landed', strip.name);
    assert.ok(s.load >= 99);
  }
});

test('the building edge stays in shot until 100% on desktop and touch, including reduced motion', () => {
  for (const strip of approaches) {
    const s = flight(strip, state => {
      for (const [w, h] of [[390, 844], [844, 390], [1440, 900]]) {
        for (const reduced of [false, true]) {
          const { m, nose } = framing(state, w, h, reduced);
          const edge = nose + room(state) * m;
          assert.ok(edge > 0 && edge < w);
        }
      }
      return [true, false];
    });
    assert.deepEqual(s.trace.at(-1), [100, s.height]);
  }
});

test('the full art set resolves beside the versioned module, including each gear position', async () => {
  const gear = Array.from({ length: 7 }, (_, i) => 'skiff-' + i);
  for (const name of [...approaches.map(s => s.id), 'ridge', 'rift', 'deck', 'pier', 'skiff-hero', 'plume', 'rubber', ...gear]) {
    const file = new URL(artUrl(name));
    assert.equal(file.pathname, new URL('../public/src/features/runway/art/' + name + '.webp', import.meta.url).pathname);
    assert.equal((await readFile(file)).toString('ascii', 8, 12), 'WEBP');
  }
});
