import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, curve, honk, newDrive, Rewind, routes, surface } from '../public/src/features/knit/drive.js';
import { Held } from '../public/src/features/knit/controls.js';
import { advice } from '../public/src/features/knit/guide.js';

const gas = { gas: true, steer: 0 };
const coast = { gas: false, steer: 0 };

test('casting on waits for Gas; the horn only changes future stitches', () => {
  const s = newDrive();
  advance(s, coast, 30);
  assert.deepEqual(s, newDrive());
  honk(s);
  const edge = s.edge;
  advance(s, gas, .75);
  assert.ok(s.edge > edge);
  assert.equal(surface(s.stitches, edge - .01), false);
  assert.equal(surface(s.stitches, edge), true);
  const seam = s.edge;
  honk(s);
  advance(s, gas, .75);
  assert.equal(surface(s.stitches, seam - .01), true);
  assert.equal(surface(s.stitches, seam), false);
  assert.equal(surface(s.stitches, s.distance), false);
  assert.equal(s.honks, 2);
});

test('full throttle overruns live stitches, with a brake warning and a stable loss', () => {
  const s = newDrive();
  advance(s, gas, 4.5);
  assert.match(advice(s)[0], /Brake/);
  advance(s, gas, 5);
  assert.equal(s.mode, 'lost');
  assert.equal(s.reason, 'needles');
  assert.ok(s.edge < routes[0].length && s.distance >= s.edge);
  const frozen = structuredClone(s);
  advance(s, coast, 1);
  honk(s);
  assert.deepEqual(s, frozen);
});

test('driving over the side is a distinct loss; braking can save an approach', () => {
  const s = newDrive();
  advance(s, { gas: true, steer: -1 }, 2);
  assert.equal(s.reason, 'side');
  const late = newDrive();
  advance(late, gas, 4.5);
  advance(late, { ...coast, brake: true }, .75);
  assert.ok(late.speed < 10 && late.edge > late.distance);
  assert.equal(late.mode, 'drive');
});

test('a bored Grandma knits alternating sleeves, charges once per snag and can exhaust her yarn', () => {
  const s = newDrive();
  advance(s, gas, .2);
  advance(s, coast, 3);
  assert.ok(s.boredom > 0);
  assert.match(advice(s)[1], /bored/);
  advance(s, coast, 4);
  assert.deepEqual(s.sleeves.map(cuff => cuff.side), [1, -1]);
  assert.ok(s.sleeves[0].at < s.sleeves[1].at);
  assert.ok(Math.abs(routes[0].yarn - s.yarn - (s.edge - 25) - 28) < .001);
  const hit = structuredClone(s);
  hit.distance = hit.sleeves[0].at;
  hit.lane = .58;
  const clear = { ...structuredClone(hit), lane: .1 };
  advance(hit, gas, .1);
  advance(clear, gas, .1);
  assert.ok(hit.snag > 0 && hit.sleeves[0].caught);
  assert.equal(clear.snag, 0);
  assert.ok(Math.abs(clear.yarn - hit.yarn - 6) < .001);
  advance(s, coast, 60);
  assert.equal(s.reason, 'yarn');
  assert.equal(s.yarn, 0);
});

test('blue wool is cheaper, coasts further, and drifts wider than red', () => {
  const red = newDrive(), blue = newDrive();
  honk(blue);
  advance(red, gas, 2.8);
  advance(blue, gas, 2.8);
  assert.ok(blue.yarn > red.yarn);
  for (const s of [red, blue]) {
    s.distance = 78;
    s.edge = 100;
    s.lane = s.slide = 0;
    s.speed = 14;
    advance(s, coast, .78);
  }
  assert.ok(blue.distance > red.distance);
  assert.ok(blue.lane < red.lane && red.lane < 0);
});

test('finishing the knit keeps steering and final bend cues until the car reaches the straight', () => {
  for (const [stage, route] of routes.entries()) {
    const [start, end, turn] = route.bends.at(-1);
    const s = { ...newDrive(stage), mode: 'drive', distance: start - 5, edge: route.length, speed: 15 };
    assert.deepEqual(advice(s), ['Wedding ahead!', turn > 0 ? 'Right bend ahead' : 'Left bend ahead']);
    s.distance = start + 3;
    assert.deepEqual(advice(s), [turn > 0 ? 'Bend right →' : '← Bend left', 'Wedding ahead!']);
    s.lane = -.58;
    assert.deepEqual(advice(s), ['Steer right →', 'Wedding ahead!', true]);
    s.distance = end;
    s.lane = 0;
    assert.deepEqual(advice(s), ['Wedding ahead!', 'Straight through the arch!']);
    s.distance = route.length - 1;
    s.lane = .58;
    assert.equal(advice(s)[0], '← Steer left');
  }
});

test('each route can be driven to the wedding with digital controls and early honks', () => {
  for (const [stage, route] of routes.entries()) {
    const s = newDrive(stage);
    for (let i = 0; i < 380 && !s.reason && s.mode !== 'won'; i++) {
      const straight = Math.abs(curve(route, s.edge + 1.7)) < .25;
      if (straight !== s.ice && s.edge < route.length) honk(s);
      const offset = s.lane + .26 * s.slide;
      advance(s, {
        gas: s.speed < route.pace,
        steer: Math.abs(offset) > .14 ? -Math.sign(s.lane + (surface(s.stitches, s.distance) ? .37 : .08) * s.slide) : 0,
      }, .1);
    }
    assert.equal(s.mode, 'won', route.name);
    assert.equal(s.distance, route.length);
    assert.equal(s.edge, route.length);
    assert.ok(s.yarn > 0 && s.honks >= 2);
    const won = structuredClone(s);
    advance(s, gas, 1);
    assert.deepEqual(s, won);
  }
});

test('undo unwinds a crash, color changes and cuff catches without sharing mutable sleeves', () => {
  const rewind = new Rewind();
  const s = newDrive();
  rewind.record(s);
  honk(s);
  rewind.record(s, true);
  honk(s);
  assert.equal(rewind.undo(s).ice, true);
  advance(s, gas, 2);
  s.sleeves.push({ at: 48, side: 1, born: 2, caught: false });
  rewind.record(s);
  const past = structuredClone(s);
  s.sleeves[0].caught = true;
  honk(s);
  advance(s, gas, 5);
  assert.equal(s.mode, 'lost');
  assert.deepEqual(rewind.undo(s), past);
});

test('key releases pair physically on US, FR and DE layouts even if modifiers change', () => {
  const keys = new Held();
  for (const [key, code, up, action] of [
    ['W', 'KeyW', 'w', 'gas'], ['a', 'KeyQ', 'A', 'left'], ['w', 'KeyZ', 'W', 'gas'],
    ['D', 'KeyD', 'd', 'right'], ['s', 'KeyS', 'S', 'brake'],
  ]) {
    assert.equal(keys.press({ key, code }), action);
    keys.release({ key: up, code, ctrlKey: true, shiftKey: true });
    assert.deepEqual(keys.read(), { ...coast, brake: false });
  }
  keys.press({ key: 'w', code: 'KeyW' });
  keys.press({ key: 'ArrowUp' });
  keys.release({ key: 'W', code: 'KeyW' });
  assert.ok(keys.read().gas);
  keys.release({ key: 'ArrowUp' });
  assert.equal(keys.read().gas, false);
  assert.equal(keys.press({ key: ' ' }), 'honk');
  assert.equal(keys.press({ key: 'H' }), 'honk');
});
