import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, extent, passes, sounds, surface, tick } from '../public/src/features/bottled/crossing.js';
import { framing } from '../public/src/features/bottled/landscape.js';

function advance(g, seconds, direction = 0) {
  for (let n = 0; n < Math.round(seconds / tick); n++) g.step(direction);
}

function bottle(g, ...order) {
  for (const kind of order) assert.equal(g.use(g.pass.sources.indexOf(kind)), true);
}

test('the three bottles start empty; the first catch unlocks the rim, not a road', () => {
  const calls = [];
  const g = new Crossing((name, data) => calls.push([name, data?.kind]));
  advance(g, 30, 1);
  assert.equal(g.elapsed, 0);
  assert.deepEqual(g.slots, ['empty', 'empty', 'empty']);
  assert.equal(g.use(2), false);
  assert.equal(g.use(0), true);
  assert.equal(g.slots[0], 'full');
  advance(g, 1, 1);
  assert.ok(g.player.x < 0);
  assert.equal(g.groundAt(2), null);
  assert.equal(g.use(0), true);
  assert.equal(g.use(0), false);
  assert.equal(g.roads.length, 1);
  assert.equal(extent(g.roads[0]), 0);
  advance(g, .5);
  assert.equal(extent(g.roads[0]), 1);
  assert.deepEqual(calls.filter(([name]) => ['catch', 'pour'].includes(name)),
    [['catch', 'whale'], ['pour', 'whale']]);
});

test('pour order controls height, surface, length and decay, independent of catch order', () => {
  const g = new Crossing();
  g.enter(3);
  bottle(g, 'bird', 'record', 'door');
  assert.deepEqual(g.slots, ['full', 'full', 'full']);
  bottle(g, 'door', 'bird', 'record');
  const [slab, steps, slide] = g.roads;
  assert.ok(slab.age > steps.age && steps.age > slide.age);
  advance(g, 1.2);
  assert.equal(g.groundAt(3).kind, 'door');
  assert.equal(surface(slab, .1), surface(slab, .98));
  assert.ok(surface(steps, .6) > surface(steps, .3));
  assert.equal(slide.y, sounds.bird.rise);
  assert.equal(surface(slide, 1), 0);
  assert.ok(slab.life > steps.life && steps.life > slide.life);
  advance(g, 6);
  assert.equal(g.groundAt(12), null);
  assert.equal(g.groundAt(1).kind, 'door');
  g.retry();
  assert.deepEqual(g.slots, ['full', 'full', 'full']);
  assert.equal(g.roads.length, 0);
});

test('whale waves move underfoot and fade; waiting and falling both return the poured sound', () => {
  const messages = [];
  const g = new Crossing(name => messages.push(name));
  bottle(g, 'whale', 'whale');
  advance(g, 1.3, 1);
  advance(g, .3);
  const { x, y } = g.player;
  advance(g, .33);
  assert.notEqual(y, g.player.y);
  assert.equal(g.player.y, g.groundAt(x).height);
  advance(g, sounds.whale.life);
  assert.equal(g.falls, 1);
  assert.ok(messages.includes('returned'));
  assert.equal(g.slots[0], 'full');
  bottle(g, 'whale');
  advance(g, sounds.whale.life + .2);
  assert.equal(g.phase, 'ready');
  assert.equal(g.slots[0], 'full');
  assert.ok(messages.includes('faded'));
});

test('a jumping start and a bell in the wrong place cannot climb a high rim', () => {
  const g = new Crossing();
  g.enter(2);
  bottle(g, 'whale', 'bell', 'bell', 'whale');
  advance(g, 3.1, 1);
  g.jump();
  advance(g, 2, 1);
  assert.equal(g.index, 2);
  assert.equal(g.notes, 0);
  assert.equal(g.falls, 1);
  assert.deepEqual(g.slots, ['full', 'full', 'empty']);
});

const routes = [
  [['whale'], [2.8]],
  [['bird', 'door'], [2.3]],
  [['whale', 'bell'], [11.5]],
  [['door', 'bird', 'record'], [6.7, 13.5]],
  [['bird', 'whale', 'bell'], [6.5, 16.4]],
];
test('jumping as soon as the bell cue appears reaches both high rims', () => {
  for (const index of [2, 4]) {
    const g = new Crossing();
    g.enter(index);
    bottle(g, ...g.pass.sources);
    bottle(g, ...routes[index][0]);
    let approached = false;
    let jumped = false;
    for (let n = 0; n < 8 / tick && g.playing; n++) {
      if (g.player.ground === 'bell' && !g.atLaunchPoint && !jumped) approached = true;
      if (g.atLaunchPoint && !jumped) {
        assert.ok(approached);
        g.jump();
        jumped = true;
      }
      g.step(1);
    }
    assert.ok(jumped);
    assert.equal(g.phase, index === 4 ? 'won' : 'across');
  }
});

for (const encore of [false, true]) {
  test('all five notes and flags are attainable in ' + (encore ? 'encore' : 'normal play'), () => {
    const calls = [];
    const g = new Crossing(name => calls.push(name), encore);
    for (const [i, [order, jumps]] of routes.entries()) {
      assert.equal(g.index, i);
      bottle(g, ...g.pass.sources);
      bottle(g, ...order);
      let nextJump = 0;
      for (let n = 0; n < 8 / tick && g.playing; n++) {
        if (g.player.x >= jumps[nextJump]) { g.jump(); nextJump++; }
        g.step(1);
      }
      assert.equal(g.notes, i + 1, g.pass.name);
      assert.equal(g.falls, 0);
      assert.equal(g.use(0), false);
      g.retry();
      advance(g, 1.1);
    }
    assert.equal(g.phase, 'won');
    assert.equal(calls.filter(name => name === 'won').length, 1);
    assert.equal(calls.filter(name => name === 'spring').length, 2);
    assert.equal(calls.filter(name => name === 'note').length, 5);
  });
}

test('the player, pennant, sound sources and notes fit both touch orientations', () => {
  for (const [w, h] of [[320, 568], [390, 844], [568, 320], [844, 390], [1280, 720]]) {
    for (const pass of passes) {
      const f = framing(w, h, { pass, intro: false });
      assert.ok(f.lip - 2.25 * f.sx > 0);
      assert.ok(f.lip + pass.gap * f.sx + w * .1 < w);
      assert.ok(f.floor - pass.note[1] * f.sy > h * .3);
      assert.ok(f.sources.every(s => s.x > w * .12 && s.x < w * .88));
      if (f.tight) {
        const noteY = f.floor - pass.note[1] * f.sy;
        assert.ok(f.sources.every(s => s.y + s.height * .63 + 20 < noteY));
      }
    }
  }
});
