import test from 'node:test';
import assert from 'node:assert/strict';
import { Town, shifts, fallTime, warning, complaintLimit } from '../public/src/features/flurry/town.js';
import { Stroke, lane, shortcut, physical } from '../public/src/features/flurry/motion.js';

function deliver(town, roof) {
  town.aim = roof;
  while (town.playing && town.promised(roof) < town.target[roof]) {
    town.shake();
    town.tick(.43);
  }
  assert.ok(town.exact(roof));
}

test('a falling cm reserves the right order even if the mayor changes aim', () => {
  const events = [];
  const town = new Town((name, roof) => events.push([name, roof]));
  town.aim = 2;
  for (let i = 0; i < 5; i++) town.shake();
  town.aim = 0;
  town.shake();
  assert.equal(town.promised(2), 5);
  assert.equal(town.exact(2), false);
  assert.equal(town.depth[2], 0);
  town.tick(fallTime);
  assert.equal(town.exact(2), true);
  assert.deepEqual(town.depth, [1, 0, 5]);
  assert.deepEqual(events.filter(([name]) => name === 'exact'), [['exact', 2]]);
});

test('brushing only removes overshoot, including in-flight cm, without refunding approval', () => {
  const town = new Town();
  deliver(town, 1);
  deliver(town, 0);
  const score = town.approval;
  town.shake();
  assert.equal(town.exact(0), false);
  town.tick(fallTime);
  town.shake();
  assert.equal(town.promised(0), 8);
  town.tap();
  assert.equal(town.exact(0), true);
  assert.equal(town.approval, score - 4);
  assert.equal(town.phase, 'playing');
  town.aim = 2;
  for (let i = 0; i < 6; i++) town.shake();
  town.brush();
  assert.equal(town.exact(2), false);
  town.tick(fallTime);
  assert.equal(town.phase, 'shift');
  assert.equal(town.excess, 3);
  assert.deepEqual(town.depth, [6, 8, 5]);
});

test('the last roof cannot check out early; a final brush can finish a shift', () => {
  const town = new Town();
  deliver(town, 0);
  deliver(town, 1);
  town.aim = 2;
  for (let i = 0; i < 6; i++) town.shake();
  town.tick(fallTime);
  assert.equal(town.phase, 'playing');
  town.brush();
  assert.equal(town.phase, 'shift');
  town.tick(80);
  assert.equal(town.complaints, 0);
  town.advance();
  assert.equal(town.excess, 1);
  assert.deepEqual(town.depth, [0, 0, 0]);
});

test('a coalesced motion leaves time to heed the creak; sustained force tips the aimed house', () => {
  const events = [];
  const town = new Town(name => events.push(name));
  for (let i = 0; i < 7; i++) town.shake(1);
  assert.ok(town.strain >= warning);
  assert.ok(events.includes('creak'));
  assert.equal(town.phase, 'playing');
  town.tick(3);
  assert.equal(town.strain, 0);
  assert.equal(town.danger, 0);
  town.aim = 0;
  for (let i = 0; i < 20; i++) {
    town.shake(1);
    town.tick(.06);
  }
  assert.equal(town.tipped, 0);
  assert.equal(town.phase, 'tipped');
  assert.equal(events.filter(e => e === 'tipped').length, 1);
  assert.deepEqual(town.flakes, []);
  town.advance();
  assert.equal(town.phase, 'ready');
  assert.equal(town.tipped, -1);
  assert.equal(town.excess, 0);
  assert.equal(town.time, 0);
});

test('the inspector waits for play, gives notice, accepts a rescue and files three strikes', () => {
  const events = [];
  const town = new Town(name => events.push(name));
  town.tick(120);
  assert.equal(town.complaints, 0);
  town.wake();
  town.tick(town.patience - 2);
  assert.ok(town.writing);
  town.shake();
  assert.equal(town.writing, false);
  deliver(town, 0);
  const score = town.approval;
  town.tick(town.patience);
  assert.equal(town.approval, score - 8);
  assert.ok(town.slip > 0);
  town.tick(4);
  assert.equal(town.slip, 0);
  for (let i = 1; i < complaintLimit; i++) {
    town.tick(town.patience - 2);
    town.tick(2);
  }
  assert.equal(events.filter(e => e === 'filed').length, 3);
  assert.ok(events.includes('writing'));
  assert.equal(town.phase, 'dismissed');
  town.advance();
  assert.equal(town.complaints, 0);
  assert.equal(town.slip, 0);
});

