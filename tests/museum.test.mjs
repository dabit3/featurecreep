import test from 'node:test';
import assert from 'node:assert/strict';
import { beamFor, galleries, inBeam, limits, pigments, Tour, wallY } from '../public/src/features/museum/tour.js';

function tap(tour, x, y, elapsed) {
  tour.save();
  tour.steer(x, y);
  tour.tick(elapsed);
}

function hide() {
  const tour = new Tour();
  tour.act();
  tap(tour, 1190, 380, 2.7);
  return tour;
}

test('each increasingly busy gallery has one matching wall per canvas', () => {
  assert.deepEqual(galleries.map(room => room.guards.length), [1, 2, 3]);
  for (const room of galleries) {
    const colors = room.paintings.map(f => f.color).sort();
    assert.equal(colors.length, new Set(colors).size);
    assert.ok(colors.every(color => Object.hasOwn(pigments, color)));
    assert.deepEqual(room.walls.map(w => w.color).sort(), colors);
  }
  assert.ok(galleries[2].duration < galleries[1].duration);
});

test('the night starts at the first move and never clears with no tour', () => {
  const tour = new Tour();
  tour.tick(100);
  assert.equal(tour.seconds, 75);
  assert.equal(tour.phase, 'ready');
  tap(tour, 1530, 333, 3.2);
  assert.notEqual(tour.phase, 'cleared');
  assert.equal(tour.act(), false);
  assert.deepEqual(tour.colors, []);
});

test('a stolen pigment immediately redirects only the nearest guard', () => {
  const tour = new Tour(1);
  assert.ok(tour.act());
  assert.equal(tour.worn, 'blue');
  assert.deepEqual(tour.guards.map(g => g.state), ['alert', 'patrol']);
  assert.equal(tour.guards[0].target, tour.room.paintings[0]);
  tour.tick(1.65);
  assert.equal(tour.guards[0].state, 'investigate');
  assert.ok(tour.guards[0].x < tour.room.guards[0].x);
  assert.equal(tour.events[0].type, 'borrow');
});

test('the real inspection beam passes harmlessly over the crimson wall and finds the gray ibis', () => {
  const tour = hide();
  assert.equal(tour.player.y, wallY);
  assert.equal(tour.hidden, true);
  assert.equal(tour.inLight, true);
  assert.equal(tour.exposure, 0);
  assert.deepEqual(tour.prints, ['red']);
  tour.tick(7.6);
  const guard = tour.guards[0];
  assert.equal(guard.state, 'inspect');
  assert.ok(Math.abs(guard.x - tour.room.paintings[0].x) < 140);
  assert.ok(inBeam(beamFor(guard, tour.time), { x: 351, y: 320 }));
  tour.tick(3);
  assert.equal(guard.state, 'patrol');
  assert.equal(guard.target, null);
});

test('wrong wall, wrong color: the same scan catches both natural and borrowed skin', () => {
  for (const borrow of [false, true]) {
    const tour = new Tour(1);
    if (borrow) tour.act();
    tap(tour, 186, 420, 3);
    assert.equal(tour.wall.color, 'red');
    assert.equal(tour.worn, borrow ? 'blue' : undefined);
    assert.equal(tour.hidden, false);
    assert.equal(tour.phase, 'caught');
    assert.equal(tour.inLight, true);
    assert.equal(tour.exposure, 1);
    assert.deepEqual(tour.prints, []);
    const time = tour.time;
    tour.tick(500);
    assert.equal(tour.time, time);
    assert.equal(tour.act(), false);
    tour.undo();
    assert.equal(tour.phase, borrow ? 'playing' : 'ready');
    assert.equal(tour.exposure, 0);
  }
});

test('returning immediately cannot skip a wall; a completed print alone cannot open the exit', () => {
  const tour = new Tour();
  tour.act();
  tour.act();
  assert.deepEqual(tour.colors, []);
  assert.equal(tour.complete, false);
  tour.act();
  tap(tour, 1190, wallY, 2.75);
  tap(tour, 1530, 333, 1.3);
  assert.deepEqual(tour.prints, ['red']);
  assert.equal(tour.worn, 'red');
  assert.equal(tour.complete, false);
  assert.equal(tour.phase, 'playing');
});

