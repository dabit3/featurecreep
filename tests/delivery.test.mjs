import test from 'node:test';
import assert from 'node:assert/strict';
import { Delivery, fullRadius, grade, routes, score, throat } from '../public/src/features/delivery/run.js';
import { inFlightView } from '../public/src/features/delivery/scene.js';

const dt = 1 / 120;
function advance(run, seconds, held = false, steer = 0) {
  for (let i = 0; i < Math.round(seconds / dt); i++) run.step(dt, steer, held);
}

test('formations enter from above in portrait and from the right in landscape', () => {
  // Portrait origin is 519 px down the screen, not 519 px from the bottom.
  assert.equal(inFlightView(500, 519, 844, 150, true), true);
  assert.equal(inFlightView(660, 519, 844, 150, true), true);
  assert.equal(inFlightView(680, 519, 844, 150, true), false);
  assert.equal(inFlightView(-490, 519, 844, 150, true), false);
  assert.equal(inFlightView(700, 200, 844, 150, false), true);
  assert.equal(inFlightView(-370, 200, 844, 150, false), false);
});

test('the cargo waits for input, shrinks to fit and regains size when released', () => {
  const run = new Delivery(0);
  advance(run, 8);
  assert.equal(run.phase, 'ready');
  assert.equal(run.distance, 0);
  assert.equal(run.radius, fullRadius);
  advance(run, .4, true);
  assert.ok(run.radius < throat);
  assert.ok(run.heat > 0);
  advance(run, .5);
  assert.equal(run.heat, 0);
  assert.equal(run.radius, fullRadius);
});

test('steering stays inside the corridor, with inertia but no continuing drift', () => {
  const run = new Delivery(0);
  advance(run, 1, false, 1);
  assert.ok(run.lane > .33 && run.lane <= .341);
  run.steer(-10);
  assert.ok(run.lane > 0);
  advance(run, 1);
  assert.ok(run.lane < -.33 && run.lane >= -.341);
  assert.ok(Math.abs(run.velocity) < .01);
});

test('a stamp can be collected once and an impact only breaks one seal per formation', () => {
  const safe = new Delivery(0);
  advance(safe, 2.93, true);
  advance(safe, 1);
  assert.equal(safe.stamps, 1);
  assert.equal(safe.seals, 3);
  const hit = new Delivery(0);
  advance(hit, .02, true);
  advance(hit, 3.5);
  assert.equal(hit.seals, 2);
  assert.equal(hit.gates[0].hit, true);
  assert.equal(hit.stamps, 0);
  advance(hit, 10);
  assert.equal(hit.phase, 'broken');
  assert.equal(grade(hit), 'Return to sender');
  const end = hit.distance;
  advance(hit, 5, true);
  assert.equal(hit.distance, end);
});

test('overheating vents the parcel and does not cause repeated damage during cooldown', () => {
  const run = new Delivery(0);
  advance(run, 3.6, true);
  assert.equal(run.crack, 'Overheated');
  assert.equal(run.seals, 2);
  advance(run, .57, true);
  assert.equal(run.seals, 2);
  assert.equal(run.radius, fullRadius);
  assert.ok(run.heat < .6);
});

function approach(index) {
  const run = new Delivery(index);
  advance(run, .02, true);
  while (run.phase === 'approach' && run.elapsed < 30) {
    const gate = run.gates.find(g => g.at - run.distance > -.37);
    run.steer(gate ? gate.lane : run.mouth);
    const held = !!gate && gate.at - run.distance < .29 && gate.at - run.distance > -.14;
    run.step(dt, 0, held);
  }
  return run;
}

test('the wormhole needs both alignment and pressure, and holds its progress when venting', () => {
  const run = approach(0);
  assert.equal(run.phase, 'dock');
  advance(run, 1);
  assert.equal(run.fed, 0);
  run.steer(-.3);
  advance(run, .7);
  advance(run, 1, true);
  assert.equal(run.fed, 0);
  run.steer(run.mouth);
  advance(run, 1, true);
  const partial = run.fed;
  assert.ok(partial > 0 && partial < 1);
  advance(run, 1);
  assert.equal(run.fed, partial);
  advance(run, 3.1, true);
  assert.equal(run.phase, 'delivered');
  assert.equal(run.progress, 1);
});

for (const [i, route] of routes.entries()) {
  test(route.name + ' is playable without losing a seal or missing a stamp', () => {
    const run = approach(i);
    assert.equal(run.phase, 'dock');
    assert.equal(run.seals, 3);
    assert.equal(run.stamps, route.gaps.length);
    for (let n = 0; n < 600; n++) {
      run.steer(run.mouth);
      run.step(dt, 0, true);
    }
    assert.equal(run.phase, 'delivered');
    assert.equal(grade(run), 'Perfect delivery');
    assert.ok(score(run) > run.stamps * 100 + 3000);
  });
}
