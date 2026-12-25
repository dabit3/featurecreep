import assert from 'node:assert/strict';
import test from 'node:test';
import { Crossing, arcPoint, dock, limits, message, platforms, trajectory, updateRecords }
  from '../public/src/features/canyon/crossing.js';
import { bindControls, binding } from '../public/src/features/canyon/controls.js';

function settle(game, fps = 60) {
  while (!game.ground && game.active) game.advance(1 / fps);
}

function leap(game, index) {
  assert.ok(game.jump(platforms[index]));
  settle(game);
  assert.equal(game.ground, platforms[index]);
}

test('the full bridge is idle until a reachable takeoff; guides predict the landing', () => {
  const game = new Crossing();
  assert.equal(platforms.map(p => p.glyph).join(''), message);
  assert.equal(message, 'PLEASEWAIT...');
  assert.equal(game.jump(dock), false);
  game.advance(60);
  assert.equal(game.phase, 'ready');
  assert.equal(game.charge, 100);
  const arc = trajectory(game.x, game.y, platforms[2]);
  const apex = arcPoint(game.x, game.y, arc, .5);
  game.jump(platforms[2]);
  game.advance(arc.duration / 2);
  assert.ok(Math.abs(game.x - apex[0]) < .001 && Math.abs(game.y - apex[1]) < .001);
  settle(game);
  assert.equal(game.ground, platforms[2]);
  assert.equal(game.letters, 10);
});

test('erase on takeoff, not on arrival, including backtracking and an actual fall through the gap', () => {
  const events = [];
  const game = new Crossing('standard', (name, p) => events.push([name, p?.id]));
  leap(game, 2);
  assert.ok(game.jump(platforms[1]));
  assert.deepEqual(events.slice(-2), [['erase', 2], ['jump', 2]]);
  assert.equal(game.letters, 9);
  settle(game);
  assert.equal(game.ground.id, 1);
  assert.equal(game.jump(platforms[2]), false);
  game.move(1);
  game.jump();
  game.release();
  game.advance(.15);
  game.move(0);
  assert.ok(Math.abs(game.x - platforms[2].x) < 10);
  game.advance(1);
  assert.equal(game.phase, 'fall');
  const retry = new Crossing();
  assert.equal(retry.letters, 10);
  assert.ok(retry.canReach(platforms[2]));
});

test('quick jumps use all ten letters, held jumps skip one and win at multiple frame rates', () => {
  for (const fps of [20, 30, 60, 90, 120, 144]) {
    const slow = new Crossing();
    for (let i = 1; i <= 10; i++) {
      slow.jump();
      slow.release();
      settle(slow, fps);
      assert.equal(slow.ground.id, i);
    }
    assert.equal(slow.letters, 1);
    slow.jump();
    assert.equal(slow.phase, 'dots');
    assert.equal(slow.letters, 0);
    const fast = new Crossing('overclock');
    for (let i = 2; i <= 14; i += 2) {
      fast.jump();
      settle(fast, fps);
      fast.release();
      assert.equal(fast.ground.id, i);
    }
    assert.equal(fast.phase, 'won');
    assert.equal(fast.letters, 5);
    assert.ok(fast.charge > 0);
  }
});

test('the three dots are reusable and a single spared letter keeps the bridge alive', () => {
  const game = new Crossing();
  for (const index of [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 11, 13, 14]) leap(game, index);
  assert.equal(game.letters, 1);
  assert.equal(game.phase, 'won');
  game.advance(60);
  assert.ok(game.charge > 0);
  assert.equal(game.jump(), false);
});

test('the battery drains while standing still and expires even during the last arc', () => {
  for (const mode of Object.keys(limits)) {
    const game = new Crossing(mode);
    for (const index of [1, 4, 6, 8, 10, 11]) leap(game, index);
    game.advance(limits[mode] - game.elapsed - .1);
    assert.ok(game.jump(dock));
    game.advance(1);
    assert.equal(game.phase, 'empty');
    assert.equal(game.charge, 0);
    assert.equal(game.elapsed, limits[mode]);
  }
});

test('coyote takeoffs still consume the departing letter; jumping too late falls', () => {
  for (const late of [false, true]) {
    const game = new Crossing();
    leap(game, 1);
    game.move(1);
    while (game.ground) game.advance(1 / 120);
    game.advance(late ? .12 : .06);
    game.move(0);
    assert.equal(game.jump(platforms[3]), !late);
    assert.equal(game.erased.has(1), !late);
    game.advance(1);
    assert.equal(game.phase, late ? 'fall' : 'running');
  }
});

test('a buffered tap leaves immediately on landing, but an early second press expires', () => {
  for (const buffered of [false, true]) {
    const game = new Crossing();
    game.jump();
    game.release();
    game.advance(buffered ? .37 : .15);
    game.jump();
    game.release();
    game.advance(1);
    assert.equal(game.ground.id, buffered ? 2 : 1);
    assert.equal(game.jumps, buffered ? 2 : 1);
  }
});

test('diving cuts a long jump short to land on the letter below', () => {
  const game = new Crossing();
  game.dive();
  assert.equal(game.phase, 'ready');
  game.jump(platforms[2]);
  game.advance(.38);
  game.dive();
  settle(game);
  assert.equal(game.ground.id, 1);
  assert.ok(game.elapsed < .6);
});

test('records retain independent bests across crossings', () => {
  const game = new Crossing();
  for (const i of [1, 4, 6, 8, 10, 11, 14]) leap(game, i);
  const best = updateRecords(null, game);
  assert.deepEqual(best, { time: game.elapsed, charge: game.charge, used: 5 });
  assert.deepEqual(updateRecords({ time: 12, charge: 5, used: 4 }, game), { ...best, used: 4 });
});

test('typed keys win over keyboard position; keyup pairs by physical code across layout changes', () => {
  const a = binding({ key: 'A', code: 'KeyQ' });
  assert.equal(a.action, 'left');
  assert.equal(binding({ key: 'q', code: 'KeyQ' }).id, a.id);
  assert.equal(binding({ key: 'W', code: 'KeyA' }).action, 'jump');
  assert.equal(binding({ key: 'z', code: 'KeyW' }).action, 'jump');
  assert.equal(binding({ key: 'Unidentified', code: 'KeyD' }).action, 'right');
  assert.equal(binding({ key: 'ArrowUp' }).action, 'jump');
  assert.equal(binding({ key: 's', code: 'KeyJ' }).action, 'dive');
  assert.equal(binding({ code: 'ArrowDown' }).action, 'dive');
  assert.equal(binding({ key: ' ', code: 'Space' }).action, 'jump');
});

test('click-only controls take a step, release, and can cross without pointer or key events', t => {
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => timers.push({ callback, delay }));
  const game = new Crossing();
  const buttons = {};
  const get = name => buttons[name] ??= Object.assign(new EventTarget(), { toggleAttribute() {} });
  bindControls({ get, view: { canvas: new EventTarget() }, play: input => input(game) });
  const click = name => {
    get(name).dispatchEvent(new Event('click'));
    const timer = timers.shift();
    if (timer) {
      game.advance(timer.delay / 1000);
      timer.callback();
    }
    settle(game);
  };
  const start = game.x;
  click('right');
  assert.ok(game.x > start + 10);
  assert.equal(game.direction, 0);
  click('left');
  assert.ok(Math.abs(game.x - start) < .01);
  for (let i = 0; i < 7; i++) click('jump');
  assert.equal(game.phase, 'won');
  assert.equal(game.letters, 5);
});
