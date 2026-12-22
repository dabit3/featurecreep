import test from 'node:test';
import assert from 'node:assert/strict';
import { SnowGlobe, bankRadius, finish, passes, track } from '../public/src/features/snow/globe.js';

function mass(g) {
  const air = g.turn?.flights.map(f => f.mass) ?? [];
  return [...air, ...g.roads.flatMap(r => [...r.snow, ...r.verge])].reduce((n, v) => n + v, 0);
}

function sweep(g, x = 838) {
  g.aim(x);
  for (let i = 0; i < 180 && g.moving && !g.pressure; i++) g.step(1 / 60);
  assert.ok(!g.moving || g.pressure);
}

function park(g) {
  sweep(g);
  assert.equal(g.phase, 'drive');
  for (let i = 0; i < 360 && !g.canPark; i++) g.step(1 / 60);
  assert.ok(g.canPark);
  g.honk();
  assert.equal(g.phase, 'brake');
  g.step(.55);
  assert.equal(g.road.bus, g.pass.shelter);
  assert.ok(g.sheltered && g.safe);
}

function turn(g) {
  const before = mass(g);
  const side = g.side;
  g.flip();
  g.step(.8);
  assert.ok(g.turn);
  assert.equal(mass(g), before);
  assert.equal(g.turn.flights.reduce((m, f) => m + f.mass, 0), before);
  g.aim(0);
  g.honk();
  g.flip();
  g.step(.9);
  assert.equal(g.side, 1 - side);
  assert.equal(g.phase, 'plow');
  assert.equal(mass(g), before);
  assert.ok(g.road.snow.some(Boolean));
}

for (const [i, pass] of passes.entries()) {
  test(pass.name + ': both buses home in par, same snow before and after both turns', () => {
    const cues = [];
    const g = new SnowGlobe(i, key => cues.push(key));
    const volume = mass(g);
    park(g);
    assert.equal(mass(g), volume);
    turn(g);
    assert.ok(g.sheltered);
    for (const center of g.banks) {
      sweep(g);
      assert.ok(g.pressure > 0);
      assert.ok(g.blade < center - bankRadius);
      g.lift();
      sweep(g);
      assert.ok(g.blade > center + bankRadius);
      g.lift();
    }
    sweep(g);
    if (i === 2) {
      assert.ok(g.road.snow.some(Boolean), 'a layer of packed snow survived the first pass');
      g.lift();
      sweep(g, 320);
      g.lift();
      sweep(g, 320);
    }
    assert.equal(g.phase, 'drive');
    g.step(6);
    assert.equal(g.phase, 'home');
    assert.ok(g.road.home);
    turn(g);
    assert.ok(track.every((x, k) => Math.abs(x - pass.shelter) > 109 || !g.road.snow[k]));
    sweep(g);
    assert.equal(g.phase, 'ready');
    g.step(5);
    assert.equal(g.road.bus, pass.shelter, 'the first bus waits for the second horn');
    g.honk();
    g.step(6);
    assert.equal(g.result, 'won');
    assert.equal(mass(g), volume);
    assert.equal(g.cuts, pass.par);
    assert.ok(g.roads.every(r => r.home && r.bus === finish));
    assert.deepEqual(cues.filter(s => s === 'arrival' || s === 'horn'), ['horn', 'arrival', 'horn', 'arrival']);
  });
}

test('sweeps follow real distance; release does not coast and undo puts snow back', () => {
  const g = new SnowGlobe();
  const initial = structuredClone(g.roads);
  g.aim(838);
  g.step(.3);
  assert.ok(g.blade > 400 && g.blade < 420);
  assert.ok(g.road.verge.some(Boolean) && g.road.snow.some(Boolean));
  g.stop();
  const x = g.blade;
  g.step(5);
  assert.equal(g.blade, x);
  g.undo();
  assert.deepEqual(g.roads, initial);
  assert.equal(g.cuts, 0);
  assert.equal(g.canUndo, false);
});

test('an uncovered bus is buried even if the bus reached the arch without honking', () => {
  const g = new SnowGlobe();
  sweep(g);
  g.step(8);
  assert.equal(g.road.bus, g.pass.shelter);
  g.flip();
  g.step(2);
  assert.equal(g.result, 'buried');
  g.undo();
  g.honk();
  g.flip();
  g.undo();
  assert.ok(g.safe);
  assert.equal(g.turn, null);
  turn(g);
  g.flip(true);
  g.step(.3, true);
  assert.equal(g.result, 'buried');
  g.undo();
  assert.equal(g.leg, 1);
});

test('a premature stop can resume, a late miss rewinds to the signal, and assisted play waits', () => {
  const g = new SnowGlobe(1);
  sweep(g);
  g.step(.5);
  g.honk();
  const stopped = g.road.bus;
  g.step(8);
  assert.equal(g.road.bus, stopped);
  assert.ok(!g.safe);
  g.honk();
  g.step(8);
  assert.equal(g.result, 'missed');
  g.undo();
  assert.ok(g.canPark);
  g.step(15, true);
  assert.equal(g.road.bus, g.pass.shelter);
  g.honk();
  g.step(.5);
  assert.ok(g.sheltered);
});

test('pushing through a supporting bank or lowering onto it breaks the bridge; undo is safe', () => {
  const g = new SnowGlobe();
  park(g);
  turn(g);
  sweep(g);
  g.step(.5);
  assert.ok(g.pressure && !g.result);
  g.step(.4);
  assert.equal(g.result, 'bridge');
  g.undo();
  assert.ok(!g.result && !g.moving);
  g.lift();
  sweep(g, g.banks[0]);
  g.lift();
  assert.equal(g.result, 'bridge');
  g.undo();
  assert.ok(g.raised && !g.result);
  sweep(g);
  g.lift();
  sweep(g);
  assert.equal(g.phase, 'drive');
});
