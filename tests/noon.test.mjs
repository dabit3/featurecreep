import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, clockTime, deadline, hands, towers } from '../public/src/features/noon/race.js';
import { Brakes, actionFor } from '../public/src/features/noon/keys.js';

test('the dial starts frozen at 11:57 and all three tips follow the clock', () => {
  const race = new Race();
  race.advance(100);
  assert.equal(clockTime(race.time), '11:57:00');
  assert.equal(race.remaining, 180);
  assert.deepEqual(hands.map(hand => race.handAngle(hand)), [0, -18, -1.5]);
  assert.equal(race.jump(), true);
  assert.equal(race.jump(), false);
  race.advance(2.5);
  assert.equal(clockTime(race.time), '11:57:12');
  assert.equal(race.lastJump, null);
  assert.deepEqual(hands.map(hand => race.handAngle(hand)), [72, -16.8, -1.4]);
});

// Enter an arc from a known dial position. Crossings, not a list of mocked
// contacts, determine which hands are billed when the courier lands.
function approach(time, angle) {
  const race = new Race();
  race.time = time;
  race.distance = race.tower.start - angle;
  race.phase = 'running';
  return race;
}

for (const [time, angle, names, cost, saved] of [
  [20, 140, 'Second', 1, 0],
  [20, -5, 'Minute', 60, 0],
  [20, 31, 'Hour', 3600, 0],
  [26, 10, 'Hour Minute', 60, 3540],
  [56, 30, 'Hour Second', 1, 3599],
  [56, -4, 'Minute Second', 1, 59],
  [56, 13, 'Hour Minute Second', 1, 3599],
]) {
  test('one landing charges only the fastest of: ' + names, () => {
    const race = approach(time, angle);
    race.jump();
    race.advance(race.tower.air - .01);
    assert.equal(race.lastJump, null);
    race.advance(.01);
    assert.equal(race.lastJump.hands.map(h => h.name).join(' '), names);
    assert.equal(race.lastJump.cost, cost);
    assert.equal(race.lastJump.saved, saved);
    assert.ok(Math.abs(race.time - time - race.tower.rate * race.tower.air - cost) < 1e-7);
    assert.equal(race.phase, cost === 3600 ? 'noon' : 'running');
  });
}

test('unprotected crossings trip on the first hand even across a long frame', () => {
  for (const [time, angle, name] of [[20, 140, 'Second'], [20, -5, 'Minute'], [26, 10, 'Hour']]) {
    const race = approach(time, angle);
    race.advance(4);
    assert.equal(race.phase, 'tripped');
    assert.equal(race.hit.name, name);
    const age = race.age;
    assert.equal(race.jump(), false);
    race.advance(20);
    assert.equal(race.age, age);
  }
});

test('braking slows only the courier; even from a crawl a leap covers the full arc', () => {
  const slow = approach(0, 240);
  const run = approach(0, 240);
  slow.brake = true;
  for (const race of [slow, run]) race.advance(1);
  assert.equal(slow.time, run.time);
  assert.ok(slow.distance < run.distance / 10);
  const gap = run.distance - slow.distance;
  for (const race of [slow, run]) {
    race.jump();
    race.advance(1);
  }
  assert.equal(slow.slowing, false);
  assert.ok(Math.abs(run.distance - slow.distance - gap) < 1e-7);
  slow.advance(.2);
  assert.equal(slow.slowing, true);
});

test('noon beats a tie, and a final airborne toll is settled before victory', () => {
  const race = approach(179.4, 244);
  race.distance += 720;
  race.advance(1);
  assert.equal(race.phase, 'noon');
  assert.equal(clockTime(race.time), '12:00:00');
  const billed = approach(179.5, 242);
  billed.distance += 720;
  billed.jump();
  billed.cleared.push(hands[0]);
  billed.advance(1);
  assert.equal(billed.lastJump.cost, 1);
  assert.equal(billed.phase, 'noon');
});

const runs = [
  [3.18, 6.85, 10.97, 16.90, 22.17, 23.07],
  [2.07, 4.17, 8.77, 13.35, 17.00, 18.45],
  [2.20, 4.00, 7.07, 10.60, 13.03, 14.82],
];

