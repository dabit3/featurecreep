import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, fields, flightTime, harvest } from '../public/src/features/splashes/crossing.js';

test('light gusts fade; sustained wind makes a permanent course for both whales', () => {
  const c = new Crossing(fields[0]);
  c.step(.18, true);
  assert.ok(c.power > 0);
  assert.equal(c.tip, 0);
  c.step(1, false);
  assert.equal(c.phase, 'ready');
  assert.equal(c.power, 0);
  c.aim = 12;
  c.step(.6, true);
  const cut = c.points.slice();
  assert.ok(cut.length > 10);
  c.aim = -12;
  c.step(1.3, true);
  assert.equal(c.x(c.calf), 0);
  assert.deepEqual(c.points.slice(0, cut.length), cut);
  assert.ok(c.x(c.mother) > 0);
  assert.ok(c.x(c.tip) < c.x(c.mother));
  c.step(1.6, true);
  assert.ok(c.x(c.calf) > 0);
});

test('recovery catches an unaided calf; a tailwind buys time without changing aim', () => {
  const c = new Crossing(fields[0]);
  c.aim = 12;
  c.step(6, true);
  const margin = c.safety;
  assert.ok(margin > 0 && margin < 1.2);
  assert.ok(c.turn(-1));
  assert.ok(c.spin < 0);
  c.step(2, true);
  assert.equal(c.aim, 12);
  assert.ok(c.safety > margin + 1);
  c.step(7, false);
  assert.equal(c.reason, 'calf');
  const time = c.time;
  c.step(1, true);
  assert.equal(c.time, time);
});

test('cutting straight strands the mother at the barn, even with a late turn', () => {
  const c = new Crossing(fields[0]);
  c.step(6.9, true);
  assert.ok(c.tip > 76);
  c.turn(1);
  c.step(2, true);
  assert.equal(c.reason, 'barn');
});

test('the mill warns while there is still uncut wheat to turn through', () => {
  const c = new Crossing(fields[0]);
  c.step(2, true);
  assert.equal(c.threat, undefined);
  c.step(1.35, true);
  assert.equal(c.threat.kind, 'barn');
  assert.ok(c.ahead.z - c.tip > 25);
  assert.ok(c.turn(1));
  assert.equal(c.threat, undefined);
});

test('Curve takes the reachable gap when approaching the Rosewater barn from the left', () => {
  const c = new Crossing(fields[2]);
  c.aim = -26;
  c.step(2, true);
  assert.equal(c.threat.kind, 'barn');
  assert.ok(c.turn(1));
  c.step(4, true);
  assert.equal(c.nextRow, 1);
  assert.equal(c.phase, 'running');
  assert.ok(c.x(48) > -16 && c.x(48) < -10);
});

test('a lull just before a row does not resolve the obstacle on an uncut path', () => {
  const c = new Crossing(fields[0]);
  c.step(2.35, true);
  c.step(1.5, false);
  assert.equal(c.tip, fields[0].rows[0].z - 4);
  assert.equal(c.mother, c.tip);
  assert.equal(c.nextRow, 0);
  c.turn(-1);
  c.step(.35, true);
  assert.equal(c.nextRow, 1);
});

test('steering outside the farm or missing the pennants loses the harvest', () => {
  const edge = new Crossing({ ...fields[0], rows: [] });
  edge.aim = 60;
  edge.step(10, true);
  assert.equal(edge.reason, 'edge');
  const rocks = new Crossing({ ...fields[0], rows: [], inlet: 31 });
  for (let i = 0; i < 7; i++) {
    rocks.step(3, true);
    rocks.turn(-1);
  }
  assert.equal(rocks.reason, 'shore');
  assert.equal(rocks.splashes, 0);
});

test('a clockwise turn clears the barn and two distinct landings precede the win', () => {
  const c = new Crossing(fields[0]);
  c.step(3.25, true);
  const before = c.points.slice();
  assert.ok(c.turn(1));
  assert.ok(c.aim > 0 && c.spin > 0);
  assert.equal(c.turn(-1), false);
  c.step(3, true);
  assert.deepEqual(c.points.slice(0, before.length), before);
  c.turn(-1);
  c.step(6, true);
  c.turn(-1);
  c.step(4, true);
  assert.ok(c.leaps[0] > 0);
  assert.equal(c.splashes, 0);
  c.step(1, false);
  assert.equal(c.splashes, 1);
  assert.equal(c.phase, 'running');
  c.step(2.5, false);
  assert.ok(c.leaps[1] - c.leaps[0] >= flightTime);
  assert.equal(c.splashes, 2);
  c.step(2, false);
  assert.equal(c.phase, 'won');
});

test('each field is navigable with timed mill turns, including reproducible fresh fields', () => {
  assert.deepEqual(harvest(600), harvest(600));
  assert.notDeepEqual(harvest(600).rows, harvest(601).rows);
  for (const f of [...fields, ...Array.from({ length: 80 }, (_, i) => harvest(153514 * (i + 1)))]) {
    const c = new Crossing(f);
    let target = 0;
    for (let i = 0; i < 1500 && !['lost', 'won'].includes(c.phase); i++) {
      c.step(.04, true);
      if (c.safety < 1.05 && !c.boost) c.turn(-1);
      if (target <= f.rows.length && c.tip >= (f.rows[target]?.z ?? f.length) - 31 && c.turn(1)) target++;
    }
    assert.equal(c.phase, 'won', f.name + ' ' + f.seed + ': ' + c.reason);
  }
});
