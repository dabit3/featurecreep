import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROOF, begin, buildings, instruction, landing, move, safe, solution, total, won,
} from '../public/src/features/elevator/tower.js';
import { keyId, shortcut } from '../public/src/features/elevator/controls.js';
import { elevatorAudio } from '../public/src/features/elevator/audio.js';

const ride = floor => ({ type: 'ride', floor });
const take = (slot = 0) => ({ type: 'take', slot });
const fit = { type: 'place' };
const journey = (start, ...steps) => steps.reduce(move, start);
const residents = ['guest-1', 'guest-2', 'guest-3', 'guest-4', 'porter'];

test('only one piece fits in the cab: exchanges leave the previous cargo behind', () => {
  const start = begin();
  const loaded = move(start, take());
  assert.equal(loaded.cargo, 'stairs');
  assert.equal(move(loaded, take()), null);
  const swapped = move(loaded, take(1));
  assert.equal(swapped.cargo, 'window');
  assert.deepEqual(swapped.floors[1].items, [null, 'stairs']);
  assert.equal(move(swapped, fit), null);
  assert.deepEqual(move(swapped, take(1)), loaded);
  assert.deepEqual(start.floors[1].items, ['stairs', 'window']);
  assert.deepEqual(start, begin());
});

test('stops erase only the floor left, including unused salvage, and cannot be repeated', () => {
  const start = begin();
  for (const stop of [0, 1, 1.5, 7]) assert.equal(move(start, ride(stop)), null);
  const next = journey(start, take(), ride(2));
  assert.equal(next.cargo, 'stairs');
  assert.equal(next.rides, 1);
  assert.equal(next.floors[1], null);
  assert.deepEqual(next.floors.slice(2), start.floors.slice(2));
  assert.equal(move(next, ride(1)), null);
  assert.equal(move(next, ride(2)), null);
});

test('the Walk-Up routes real tenants via the stairs, outside ledge, then the janitor’s key', () => {
  const stairs = journey(begin(), take(), ride(2), fit);
  assert.equal(stairs.cargo, null);
  assert.equal(stairs.floors[2].used, 'stairs');
  assert.deepEqual(stairs.floors[2].people, []);
  assert.equal(stairs.floors[3].people.length, 2);
  const ledge = journey(stairs, take(), ride(3), fit);
  assert.equal(ledge.floors[3].to, 5);
  assert.equal(ledge.floors[5].people.length, 4);
  assert.equal(safe(ledge), 0);
  const unlocked = journey(ledge, take(), ride(5), fit);
  assert.deepEqual([...unlocked.floors[ROOF].people].sort(), residents);
  assert.equal(won(unlocked), false);
  assert.equal(won(move(unlocked, ride(ROOF))), true);
});

test('the Penthouse needs the ledge first to leave a gap for the staircase', () => {
  const start = begin(1);
  assert.match(journey(start, take(), ride(2)).failure, /window/i);
  const second = journey(start, take(1), ride(3), fit, take(), ride(2));
  assert.equal(second.floors[3], null);
  assert.equal(landing(second, 2), 4);
  const fourth = journey(second, fit, take(), ride(4), fit);
  assert.equal(safe(fourth), 2);
  const roof = journey(fourth, take(), ride(5), fit, ride(ROOF));
  assert.equal(won(roof), true);
  assert.equal(roof.rides, 5);
});

test('Spire supports two different routes; the janitor must climb again after unlocking floor 3', () => {
  const higher = journey(begin(2), take(), ride(1), fit, take(), ride(3), fit);
  const lower = journey(begin(2), take(1), ride(2), fit, take(), ride(1), fit, take(), ride(3), fit);
  assert.equal(higher.floors[4].people.includes('porter'), true);
  assert.equal(safe(higher), 0);
  for (const state of [journey(higher, take(1), ride(2), fit, take()), move(lower, take())]) {
    const atFour = move(state, ride(4));
    assert.equal(landing(atFour, 4), ROOF);
    assert.equal(won(journey(atFour, fit, ride(ROOF))), true);
  }
});

test('every failed stop explains who or what is missing and leaves an intact undo snapshot', () => {
  const second = journey(begin(), take(), ride(2));
  const library = journey(second, fit, take(), ride(3), fit);
  for (const [state, floor, message] of [
    [begin(), ROOF, /still below/],
    [second, 3, /left on 2.*staircase/],
    [library, 5, /janitor/],
    [move(begin(), take(1)), 2, /staircase/],
  ]) {
    const copy = structuredClone(state);
    const failed = move(state, ride(floor));
    assert.match(failed.failure, message);
    assert.equal(failed.floors[state.at], null);
    assert.equal(move(failed, take()), null);
    assert.equal(move(failed, ride(1)), null);
    assert.deepEqual(state, copy);
    assert.ok(solution(state));
  }
});

for (const [index, building] of buildings.entries()) {
  test(building.name + ': every reachable non-failure state conserves people and has a playable hint path', () => {
    const queue = [begin(index)];
    const seen = new Set();
    const actions = [take(), take(1), fit, ...Array.from({ length: ROOF }, (_, i) => ride(i + 1))];
    let finishes = 0;
    while (queue.length) {
      const state = queue.pop();
      const key = JSON.stringify(state);
      if (seen.has(key)) continue;
      seen.add(key);
      const present = state.floors.flatMap(floor => floor ? [
        ...floor.people, ...floor.items.filter(item => item === 'porter'),
      ] : []);
      if (state.cargo === 'porter') present.push('porter');
      assert.deepEqual(present.sort(), residents);
      assert.equal(total, residents.length);
      if (won(state)) {
        finishes++;
        assert.equal(state.at, 6);
        assert.equal(safe(state), total);
        continue;
      }
      const plan = solution(state);
      assert.ok(plan?.length, key);
      assert.ok(instruction(state, plan[0]));
      assert.equal(won(journey(state, ...plan)), true);
      for (const action of actions) {
        const next = move(state, action);
        if (next && !next.failure) queue.push(next);
      }
    }
    assert.ok(finishes > 0);
  });
}

test('actions follow the printed key but releases follow the physical key on alternate layouts', () => {
  assert.deepEqual(shortcut({ key: '2', code: 'Digit2', shiftKey: true }), { type: 'select', floor: 2 });
  assert.equal(keyId({ key: '2', code: 'Digit2' }), keyId({ key: 'é', code: 'Digit2' }));
  assert.equal(shortcut({ key: 'é', code: 'Digit2' }), undefined);
  assert.equal(shortcut({ key: 'Q', code: 'KeyA' }).type, 'first');
  assert.equal(shortcut({ key: 'z', code: 'KeyW' }).type, 'undo');
  assert.equal(shortcut({ key: ' ', code: 'Space' }).type, 'confirm');
  assert.equal(shortcut({ key: 'Tab' }), undefined);
  assert.equal(shortcut({ key: 'r', ctrlKey: true }), undefined);
  assert.equal(shortcut({ key: 'z', isComposing: true }), undefined);
});

test('a muted lift never needs an audio device', () => {
  const sound = elevatorAudio();
  sound.play('ride', .6);
  sound.pause(true);
  sound.clear();
  assert.equal(sound.toggle(), false);
});
