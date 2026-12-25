import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, records, handling } from '../public/src/features/wonky/run.js';
import { groceries, constrain, cartRadius } from '../public/src/features/wonky/floor.js';
import { inputFor, PushKeys } from '../public/src/features/wonky/controls.js';
import { groceryTarget } from '../public/src/features/wonky/market.js';

const desktop = ['bread', 'flour', [1240, 759], [1240, 492], 'cereal', [641, 472],
  [651, 157], 'melon', 'milk', 'exit'];
const portrait = ['bread', [68, 1130], [90, 915], [265, 916], 'flour', [704, 905],
  [704, 451], 'cereal', [704, 428], [704, 174], 'milk', 'melon', 'exit'];

function seeded() {
  let seed = 14;
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function tap(run, target, fps = 60) {
  const point = Array.isArray(target) ? { x: target[0], y: target[1] } :
    target === 'exit' ? run.floor.exit : run.floor.items.find(item => item.id === target);
  run.aim(point);
  for (let i = 0; i < 4 * fps && run.destination && run.phase === 'playing'; i++) run.tick(1 / fps);
  for (let i = 0; i < Math.floor(.15 * fps); i++) run.tick(1 / fps);
}

test('clean runs are possible with taps on both floor plans, even on the express clock', () => {
  for (const narrow of [false, true]) {
    for (const fps of [30, 60, 120]) {
      const run = new Run(narrow, true, () => .999);
      for (const target of narrow ? portrait : desktop) tap(run, target, fps);
      assert.equal(run.phase, 'won');
      assert.equal(run.load.length, 5);
      assert.equal(run.cans.length, 0);
      assert.ok(run.time < 22);
      const events = run.events.map(e => e.type);
      assert.equal(events.filter(type => type === 'drop').length, 5);
      assert.equal(events.at(-1), 'won');
      const previous = { best: 12, clean: 3 };
      assert.deepEqual(records(previous, run), { best: 12, clean: 4 });
    }
  }
});

test('the whole rendered grocery label targets its item, not the neighboring floor', () => {
  const run = new Run();
  const items = run.floor.items;
  const ctx = { measureText: () => ({ width: 149 }) };
  const bread = items.find(item => item.id === 'bread');
  for (const dx of [-85, 85]) {
    assert.equal(groceryTarget(ctx, items, 38, { x: bread.x + dx, y: bread.y + 22 }), bread);
  }
  const outside = { x: bread.x + 90, y: bread.y + 22 };
  assert.equal(groceryTarget(ctx, items, 38, outside), outside);
  const edge = { x: bread.x + 82, y: bread.y + 22 };
  tap(run, groceryTarget(ctx, items, 38, edge).id);
  assert.equal(run.load[0], bread);
  assert.equal(groceryTarget(ctx, items, 38, edge), edge);
});

test('tapping the back wall steers to reachable floor and releases the push', () => {
  for (const narrow of [false, true]) {
    const run = new Run(narrow);
    const { right, top } = run.floor;
    Object.assign(run.cart, { x: right - 80, y: top + 105 });
    tap(run, [right - 80, 0]);
    assert.equal(run.destination, null);
    assert.ok(run.cart.y >= top + cartRadius && run.cart.y < top + cartRadius + 16);
  }
});

test('express restocks the shelves, not the list, and keeps the shuffle when rotated', () => {
  const run = new Run(false, true, seeded());
  const order = run.floor.items.map(i => i.id);
  const standard = groceries.map(i => i.id);
  assert.notDeepEqual(order, standard);
  assert.deepEqual(new Set(order), new Set(standard));
  run.resize(true);
  assert.deepEqual(run.floor.items.map(i => i.id), order);
  assert.deepEqual(new Run().floor.items.map(i => i.id), standard);
});

test('letting go coasts to a stop; holding straight up fights a shuddering left pull', () => {
  const run = new Run();
  run.tick(5);
  assert.equal(run.time, 0);
  run.start();
  const samples = [];
  for (let i = 0; i < 60; i++) {
    run.tick(1 / 60, { x: 0, y: -1 });
    samples.push(run.cart.angle);
  }
  assert.ok(samples.every(a => a < 0));
  assert.ok(Math.max(...samples.slice(12)) - Math.min(...samples.slice(12)) > .15);
  assert.ok(run.cart.x < run.floor.start.x - 40);
  assert.ok(run.cart.y < run.floor.start.y - 240);
  for (let i = 0; i < 40; i++) run.tick(1 / 60);
  assert.ok(Math.hypot(run.cart.vx, run.cart.vy) < .1);
});

test('each of the 120 load orders changes steering at every pickup', () => {
  const pulls = [];
  function check(load) {
    const stats = handling(load);
    assert.ok(stats.pull > 1.29 * stats.amplitude);
    if (load.length === 5) pulls.push(stats.pull);
    for (const item of groceries.filter(g => !load.includes(g))) {
      const next = handling([...load, item]);
      for (const k of ['mass', 'moment', 'pull', 'frequency', 'amplitude', 'turnTime']) {
        assert.notEqual(next[k], stats[k], k);
      }
      check([...load, item]);
    }
  }
  check([]);
  assert.equal(pulls.length, 120);
  assert.ok(Math.max(...pulls) > 2 * Math.min(...pulls));
  assert.ok(handling([groceries[0], groceries[4]]).pull > handling([groceries[4], groceries[0]]).pull);
});

test('one clip spills exactly 200 tins; they pursue the cart around shelving through checkout', () => {
  const run = new Run(false, false, seeded());
  for (const stop of ['bread', 'flour', [1110, 605], [1210, 440], 'cereal', [640, 469],
    [640, 171], 'melon', 'milk', 'exit']) tap(run, stop);
  assert.equal(run.cans.length, 200);
  assert.equal(run.phase, 'won');
  assert.equal(run.events.filter(e => e.type === 'spill').length, 1);
  assert.ok(run.events.some(e => e.type === 'kick'));
  assert.ok(run.cans.filter(c => Math.hypot(c.x - run.cart.x, c.y - run.cart.y) < 190).length > 120);
  assert.ok(run.cans.every(c => c.spin > 1 && c.z === 0));
  assert.deepEqual(records({}, run), { best: run.time, clean: 0 });
});

test('every display can break once and only once, including simultaneous piles', () => {
  for (const narrow of [true, false]) {
    const run = new Run(narrow, false, seeded());
    run.start();
    for (const [i, stack] of run.floor.displays.entries()) {
      Object.assign(run.cart, { x: stack.x, y: stack.y });
      run.tick(.033);
      assert.equal(stack.broken, true);
      assert.equal(run.cans.length, (i + 1) * 200);
      run.tick(.05);
      assert.equal(run.cans.length, (i + 1) * 200);
    }
    assert.ok(run.cans.some(can => can.z > 20));
    assert.ok(run.cans.every(c => Number.isFinite(c.x + c.y + c.vx + c.vy)));
  }
});

test('a premature checkout never wins, closure is final, retry has no leftover soup', () => {
  const run = new Run(false, false, seeded());
  run.start();
  Object.assign(run.cart, run.floor.exit);
  run.tick(.01);
  assert.equal(run.events.at(-1).type, 'short');
  for (const item of run.floor.items) {
    Object.assign(run.cart, { x: item.x, y: item.y });
    run.tick(.1);
  }
  assert.equal(run.full, true);
  assert.equal(run.phase, 'playing');
  run.tick(46);
  Object.assign(run.cart, run.floor.exit);
  run.tick(.2);
  assert.equal(run.phase, 'closed');
  assert.equal(run.events.at(-1).type, 'closed');
  assert.equal(run.remaining, 0);
  assert.deepEqual(records({}, run), {});
  const fresh = new Run();
  assert.equal(fresh.remaining, 45);
  assert.equal(fresh.phase, 'ready');
  assert.equal(fresh.load.length + fresh.cans.length, 0);
});

test('a rotation preserves the basket, timer and pursuing cans without trapping the cart', () => {
  const run = new Run(false, false, seeded());
  for (const stop of ['bread', 'flour', [1110, 605]]) tap(run, stop);
  const time = run.time;
  const original = run.cans;
  for (const narrow of [true, false]) {
    run.resize(narrow);
    assert.equal(run.cans, original);
    assert.equal(run.cans.length, 200);
    assert.deepEqual(run.load.map(i => i.id), ['bread', 'flour']);
    assert.equal(run.floor.items.filter(i => i.collected).length, 2);
    assert.equal(run.floor.displays.filter(d => d.broken).length, 1);
    assert.equal(run.time, time);
    const copy = { ...run.cart };
    constrain(copy, run.floor, cartRadius);
    assert.deepEqual(copy, run.cart);
  }
});

test('braking suspends steering without forgetting directions still held on release', () => {
  const held = new PushKeys();
  held.press('KeyW', 'up', 0);
  held.press('Space', 'brake', 180);
  assert.deepEqual(held.read(300), { x: 0, y: 0 });
  held.release('Space');
  assert.deepEqual(held.read(301), { x: 0, y: -1 });
  held.press('Space', 'brake', 400);
  held.release('KeyW');
  held.press('KeyA', 'left', 410);
  assert.deepEqual(held.read(425), { x: 0, y: 0 });
  held.release('Space');
  assert.deepEqual(held.read(430), { x: -1, y: 0 });
});

test('key text takes priority; physical codes pair releases across layout and modifier changes', () => {
  assert.equal(inputFor({ key: 'a', code: 'KeyQ' }).action, 'left');
  assert.equal(inputFor({ key: 'w', code: 'KeyA' }).action, 'up');
  assert.equal(inputFor({ key: 'p', code: 'KeyW' }).action, 'pause');
  assert.equal(inputFor({ key: 'ц', code: 'KeyW' }).action, 'up');
  assert.equal(inputFor({ code: 'ArrowUp' }).action, 'up');
  const held = new PushKeys();
  for (const event of [{ key: 'W', code: 'KeyZ' }, { key: 'ع', code: 'ArrowUp' }, { key: 'D' }]) {
    const { action, physical } = inputFor(event);
    held.press(physical, action, 0);
  }
  assert.deepEqual(held.read(120), { x: 1, y: -1 });
  held.release(inputFor({ key: 'z', code: 'KeyZ' }).physical);
  assert.deepEqual(held.read(150), { x: 1, y: -1 });
  held.release(inputFor({ key: 'ArrowUp', code: 'ArrowUp' }).physical);
  held.release(inputFor({ key: 'd' }).physical);
  assert.deepEqual(held.read(151), { x: 0, y: 0 });
  held.press('KeyA', 'left', 160);
  held.release('KeyA');
  assert.deepEqual(held.read(180), { x: -1, y: 0 });
  assert.deepEqual(held.read(250), { x: 0, y: 0 });
});
