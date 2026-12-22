import test from 'node:test';
import assert from 'node:assert/strict';
import { heats, Race, travel } from '../public/src/features/heat/race.js';

function setGrip(race, lane, value) {
  assert.ok(race.grab(lane));
  race.move(value);
  race.release();
}

function run(race, frameMs) {
  race.launch();
  while (!race.result && race.time < race.heat.duration + 2000) race.advance(frameMs);
  return race;
}

const bare = [
  [-160, 240, 0, 110],
  [-90, 150, 280, -230],
  [-230, -210, 290, 180],
];

test('all three autonomous races miss a straight tape by the exact measured splits', () => {
  assert.deepEqual(heats.map(h => h.limit), [45, 25, 10]);
  heats.forEach((heat, i) => {
    for (const frame of [1000 / 144, 1000 / 60, 71, 14000]) {
      const race = run(new Race(i), frame);
      assert.equal(race.result, 'miss');
      assert.deepEqual(race.crossing, bare[i]);
      assert.equal(race.spread, Math.max(...bare[i]) - Math.min(...bare[i]));
      assert.deepEqual(race.order.map(lane => race.gap(lane)), [...bare[i]].sort((a, b) => a - b));
    }
  });
});

test('a shifted tie is valid and the limit includes its last millisecond', () => {
  heats.forEach(({ limit }, i) => {
    for (const spread of [0, limit, limit + 1]) {
      const race = new Race(i);
      bare[i].forEach((gap, lane) => setGrip(race, lane, 24 - gap + (lane === 1 ? spread : 0)));
      run(race, 32);
      assert.deepEqual(race.crossing, [24, 24 + spread, 24, 24]);
      assert.equal(race.spread, spread);
      assert.equal(race.result, spread <= limit ? 'tie' : 'miss');
      assert.equal(race.grab(0), false);
    }
  });
});

test('pulling the tape in flight changes the line, never the motors', () => {
  const straight = new Race(2), bowed = new Race(2);
  straight.launch();
  bowed.launch();
  for (let i = 0; i < 92; i++) {
    straight.advance(100);
    bowed.advance(100);
    assert.deepEqual(straight.engines, bowed.engines);
    if (i % 12 === 0) setGrip(bowed, i / 12 % 4, i - 150);
    for (const { thrust } of bowed.engines) assert.ok(thrust > 0);
  }
  assert.notEqual(bowed.spread, straight.spread);
  assert.ok(bowed.engines[3].thrust < 1);
  bowed.advance(310);
  bowed.engines.forEach(({ gap }, lane) => setGrip(bowed, lane, -gap));
  run(bowed, 139);
  assert.equal(bowed.result, 'tie');
  assert.equal(bowed.spread, 0);
});

test('a moving grip stops at the current time, and a recorded nose cannot be moved again', () => {
  const race = new Race();
  race.launch();
  race.advance(9879);
  assert.equal(race.crossing[0], -160);
  assert.equal(race.grab(0), false);
  assert.ok(race.grab(1));
  race.move(-500);
  assert.equal(race.crossing[1], -121);
  assert.equal(race.grip, null);
  assert.equal(race.grab(1), false);
  race.advance(2000);
  assert.deepEqual(race.crossing, [-160, -121, 0, 110]);
});

test('arrow navigation wraps past finished lanes and stays on the last available grip', () => {
  const race = new Race();
  race.launch();
  race.advance(10001);
  assert.deepEqual(race.crossing, [-160, null, 0, null]);
  race.select(1);
  race.cycle(1);
  assert.equal(race.lane, 3);
  race.cycle(1);
  assert.equal(race.lane, 1);
  race.cycle(-1);
  assert.equal(race.lane, 3);
  race.advance(110);
  race.cycle(-1);
  assert.equal(race.lane, 1);
  race.cycle(1);
  assert.equal(race.lane, 1);
  assert.ok(race.grab(1, -1));
});

test('keyboard taps and holds pause briefly at zero, then wind through it', () => {
  const race = new Race();
  assert.ok(race.grab(0, 1));
  assert.equal(race.gap(0), -150);
  assert.equal(race.grab(2, -1), false);
  race.select(3);
  race.advance(650);
  assert.equal(race.lane, 0);
  assert.equal(race.gap(0), 0);
  race.advance(320);
  assert.ok(race.gap(0) > 0);
  race.release();
  const value = race.gap(0);
  race.advance(5000);
  assert.equal(race.time, 0);
  assert.equal(race.gap(0), value);
});

test('a red span relaxes when released; holding through red breaks it', () => {
  const race = new Race(1);
  setGrip(race, 2, -280);
  race.grab(3);
  race.move(230);
  race.advance(390);
  assert.ok(race.load >= 1);
  assert.ok(race.strain[3] > race.strain[4]);
  assert.ok(race.fatigue > 0);
  assert.equal(race.result, null);
  race.release();
  race.advance(920);
  assert.ok(race.tension < .3);
  assert.equal(race.fatigue, 0);
  assert.equal(race.pull[3], 230);
  race.grab(3);
  race.advance(1600);
  assert.equal(race.result, 'snapped');
  assert.equal(race.tear, 3);
  assert.equal(race.grip, null);
  race.launch();
  assert.equal(race.running, false);
});

test('the reel stops at its physical limits and a pull cannot span two lanes', () => {
  const race = new Race();
  race.grab(2);
  race.move(-2000);
  assert.equal(race.pull[2], -travel);
  assert.equal(race.grab(1), false);
  race.move(1100);
  assert.equal(race.pull[2], travel);
  assert.equal(race.pull[1], 0);
  race.advance(300);
  race.release();
  race.grab(0);
  race.advance(2000);
  assert.equal(race.result, null);
  assert.equal(race.load, 0);
});
