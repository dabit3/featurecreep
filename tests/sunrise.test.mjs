import test from 'node:test';
import assert from 'node:assert/strict';
import { coastY, exposure, Flight, orbits, planet, sun } from '../public/src/features/sunrise/flight.js';
import { project } from '../public/src/features/sunrise/scene.js';

function launch(index = 0) {
  const flight = new Flight(index);
  flight.advance(1.5, 0, true);
  assert.equal(flight.phase, 'track');
  return flight;
}

test('sunlight and the timer wait for the towed reflector, not the tug', () => {
  const game = new Flight();
  assert.equal(game.sunlight, 0);
  game.advance(.43, 0, true);
  assert.ok(game.ship.lift.position > game.load.lift.position);
  game.advance(3);
  assert.equal(game.phase, 'lift');
  assert.equal(game.remaining, game.orbit.duration);
  assert.equal(game.progress, 0);
  game.advance(1, 0, true);
  assert.equal(game.phase, 'track');
  assert.ok(game.sunlight > .97);
  assert.ok(game.remaining < game.orbit.duration);
});

test('tow inertia delays a reversal, and the reflected ray always meets the coast at equal angles', () => {
  const game = launch();
  game.aim = .15;
  game.advance(.1);
  assert.ok(game.aim < game.ship.x.position);
  assert.ok(game.ship.x.position < game.load.x.position);
  assert.ok(game.beam.x > .6);
  for (let i = 0; i < 180; i++) {
    if (i === 90) game.aim = .9;
    game.advance(1 / 60);
    const { mirror, normal, beam } = game;
    const bearing = point => Math.atan2(point.y - mirror.y, point.x - mirror.x);
    assert.ok(Math.abs(beam.y - coastY(beam.x)) < 1e-8);
    assert.ok(Math.abs(bearing(sun) + bearing(beam) - normal * 2) < 1e-8);
  }
});

test('the city turns on the limb, later orbits reverse direction or introduce wind', () => {
  const [first, reverse, wind] = orbits.map((_, index) => launch(index));
  for (const game of [first, reverse, wind]) {
    const start = game.city.x;
    game.advance(4);
    assert.equal(game.city.x < start, game === reverse);
    assert.ok(Math.abs(Math.hypot(game.city.x - planet.x, game.city.y - planet.y) - planet.coast) < 1e-9);
  }
  assert.ok(Math.abs(first.beam.x - first.aim) < 1e-7);
  assert.ok(Math.abs(wind.beam.x - wind.aim) > .005);
});

test('a brief slip breaks the streak, then light recedes no further than the last completed district', () => {
  const game = launch();
  for (let i = 0; i < 47; i++) {
    game.aim = game.city.x;
    game.advance(.1);
  }
  assert.ok(game.progress > 1 / 3 && game.progress < 2 / 3);
  game.aim = .9;
  game.advance(.44);
  assert.equal(game.streak, 0);
  assert.ok(game.longest > 3);
  assert.equal(game.charge, game.longest);
  game.advance(5);
  assert.equal(game.progress, 1 / 3);
});

test('all orbits can reach dawn at different frame rates but a parked beam times out', () => {
  for (const index of orbits.keys()) {
    const parked = launch(index);
    parked.advance(parked.orbit.duration);
    assert.equal(parked.phase, 'miss');
    assert.equal(parked.remaining, 0);
    for (const fps of [24, 60, 144]) {
      const game = launch(index);
      for (let i = 0; i < fps * game.orbit.duration && !game.finished; i++) {
        game.aim = game.city.x;
        game.advance(1 / fps);
      }
      assert.equal(game.phase, 'dawn');
      assert.equal(game.charge, exposure);
      const remaining = game.remaining;
      game.advance(10, -1);
      assert.equal(game.remaining, remaining);
    }
  }
});

test('short keyboard corrections can hold the beam through dawn', () => {
  for (const index of orbits.keys()) {
    const game = launch(index);
    for (let i = 0; i < 200 && !game.finished; i++) {
      const error = game.city.x - game.beam.x;
      game.advance(.1, Math.abs(error) > .022 ? Math.sign(error) : 0);
    }
    assert.equal(game.phase, 'dawn');
  }
});

test('resizing keeps both ends of the skyline in frame and aligned with the control rail', () => {
  for (const game of [new Flight(), new Flight(1), launch()]) {
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1440, 900], [2560, 1080]]) {
      const { city, beam, mirror } = project(w, h, game, 0, 1);
      assert.ok(Math.abs(city.x / w - game.city.x) < 1e-8);
      assert.ok(Math.abs(beam.x / w - game.beam.x) < 1e-8);
      assert.ok(city.x - city.width / 2 >= 0 && city.x + city.width / 2 <= w);
      assert.ok(mirror.y < city.y);
    }
  }
});
