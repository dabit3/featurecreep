import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, floors, claimTime, stepTime, slapTime, footprint, gap } from '../public/src/features/returns/run.js';

const keys = { u: 'up', d: 'down', l: 'left', r: 'right' };
function play(run, path) {
  for (const key of path) {
    run.press(keys[key]);
    assert.ok(run.hop, key + ' from ' + run.position);
    run.advance(run.hop.duration);
  }
  return run;
}

test('each department has a walkable path and a faster express route', () => {
  const routes = [
    ['ullluuurrruu', 'uurluuuu'],
    ['uuuuullddddlllluurruuulu', 'uuuuulldullulu'],
    ['uullluurrrrurruulllu', 'uurluuurluuu'],
    ['urrrruurruullluurrru', 'urruuulruruurrru'],
    ['llulluurrrrrrddrruuuuuullllddlluulu', 'llulruurluuuulu'],
    ['uurrrrrruurruuuullddllddlluulluurrrru', 'uurrrrrluuuurluuu'],
  ];
  assert.equal(routes.length, floors.length);
  for (const [index, floor] of floors.entries()) {
    const [safe, fast] = routes[index].map(path => play(new Run(floor), path));
    assert.equal(safe.status, 'won');
    assert.equal(safe.returns, 0);
    assert.equal(fast.status, 'won');
    assert.ok(fast.shortcuts > 0 && fast.returns >= fast.shortcuts);
    assert.ok(fast.time < floor.express && floor.express < safe.time, floor.name);
    fast.press('down');
    fast.advance(1);
    assert.equal(fast.position, fast.exit);
    assert.equal(fast.hop, null);
  }
});

test('the starting square already counts and the clerk cannot give you two tiles', () => {
  const r = play(new Run(floors[0]), 'ud');
  assert.equal(r.carrying, true);
  const start = r.position;
  play(r, 'u');
  assert.equal(r.events.at(-1).kind, 'full');
  assert.equal(r.cells[start], gap);
  assert.equal(r.returns, 2);
  play(r, 'u');
  r.press('up');
  assert.equal(r.hop.slap, true);
  assert.equal(r.carrying, false);
  assert.equal(r.cells[r.target], gap);
  r.advance(slapTime);
  assert.equal(r.cells[r.position], footprint);
  assert.equal(r.shortcuts, 1);
  r.press('right');
  assert.equal(r.hop, null);
});

test('walking off a claimed tile before it drops is sufficient', () => {
  const r = play(new Run(floors[0]), 'uurl');
  const tile = r.position;
  assert.deepEqual(r.landingZones, [tile - r.width]);
  r.advance(claimTime - .01);
  r.press('up');
  assert.equal(r.cells[tile], gap);
  r.advance(slapTime);
  assert.equal(r.status, 'running');
  assert.equal(r.deadline, null);
  assert.equal(r.events.at(-1).kind, 'slap');
  assert.equal(r.bridges.has(r.position), true);
  assert.deepEqual(r.landingZones, []);
});

test('ignoring the clerk drops the floor, and a dead-end slap is terminal', () => {
  const r = play(new Run(floors[0]), 'uurl');
  const limit = r.deadline;
  r.advance(claimTime + 2);
  assert.equal(r.time, limit);
  assert.equal(r.status, 'fell');
  assert.equal(r.carrying, false);
  assert.deepEqual(r.landingZones, []);
  assert.equal(r.cells[r.position], gap);
  const deadEnd = play(new Run({ map: ['E##S.'] }), 'lrr');
  assert.equal(deadEnd.status, 'stranded');
});

test('walls and empty gaps do not start the clock or wrap to the next row', () => {
  const r = new Run(floors[1]);
  r.press('right');
  r.press('left');
  r.advance(10);
  assert.equal(r.time, 0);
  assert.equal(r.status, 'ready');
  assert.equal(r.neighbor(7, 'left'), -1);
  assert.equal(r.neighbor(6, 'right'), -1);
});

test('mouse lines, held runs and buffered turns resolve independently of frame rate', () => {
  const r = new Run(floors[0]);
  r.walkTo(0);
  assert.equal(r.hop, null);
  r.walkTo(31);
  r.advance(stepTime * 2);
  assert.equal(r.position, 31);
  r.press('right');
  r.press('left');
  r.press('up');
  r.advance(stepTime * 2 + slapTime);
  assert.equal(r.shortcuts, 1);
  r.press('up', true);
  r.advance(4);
  assert.equal(r.status, 'won');
  assert.ok(Math.abs(r.time - (7 * stepTime + slapTime)) < 1e-8);
});

test('pausing clears queued moves without interrupting the current hop', () => {
  const r = new Run(floors[0]);
  r.press('up', true);
  r.press('right');
  r.stop();
  r.advance(1);
  assert.equal(r.steps, 1);
  assert.equal(r.hop, null);
});
