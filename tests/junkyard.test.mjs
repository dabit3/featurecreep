import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EXIT, Flight, HZ, START, TICKS, VENT, minimumCrew, yards } from '../public/src/features/junkyard/yard.js';
import { destination, steer, viewBox } from '../public/src/features/junkyard/pilot.js';
import { receipt, syncGrades } from '../public/src/features/junkyard/dispatch.js';
import { artNames, artUrl } from '../public/src/features/junkyard/paint.js';

function aim(flight, target) {
  const { x, y } = steer(flight.ship, destination(flight, target));
  flight.step(x, y);
}

test('one tug cannot force the lock, even for the full thirty seconds', () => {
  const flight = new Flight(yards[0]);
  for (let i = 0; i < HZ * 31; i++) flight.step(1, 0);
  assert.equal(flight.tick, HZ * 30);
  assert.equal(flight.obstacle, flight.piles[0]);
  assert.equal(flight.ship.push, 1);
  assert.equal(flight.won, false);
  const again = new Flight(yards[0], [flight.seal()]);
  assert.equal(again.tick, 0);
  assert.equal(again.ship.x, START.x);
  assert.equal(again.slots[0].push, 0);
  for (let i = 0; i < HZ * 3; i++) again.step(1, 0);
  assert.equal(again.obstacle, undefined);
  for (let i = 0; i < HZ * 3; i++) aim(again, EXIT);
  assert.equal(again.won, true);
});

test('a ghost repeats the resolved path, collects salvage and moves loose freight without live input', () => {
  const first = new Flight(yards[0]);
  const track = [];
  const box = first.freight[0];
  for (let i = 0; i < HZ * 4; i++) {
    aim(first, i < HZ ? first.nuts[1] : { x: 34, y: 41 });
    track.push({ ...first.ship });
  }
  assert.ok(box.x > 32);
  assert.equal(first.haul, 1);
  const second = new Flight(yards[0], [first.seal()]);
  for (const frame of track) {
    second.step();
    for (const key of ['x', 'y', 'angle', 'thrust']) {
      assert.equal(second.ghosts[0][key], Math.fround(frame[key]));
    }
  }
  assert.equal(second.haul, 1);
  assert.ok(Math.abs(second.freight[0].x - box.x) < .01);
});

test('early loops finish the shove, but two identical tapes cannot push two wrecks', () => {
  const first = new Flight(yards[0]);
  while (first.ship.slot < 0 && first.tick < TICKS) first.step(1, 0);
  const tape = first.seal();
  const second = new Flight(yards[0], [tape, tape]);
  for (let i = 0; i < HZ * 5; i++) second.step();
  assert.equal(second.slots[0].push, 1);
  assert.equal(second.slots[1].push, 0);
  assert.ok(second.obstacle);
  for (let i = 0; i < HZ * 6; i++) aim(second, EXIT);
  assert.equal(second.won, true);
});

test('reverse releases a wreck and an early hot tape vents on its original schedule', () => {
  const first = new Flight(yards[2]);
  for (let i = 0; i < HZ * 3; i++) first.step(1, 0);
  assert.equal(first.ship.slot, 1);
  const second = new Flight(yards[2], [first.seal()]);
  const vent = second.slots[1].arrival + VENT;
  while (second.tick < vent - 1) second.step();
  assert.equal(second.ghosts[0].slot, 1);
  second.step();
  assert.equal(second.ghosts[0].slot, -1);
  for (let i = 0; i < HZ * 3; i++) second.step(1, 0);
  assert.equal(second.ship.slot, 1);
  second.step(-1, 0);
  assert.equal(second.ship.slot, -1);
});

test('every yard is solvable with the minimum crew using only taps on the wrecks and dock', () => {
  for (const yard of yards) {
    const tapes = [];
    const needed = yard.stacks.map(([, , parts]) => parts.length - 1);
    for (let i = 0; i < minimumCrew(yard); i++) {
      const flight = new Flight(yard, tapes);
      while (flight.tick < TICKS && !flight.won) {
        const pile = flight.obstacle, index = flight.piles.indexOf(pile);
        const target = pile?.slots[pile.slots.length - 1 - needed[index]] ?? EXIT;
        aim(flight, target);
        if (needed[index] && flight.ship.slot === target.id) {
          needed[index]--;
          break;
        }
      }
      assert.equal(flight.won, i + 1 === minimumCrew(yard), yard.name + ' loop ' + (i + 1));
      assert.ok(flight.tick < TICKS, yard.name);
      tapes.push(flight.seal());
    }
  }
});

test('portrait turns the lane and pointer/keyboard controls together', () => {
  for (const [w, h] of [[390, 844], [844, 390], [1440, 900], [320, 568]]) {
    const { world, direction, scale, cx, cy, portrait } = viewBox(w, h, 60, 80);
    const point = portrait ? world(cx, cy - 39 * scale) : world(cx + 39 * scale, cy);
    assert.ok(Math.hypot(point.x - EXIT.x, point.y - EXIT.y) < 1e-6);
    assert.deepEqual(portrait ? direction(0, -1) : direction(1, 0), { x: 1, y: 0 });
  }
});

test('the fleet can split the pickups and dock with an A in two loops', () => {
  const first = new Flight(yards[0]);
  while (!first.haul && first.tick < TICKS) aim(first, first.nuts[0]);
  while (first.ship.slot < 0 && first.tick < TICKS) aim(first, first.slots[0]);
  const second = new Flight(yards[0], [first.seal()]);
  while (!second.nuts[1].taken && second.tick < TICKS) aim(second, second.nuts[1]);
  while (second.obstacle && second.tick < TICKS) aim(second, second.slots[1]);
  while (!second.won && second.tick < TICKS) aim(second, EXIT);
  assert.ok(second.won);
  assert.equal(second.haul, 3);
  assert.equal(receipt(second).grade, 'A');
});

test('all the wrecks and tug renders resolve beside the lazy game module', async () => {
  for (const yard of yards) {
    for (const [, , parts] of yard.stacks) {
      for (const part of parts) assert.ok(artNames.includes(part), part);
    }
  }
  for (const name of artNames) {
    const file = new URL(artUrl(name));
    assert.equal((await readFile(file)).toString('ascii', 8, 12), 'WEBP', name);
  }
});

test('a stale tab cannot downgrade one yard or erase the best on another', t => {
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
  const first = [], stale = [];
  syncGrades(stale);
  syncGrades(first, 0, 'A');
  syncGrades(first, 1, 'B');
  syncGrades(stale, 0, 'C');
  syncGrades(stale, 2, 'A');
  const reopened = [];
  syncGrades(reopened);
  assert.deepEqual(reopened, ['A', 'B', 'A']);
  syncGrades(first);
  assert.deepEqual(first, reopened);
});
