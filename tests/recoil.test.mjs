import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, available, belt, gap, hz, intercept, meter, nextMark, predict, radians, radius,
  sectors, speed, start, suitMass, toss,
} from '../public/src/features/recoil/flight.js';
import { keyboard } from '../public/src/features/recoil/keys.js';
import { Mission } from '../public/src/features/recoil/mission.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b);

test('every tool carries exactly the momentum taken from a moving suit', () => {
  const original = { ...start(0), vx: 32, vy: -67 };
  const before = structuredClone(original);
  for (const [slot, tool] of belt.entries()) {
    const next = toss(original, slot, 1.2);
    const item = next.spent[0];
    for (const v of ['vx', 'vy']) {
      close((next[v] - original[v]) * suitMass + (item[v] - original[v]) * tool.mass, 0);
    }
    close(Math.hypot(next.vx - original.vx, next.vy - original.vy), tool.kick * meter);
    if (slot) assert.ok(tool.kick < belt[slot - 1].kick);
    assert.equal(available(next, slot), false);
    assert.equal(toss(next, slot, 0), next);
    advance(next, 25);
    assert.deepEqual(original, before);
  }
});

function fly(level, plan) {
  let state = start(level);
  for (const [time, slot, angle] of plan) {
    advance(state, Math.round(time * hz) - state.tick);
    assert.equal(state.outcome, '');
    state = toss(state, slot, angle * radians);
  }
  const prediction = predict(state);
  while (!state.outcome && state.tick < 30 * hz) advance(state, 7);
  assert.deepEqual(state, prediction);
  assert.equal(state.outcome, 'caught');
  assert.equal(state.spent.length, plan.length);
  assert.ok(speed(state) <= sectors[level].limit);
  const [x, y] = sectors[level].grip;
  assert.ok(Math.hypot(x - state.x, y - state.y) <= sectors[level].reach);
  assert.equal(toss(state, 5, Math.PI), state);
}

const alternatives = [
  [[0, 1, 171]],
  [[0, 0, 149], [3.15, 1, -80], [5.5, 2, 29]],
  [[0, 0, 150], [2.5, 2, -90], [3.1, 3, -76], [5.4, 1, 27], [6.1, 4, 51], [7.1, 5, 223]],
];

for (const [level, sector] of sectors.entries()) {
  test(sector.name + ': hint holds at each decision even across a long frame', () => {
    const mission = new Mission(level);
    mission.hint();
    for (const [time, slot, angle] of sector.guide) {
      assert.ok(mission.canThrow);
      assert.equal(mission.state.tick, time * hz);
      assert.equal(mission.slot, slot);
      close(mission.angle, angle * radians);
      mission.fire();
      assert.ok(mission.moving);
      mission.fly(hz * 30);
      assert.ok(!mission.moving);
    }
    assert.equal(mission.state.outcome, 'caught');
    mission.undo();
    assert.ok(mission.canThrow);
    assert.ok(available(mission.state, mission.slot));
    assert.equal(mission.end.outcome, 'caught');
    mission.fire();
    mission.fly(hz * 30);
    assert.equal(mission.state.outcome, 'caught');
  });

  test(sector.name + ': coast into the handle with and without guidance', () => {
    fly(level, sector.guide);
    fly(level, alternatives[level]);
    for (const offset of [-0.12, 0.12]) {
      for (let i = 1; i < sector.guide.length; i++) {
        const adjusted = structuredClone(sector.guide);
        adjusted[i][0] += offset;
        fly(level, adjusted);
      }
    }
    let state = start(level);
    for (let i = 0; i < sector.guide.length; i++) {
      const mark = nextMark(state);
      advance(state, mark.tick - state.tick);
      state = toss(state, mark.slot, mark.angle);
    }
    assert.equal(nextMark(state), null);
    assert.equal(predict(state).outcome, 'caught');
  });
}