test('clocks and guards keep moving under cover; sunrise beats late restoration', () => {
  const tour = hide();
  tour.tick(70);
  assert.equal(tour.phase, 'playing');
  assert.equal(tour.events.filter(e => e.type === 'clock').length, 1);
  tour.tick(2.3);
  assert.equal(tour.phase, 'sunrise');
  assert.equal(tour.seconds, 0);
  assert.equal(tour.worn, 'red');
  assert.equal(tour.act(), false);
});

test('undo rewinds the entire lure, the print, guard pose and clock, not just skin', () => {
  const tour = hide();
  tour.undo();
  assert.equal(tour.worn, 'red');
  assert.deepEqual(tour.prints, []);
  assert.equal(tour.time, 0);
  assert.equal(tour.guards[0].state, 'alert');
  assert.equal(tour.destination, null);
  tour.undo();
  assert.deepEqual(tour, new Tour());
});

test('movement clamps to the gallery, stops at a target and works at long frame intervals', () => {
  const tour = new Tour();
  tour.save();
  tour.tick(.7, -1, 1);
  assert.equal(tour.player.x, limits.left);
  assert.equal(tour.player.y, limits.front);
  assert.equal(tour.frame, undefined);
  tap(tour, 390, 180, 1.1);
  assert.equal(tour.player.x, 351);
  assert.equal(tour.frame.color, 'red');
  assert.equal(tour.destination, null);
});

test('Crimson Hall: slip behind the investigating guard, restore the last skin, exit', () => {
  const tour = hide();
  tour.tick(3.2);
  tap(tour, 351, 288, 2.1);
  assert.ok(tour.act());
  assert.equal(tour.worn, undefined);
  assert.equal(tour.complete, true);
  assert.equal(tour.phase, 'playing');
  tap(tour, 1530, 333, 3);
  assert.equal(tour.phase, 'cleared');
  assert.ok(tour.seconds > 0);
});

test('Triptych: swap skins on the spot, restore a stowed color and then the worn one', () => {
  const tour = new Tour(1);
  tour.act();
  tap(tour, 800, 420, 2.2);
  assert.equal(tour.hidden, true);
  tour.act();
  assert.equal(tour.hidden, false);
  tour.wear('blue');
  assert.equal(tour.hidden, true);
  tour.wear('gold');
  assert.equal(tour.worn, 'blue');
  tour.wear('red');
  tap(tour, 186, 420, 2.15);
  assert.deepEqual(tour.prints, ['blue', 'red']);
  tour.act();
  assert.deepEqual(tour.colors, ['red']);
  tap(tour, 800, 240, 1.55);
  tour.act();
  assert.equal(tour.worn, undefined);
  tap(tour, 1410, 240, 1.55);
  tour.act();
  tap(tour, 1410, 420, 1);
  assert.equal(tour.complete, false);
  tour.act();
  assert.equal(tour.complete, true);
  assert.equal(tour.hidden, false);
  tap(tour, 1098, 333, 1.5);
  assert.equal(tour.phase, 'cleared');
});

test('Rotunda: cross three patrols with four displaced paintings and exit in natural skin', () => {
  const tour = new Tour(2);
  const canvas = (index, delay) => {
    tap(tour, tour.room.paintings[index].x, 245, delay);
    assert.ok(tour.act());
  };
  const silk = (index, delay) => {
    tap(tour, tour.room.walls[index].x, 420, delay);
    assert.equal(tour.hidden, true);
  };
  tour.act();
  silk(2, 2.73);
  canvas(2, .59);
  silk(0, 2.62);
  canvas(0, .39);
  canvas(1, 1.07);
  silk(3, 3.72);
  canvas(3, .69);
  silk(1, 2.72);
  assert.equal(tour.prints.length, 4);
  assert.deepEqual(tour.colors, ['green', 'red', 'gold']);
  canvas(1, .39);
  canvas(2, 1.25);
  assert.equal(tour.worn, 'gold');
  assert.equal(tour.complete, false);
  canvas(3, 1.17);
  assert.equal(tour.worn, undefined);
  tap(tour, 800, 333, 2.4);
  assert.equal(tour.phase, 'cleared');
  assert.ok(tour.seconds > 0);
});