test('three increasingly hard, shuffled shifts award the Golden Shovel, then reset', () => {
  const town = new Town(undefined, () => 0);
  let patience = Infinity;
  for (const [index, { orders }] of shifts.entries()) {
    assert.equal(town.shift, index);
    assert.ok(town.patience < patience);
    patience = town.patience;
    assert.deepEqual([...town.target].sort(), [...orders].sort());
    if (index) assert.notDeepEqual(town.target, orders);
    for (const i of [2, 1, 0]) deliver(town, i);
    if (index < 2) {
      assert.equal(town.phase, 'shift');
      const progress = town.approval;
      town.advance();
      assert.equal(town.approval, progress);
    }
  }
  assert.equal(town.phase, 'won');
  assert.equal(town.approval, 100);
  town.advance();
  assert.equal(town.approval, 0);
  assert.equal(town.shift, 0);
});

test('steering from an exact roof neither adds snow nor counts as a tap', () => {
  const town = new Town();
  deliver(town, 0);
  const stroke = new Stroke(.229, .5, 0);
  const pulse = roof => {
    town.aim = roof;
    town.shake();
  };
  stroke.move(.5, .5, 250, pulse);
  stroke.move(.771, .47, 370, pulse);
  assert.equal(stroke.isTap(380), false);
  assert.equal(town.excess, 0);
  assert.deepEqual(town.flakes, []);
  stroke.move(.771, .32, 510, pulse);
  town.tick(fallTime);
  assert.deepEqual(town.depth, [6, 0, 1]);
});

test('drag energy follows the pointer across roofs, with stronger forces on reversals', () => {
  assert.deepEqual([.01, .5, .99].map(lane), [0, 1, 2]);
  const stroke = new Stroke(.2, .4, 0);
  const hits = [];
  const pulse = (...args) => hits.push(args);
  stroke.move(.2, .54, 220, pulse);
  assert.equal(stroke.isTap(230), false);
  assert.equal(hits[0][0], 0);
  stroke.move(.52, .54, 320, pulse);
  stroke.move(.52, .4, 420, pulse);
  stroke.move(.79, .4, 500, pulse);
  stroke.move(.79, .54, 545, pulse);
  stroke.move(.79, .4, 575, pulse);
  assert.deepEqual([...new Set(hits.map(([i]) => i))], [0, 1, 2]);
  assert.ok(hits.at(-1)[1] > hits[0][1]);
  assert.equal(hits.at(-1)[2], -1);
  const soft = new Stroke(.75, .2, 0);
  soft.move(.75, .21, 90, assert.fail);
  assert.ok(soft.isTap(200));
  soft.move(.75, .4, 2300, assert.fail);
  assert.equal(soft.isTap(2301), false);
});

test('a short touch stroke survives slow event delivery without becoming two shakes', () => {
  for (const times of [[30, 60, 90, 120], [130, 400, 550, 800], [800]]) {
    const stroke = new Stroke(.25, .5, 0);
    const roofs = [];
    times.forEach((time, i) => stroke.move(.25, .5 - .18 * (i + 1) / times.length, time, roof => roofs.push(roof)));
    assert.deepEqual(roofs, [0]);
  }
});

test('logical controls and physical fallbacks pair a keyup even when the legend changes', () => {
  assert.equal(shortcut({ key: 'A', code: 'KeyQ' }), 'left');
  assert.equal(shortcut({ key: 'ф', code: 'KeyA' }), 'left');
  assert.equal(shortcut({ key: 'в', code: 'KeyD' }), 'right');
  assert.equal(shortcut({ code: 'ArrowUp' }), 'shake');
  assert.equal(shortcut({ key: ' ', code: 'Unidentified' }), 'shake');
  assert.equal(shortcut({ key: 'Unidentified', code: 'Space' }), 'shake');
  assert.equal(shortcut({ key: 'ArrowDown' }), 'brush');
  assert.equal(shortcut({ key: 'constructor' }), null);
  assert.equal(physical({ key: 'A', code: 'KeyQ' }), physical({ key: 'q', code: 'KeyQ' }));
  assert.equal(physical({ key: 'D' }), physical({ key: 'd', code: 'Unidentified' }));
});
