import test from 'node:test';
import assert from 'node:assert/strict';
import { basins, Crossing, flickInput, onLake, waterBounds } from '../public/src/features/mist/lake.js';

const idle = { x: 0, y: 0 };
const right = { x: 1, y: 0 };
const noop = () => {};

function start(index = 0, width = 1280, height = 720) {
  const game = new Crossing(index, waterBounds(width, height));
  game.phase = 'playing';
  return game;
}

function go(game, frames, input = idle, emit = noop) {
  for (let i = 0; i < frames; i++) game.advance(1 / 60, input, emit);
}

test('no clock runs before the first stroke; missing the window ends a crossing once', () => {
  const game = new Crossing(0, waterBounds(390, 844));
  const events = [];
  game.advance(100, right, noop);
  assert.equal(game.elapsed, 0);
  assert.equal(game.speed, 0);
  game.phase = 'playing';
  game.advance(game.remaining - .1, idle, noop);
  go(game, 60, right, event => events.push(event));
  assert.equal(game.phase, 'lost');
  assert.equal(game.remaining, 0);
  assert.equal(events.filter(e => e === 'lost').length, 1);
  const fresh = start();
  assert.equal(fresh.count, 0);
  assert.equal(fresh.remaining, basins[0].seconds);
});

test('dash clears a wider lane, churns the mirror and coasts; braking stops sooner', () => {
  const coast = start(), brake = start(), regular = start();
  const narrow = coast.clearRadius;
  const events = [];
  go(regular, 1, right);
  for (const g of [coast, brake]) go(g, 1, { ...right, dash: true }, name => events.push(name));
  assert.deepEqual(events, ['stroke', 'stroke']);
  assert.ok(coast.speed > regular.speed);
  assert.ok(coast.clearRadius > regular.clearRadius && regular.clearRadius > narrow);
  assert.ok(coast.churn > .95);
  const afterStroke = coast.skater.x;
  go(coast, 12);
  go(brake, 12, { ...idle, brake: true });
  assert.ok(coast.skater.x > brake.skater.x && brake.skater.x > afterStroke);
  assert.ok(coast.speed > 0 && brake.speed === 0);
  assert.ok(coast.churn > .26);
  go(coast, 60);
  assert.equal(coast.speed, 0);
  assert.equal(coast.clearRadius, narrow);
  assert.ok(coast.churn < .05);
});

test('a short flick gets the full directional burst, while a nearby held target slows the strider', () => {
  assert.equal(flickInput(36, 0, 80), null);
  assert.equal(flickInput(50, 0, 240), null);
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const flick = start(0, width, height), held = start(0, width, height);
    const target = { x: held.skater.x + 50 / held.field.width, y: held.skater.y };
    go(held, 1, { target, press: true });
    go(flick, 1, flickInput(50, 0, 100));
    assert.ok(flick.speed > 1.3 && held.speed < 1);
    assert.ok(flick.skater.x > held.skater.x);
    assert.ok(flick.clearRadius > held.clearRadius);
  }
});

test('a fly-by does not catch a star; it takes one quiet alignment per reflection', () => {
  const g = start();
  const star = g.stars[2];
  Object.assign(g.skater, { x: star.x - .07, y: star.y });
  const events = [];
  go(g, 32, right, name => events.push(name));
  assert.equal(g.count, 0);
  assert.ok(g.skater.x > star.x);
  go(g, 90, { target: star, press: false }, name => events.push(name));
  assert.equal(g.count, 1);
  assert.equal(star.caught, true);
  go(g, 120, idle, name => events.push(name));
  assert.equal(events.filter(name => name === 'star').length, 1);
  assert.ok(!g.near);
});

test('bank, pads, shallow stones, reeds and moving logs constrain real strokes', () => {
  const g = start();
  const events = [];
  go(g, 240, { x: -1, y: 1 });
  assert.ok(g.skater.x >= 0 && g.skater.y === 1);
  for (const { type, x, y } of g.obstacles) {
    const lake = start();
    const target = lake.obstacles.find(o => o.type === type && o.y === y);
    const before = target.x;
    Object.assign(lake.skater, { x: x > .5 ? x - .08 : x + .08, y });
    go(lake, 80, { target }, name => events.push(name));
    assert.ok(lake.distance(target) > .95 * target.radii[1] * lake.field.size);
    if (type === 'log') assert.notEqual(before, target.x);
  }
  assert.ok(events.includes('bump'));
});

test('later basins tighten the clock and add mist, obstacles and moving water', () => {
  assert.equal(basins.length, 3);
  assert.equal(Math.abs(start().current(.55)), 0);
  for (let i = 1; i < basins.length; i++) {
    const a = basins[i - 1], b = basins[i];
    assert.ok(a.seconds > b.seconds && a.fog < b.fog && a.current < b.current);
    assert.ok(a.obstacles.length < b.obstacles.length);
    const g = start(i);
    assert.notEqual(g.current(.55), 0);
    go(g, 60);
    assert.notEqual(g.skater.x, .5);
  }
});

test('only a complete constellation unlocks arrival; all three journeys fit touch and desktop', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [400, 400], [568, 255]]) {
    for (const [i, basin] of basins.entries()) {
      const g = start(i, w, h);
      const empty = start(i, w, h);
      go(empty, 180, { target: empty.field.dock });
      assert.equal(empty.phase, 'playing');
      assert.equal(g.stars.length, 5);
      const events = [];
      for (const target of [...g.stars, g.field.dock]) {
        const point = onLake(g.field, target);
        assert.ok(point.x > 0 && point.x < w && point.y > 0 && point.y < h);
        for (let frame = 0; frame < 360 && !target.caught && g.phase === 'playing'; frame++) {
          g.advance(1 / 60, { target, press: frame === 0 }, e => events.push(e));
        }
      }
      assert.equal(g.phase, 'won', basin.name + ' at ' + w + '×' + h);
      assert.ok(g.remaining > 0);
      assert.equal(events.filter(e => e === 'star').length, 5);
      assert.equal(events.at(-1), 'won');
      go(g, 100, right);
      assert.equal(g.phase, 'won');
    }
  }
});