test('coast holds for the first brake, flip aims a slower approach, undo restores the whole snapshot', () => {
  const mission = new Mission(0);
  mission.fire();
  mission.fly(hz);
  mission.hold();
  const held = structuredClone(mission.state);
  mission.fly(hz);
  assert.deepEqual(mission.state, held);
  mission.coast();
  mission.fly(hz * 6);
  assert.ok(!mission.moving);
  close(speed(mission.state), 2.4);
  mission.aim(3, mission.angle + Math.PI);
  const brake = structuredClone(mission.state);
  assert.equal(mission.end.outcome, 'caught');
  mission.fire();
  mission.fly(hz * 3);
  assert.equal(mission.state.outcome, 'caught');
  close(speed(mission.state), 1.6);
  mission.undo();
  assert.deepEqual(mission.state, brake);
  mission.undo();
  assert.deepEqual(mission.state, start(0));
});

test('a free-flight hint allows midcourse interception without playing the throw', () => {
  const mission = new Mission(0);
  mission.aim(0, 172 * radians);
  mission.fire();
  mission.fly(4 * hz);
  mission.hint();
  assert.ok(mission.canThrow);
  assert.equal(mission.state.spent.length, 1);
  assert.equal(mission.end.outcome, 'caught');
});

test('a route can cross a sweep but not a rotating panel or its corners', () => {
  const blade = { x: 0, y: 0, thickness: 28, length: 184, tilt: 0, spin: Math.PI / 2 };
  close(gap(92, 14 + radius, blade, 0), 0);
  close(gap(95, 18, blade, 0), 5 - radius);
  assert.ok(gap(0, 75, blade, 0) > 0);
  assert.ok(gap(0, 75, blade, hz) < 0);
  for (const level of [1, 2]) {
    const { start: [x, y], grip: [gx, gy] } = sectors[level];
    assert.equal(predict(toss(start(level), 0, Math.atan2(y - gy, x - gx))).outcome, 'impact');
  }
});

test('speed matters; a midflight intercept uses only a remaining tool', () => {
  const flight = toss(start(0), 0, 171 * radians);
  assert.equal(predict(flight).outcome, 'fast');
  advance(flight, 4 * hz);
  const { slot, angle } = intercept(flight);
  assert.notEqual(slot, 0);
  assert.equal(predict(toss(flight, slot, angle)).outcome, 'caught');
  assert.equal(predict(toss(start(0), 1, 0)).outcome, 'drift');
  assert.equal(predict({ ...start(0), x: 845, y: 224, vx: 50 }).outcome, 'hull');
});

test('no phantom seventh throw and no unbounded drift with an empty belt', () => {
  let state = start(2);
  for (const slot of belt.keys()) state = toss(state, slot, slot % 2 ? 0 : Math.PI);
  assert.equal(toss(state, 6, 0), state);
  assert.equal(intercept(state), null);
  assert.equal(predict(state).outcome, 'empty');
});

test('keyboard favors the printed letter, pairs keyups by code and tolerates absent codes', () => {
  const keys = keyboard();
  assert.equal(keys.press({ key: 'q', code: 'KeyA' }), null);
  assert.equal(keys.press({ key: 'A', code: 'KeyQ' }), 'left');
  assert.equal(keys.direction(), -1);
  keys.release({ key: 'q', code: 'KeyQ' });
  assert.equal(keys.direction(), 0);
  assert.equal(keys.press({ key: 'D' }), 'right');
  assert.equal(keys.direction(), 1);
  keys.release({ key: 'd' });
  assert.equal(keys.direction(), 0);
  assert.equal(keys.press({ key: '1', code: 'Digit1' }), 0);
  keys.release({ key: '&', code: 'Digit1' });
  assert.equal(keys.press({ key: '&', code: 'Digit1' }), 0);
  assert.equal(keys.press({ key: 'z', code: 'KeyY' }), 'undo');
  assert.equal(keys.press({ key: ' ', repeat: true }), 'repeat');
  assert.equal(keys.press({ key: 'r', ctrlKey: true }), null);
});
