import test from 'node:test';
import assert from 'node:assert/strict';
import { across, ceiling, circuit, clock, dawn, drop, lift, planets, recharge, Round } from '../public/src/features/gravity/round.js';

const idle = { x: 0, y: 0 };
const up = { x: 0, y: 1 };
const right = { x: 1, y: 0 };

test('clock passes midnight and holds the bells at 5 PM, 8:59 and 9 AM', () => {
  const times = [0, lift - 0.01, lift, lift + 0.5, 26.21, dawn, drop - 1, drop, drop + 2];
  assert.deepEqual(times.map(clock), ['4:45 PM', '4:59 PM', '5:00 PM', '5:00 PM',
    '12:00 AM', '7:30 AM', '8:59 AM', '9:00 AM', '9:00 AM']);
});

for (const planet of planets) {
  test(planet.name + ': gravity pins everything, then lets go, then brings it all back', () => {
    const round = new Round(planet);
    round.step(lift - 0.1, up);
    assert.ok(round.bodies.every(b => b.y === 0));
    assert.equal(round.y, 0);
    assert.equal(round.score, 0);
    round.step(8, up);
    assert.ok(round.bodies.every(b => b.y > 0 && b.x !== b.home));
    assert.equal(round.phase, 'night');
    assert.equal(round.y, ceiling);
    round.step(dawn - round.t + 0.01, right);
    assert.equal(round.phase, 'dawn');
    assert.ok(round.loot.some(gem => gem.risky && gem.value === 150));
    const lanes = round.bodies.map(body => body.x);
    round.step(9, idle);
    assert.deepEqual(round.bodies.map(body => body.x), lanes);
    round.step(1.1, up);
    assert.equal(round.phase, 'fall');
    assert.ok(round.y < ceiling);
    assert.equal(round.loot.length, 0);
    round.step(3, up);
    assert.equal(round.phase, 'over');
    assert.equal(round.y, 0);
    assert.equal(round.events.filter(e => e.type === 'impact').length, round.bodies.length);
    assert.ok(round.bodies.every(b => b.y === 0));
  });
}

test('dawn bait, spilled loot, and a clean +250 landing depend on position at the bell', () => {
  for (const landing of ['under', 'above', 'clear']) {
    const round = new Round(planets[0]);
    round.step(dawn + 0.1, idle);
    const cow = round.bodies[0];
    round.x = cow.x + circuit;
    round.y = 0;
    round.step(0.1, idle);
    assert.ok(round.events.some(e => e.value === 150));
    if (landing === 'above') round.y = ceiling;
    if (landing === 'clear') round.x -= 3;
    round.step(drop - round.t - 0.3, idle);
    assert.equal(round.hazard?.kind, landing === 'under' ? 'cow' : undefined);
    const score = round.score;
    round.step(0.4, idle);
    round.step(4.6, right);
    assert.equal(round.score, landing === 'under' ? Math.floor(score / 2) : score + (landing === 'clear' ? 250 : 0));
    const final = round.score;
    round.step(3, idle);
    assert.equal(round.score, final);
  }
});

test('pulse catches clusters across the seam, recharges, and does not double count', () => {
  const round = new Round(planets[0]);
  round.step(12, idle);
  round.loot = [0, 1, 2, 3].map(i => ({ x: circuit - 2 - i / 2, value: 40, y: 5 }));
  const initial = round.score;
  round.step(0.01, { ...idle, pulse: true });
  assert.equal(round.score - initial, 200);
  assert.equal(round.multiplier, 2);
  assert.ok(round.cooldown > 0);
  round.step(recharge - 0.1, { ...idle, pulse: true });
  assert.equal(round.multiplier, 1);
  assert.equal(round.events.filter(e => e.type === 'pulse').length, 1);
  round.step(0.2, { ...idle, pulse: true });
  assert.equal(round.events.filter(e => e.type === 'pulse').length, 2);
  assert.equal(round.score - initial, 200);
  assert.equal(across(circuit - 1, 0), -1);
});
