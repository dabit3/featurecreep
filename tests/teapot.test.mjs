import test from 'node:test';
import assert from 'node:assert/strict';
import { CARGO, TOLL, Voyage, distance } from '../public/src/features/teapot/voyage.js';
import { Harbour } from '../public/src/features/teapot/scene.js';

test('waiting to aim is safe; missing a sail starts the current but not the heat', () => {
  const run = new Voyage();
  const [honey] = run.ships;
  run.advance(60, 0, false);
  assert.equal(run.time, 0);
  assert.equal(honey.x, 0);
  run.advance(1, -1, true);
  assert.equal(run.pressure, 1);
  assert.ok(honey.x > 0 && honey.y > 0);
  assert.equal(honey.heat, 0);
  assert.equal(honey.wind, 0);
  const events = run.advance(60, -1, false);
  assert.ok(events.includes('warning'));
  assert.equal(run.pressure, 0);
  assert.equal(run.result, 'wreck');
  assert.equal(run.failed, honey);
  assert.ok(distance(honey, honey.reefs[0]) < 1);
  assert.equal(run.paid, 0);
});

test('steam fills only the targeted sail and turns it against the current', () => {
  const run = new Voyage();
  const [honey, mint] = run.ships;
  run.advance(.75, 0, true);
  assert.equal(honey.wind, 1);
  assert.equal(mint.wind, 0);
  assert.ok(honey.speed > mint.speed);
  for (let i = 1; i < 6; i++) run.advance(.75, i % 3, true);
  assert.ok(honey.x > .25 && honey.y < -.2);
  assert.ok(mint.y > 0);
  assert.ok(distance(honey, honey.reefs[0]) > 1);
});

test('partial lumps no longer count, sustained steam accelerates loss, cooling never restores cargo', () => {
  const run = new Voyage();
  const [honey, mint] = run.ships;
  run.advance(1.5, 0, true);
  assert.equal(honey.whole, CARGO);
  assert.deepEqual(run.advance(.25, 0, true), ['melt']);
  assert.equal(honey.whole, CARGO - 1);
  assert.ok(honey.melt > 0 && honey.melt < .1);
  const start = honey.melt;
  run.advance(.25, 0, true);
  const middle = honey.melt;
  run.advance(.25, 0, true);
  assert.ok(honey.melt - middle > middle - start);
  const { heat, melt } = honey;
  run.advance(1, 1, true);
  assert.ok(honey.heat < heat && mint.heat > 0);
  assert.equal(honey.melt, melt);
  run.advance(1, -1, false);
  assert.ok(honey.heat < heat - .5);
  assert.equal(honey.whole, CARGO - 1);
});

test('a ship short of its own toll ends the run even if the convoy has enough', () => {
  const run = new Voyage();
  const events = run.advance(30, 1, true);
  assert.equal(events.filter(event => event === 'melt').length, 3);
  assert.equal(run.result, 'short');
  assert.equal(run.failed, run.ships[1]);
  assert.equal(run.failed.whole, TOLL - 1);
  assert.ok(run.spare > TOLL * 3);
  assert.equal(run.paid, 0);
  const { time } = run;
  assert.deepEqual(run.advance(10, 2, true), []);
  assert.equal(run.time, time);
});

test('alternating sails beats both tides, paying four per cutter exactly once', () => {
  for (const gale of [false, true]) {
    const run = new Voyage(gale);
    let stamps = 0;
    for (let i = 0; i < 70 && !run.result; i++) {
      const events = run.advance(.75, i % 3, true);
      stamps += events.filter(event => event === 'paid').length;
      assert.equal(run.paid, stamps * TOLL);
      assert.equal(run.ships.filter(ship => ship.docked).length, stamps);
      if (stamps) assert.equal(run.lastPaid.dockedAt, Math.max(...run.ships.map(s => s.dockedAt ?? 0)));
      if (stamps < 3) assert.notEqual(run.result, 'safe');
    }
    assert.equal(run.result, 'safe');
    assert.equal(run.paid, 12);
    assert.equal(run.spare, 6);
    assert.ok(run.ships.every(s => s.aboard === 2 && s.x === 1));
    assert.deepEqual(run.advance(60, 0, true), []);
    assert.equal(run.spare, 6);
  }
});

test('a cutter with exactly four intact lumps may enter, leaving no change', () => {
  const run = new Voyage();
  const [honey] = run.ships;
  honey.x = .999;
  honey.melt = 1.6;
  assert.equal(honey.whole, TOLL);
  assert.deepEqual(run.advance(.5, 1, true), ['paid']);
  assert.equal(honey.aboard, 0);
  assert.equal(run.paid, TOLL);
  assert.equal(run.result, null);
});

test('each moving sail can be aimed at even when two are near the same bearing', () => {
  const run = new Voyage();
  const chart = Object.assign(Object.create(Harbour.prototype), {
    pivot: { x: 63, y: 362 }, unit: 84, gap: 210, start: 132, end: 340, first: 180,
  });
  for (let i = 0; i < 30 && !run.result; i++) {
    for (const ship of run.ships.filter(s => !s.docked)) {
      const { x, y } = chart.sail(ship);
      assert.equal(chart.aim(run.ships, x, y).target, ship.index);
    }
    run.advance(.75, i % 3, true);
  }
});