for (const [index, tower] of towers.entries()) {
  test(tower.name + ': two laps and two triple jumps at varying frame rates', () => {
    for (const fps of [1, 30, 60, 144]) {
      const race = new Race(index);
      race.jump();
      for (const [i, at] of runs[index].entries()) {
        while (race.age < at - 1e-7 && race.phase === 'running') {
          race.advance(Math.min(1 / fps, at - race.age));
        }
        assert.equal(race.phase, 'running');
        race.brake = i % 3 === 1;
        if (!race.brake) assert.equal(race.jump(), true);
      }
      race.advance(15);
      assert.equal(race.phase, 'won');
      assert.equal(race.distance, 720);
      assert.equal(race.triples, 2);
      assert.equal(race.saves, 2);
      assert.ok(race.time < deadline);
      assert.ok(Math.abs(race.time - tower.rate * race.age - 4) < 1e-7);
    }
  });

  test(tower.name + ': the playable cues lead to a win with human reaction delays', () => {
    for (const delay of [0, .2, .4]) {
      const race = new Race(index);
      race.jump();
      let last = '';
      let respond = 0;
      while (race.phase === 'running' && race.age < 40) {
        const cue = race.guide();
        if (cue !== last) respond = race.age + delay;
        last = cue;
        if (race.age >= respond) {
          if (cue === 'slow') race.brake = true;
          if (cue === 'jump' || cue === 'triple') {
            race.brake = false;
            race.jump();
          }
        }
        race.advance(1 / 60);
      }
      assert.equal(race.phase, 'won');
      assert.equal(race.triples, 2);
    }
  });
}

test('the approaching hour keeps the Slow cue until the player actually brakes', () => {
  for (const [index, jump, lateBrake] of [[0, 3.18, 7.42], [1, 2.2, 4.68], [2, 2.2, 4.47]]) {
    const race = new Race(index);
    race.jump();
    race.advance(jump);
    race.jump();
    race.advance(lateBrake - .5 - jump);
    for (let frame = 0; frame <= 30; frame++) {
      assert.equal(race.guide(), 'slow');
      if (frame < 30) race.advance(1 / 60);
    }
    race.brake = true;
    assert.equal(race.guide(), 'jump');
    race.advance(.4);
    assert.equal(race.jump(), true);
    race.advance(race.tower.air);
    assert.equal(race.lastJump.cost, 60);
    assert.equal(race.phase, 'running');
  }
});

test('a late Observatory brake targets a triple only with time to react', () => {
  for (const at of [4.35, 4.42, 4.43, 4.47, 4.51]) {
    const race = new Race(2);
    race.jump();
    race.advance(2.2);
    race.jump();
    race.advance(at - race.age);
    if (at <= 4.42) assert.equal(race.guide(), 'slow');
    race.brake = true;
    if (at >= 4.43) {
      // A mathematically possible triple can leave just 29 ms to jump.
      assert.equal(race.guide(), 'jump');
      race.advance(.4);
      race.jump();
      race.advance(race.tower.air);
      assert.equal(race.lastJump.cost, 60);
      assert.equal(race.phase, 'running');
      continue;
    }
    assert.equal(race.guide(), 'wait');
    while (race.guide() === 'wait') race.advance(1 / 60);
    assert.equal(race.guide(), 'triple');
    race.advance(.4);
    race.brake = false;
    race.jump();
    race.advance(race.tower.air);
    assert.equal(race.lastJump.cost, 1);
    assert.equal(race.triples, 1);
  }
});

test('assistive clicks toggle Slow without releasing held keys or fingers', () => {
  const b = new Brakes();
  b.toggle();
  assert.equal(b.active, true);
  b.toggle();
  assert.equal(b.active, false);
  b.toggle();
  b.press({ key: 'S', code: 'KeyS' });
  b.pointers.add(7);
  b.toggle(false);
  b.pointers.clear();
  assert.equal(b.active, true);
  b.release({ key: 's', code: 'KeyS' });
  assert.equal(b.active, false);
  b.toggle();
  b.clear();
  assert.equal(b.active, false);
});

test('key labels choose the action, physical keys pair releases, holds stay independent', () => {
  assert.equal(actionFor('w'), 'jump');
  assert.equal(actionFor('Z'), null);
  for (const key of [' ', 'ArrowUp', 'W']) assert.equal(actionFor(key), 'jump');
  for (const key of ['ArrowDown', 'Shift', 'S', 'b']) assert.equal(actionFor(key), 'slow');
  const b = new Brakes();
  b.press({ key: 'Z', code: 'KeyW' });
  assert.equal(b.active, false);
  b.press({ key: 'B', code: 'KeyN' });
  b.press({ key: 'Shift', code: 'ShiftRight' });
  b.release({ key: 'Shift', code: 'ShiftRight' });
  assert.equal(b.active, true);
  b.release({ key: 'n', code: 'KeyN' });
  assert.equal(b.active, false);
  b.press({ key: 'S', code: '' });
  assert.equal(b.active, true);
  b.pointers.add(7);
  b.release({ key: 's' });
  assert.equal(b.active, true);
  b.clear();
  assert.equal(b.active, false);
});
