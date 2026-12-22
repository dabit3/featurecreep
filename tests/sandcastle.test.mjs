import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Beach, bindTime, capacity, forecast, siteX, warningTime,
} from '../public/src/features/sandcastle/weather.js';

const day = '2026-12-22';

test('a UTC date replays the same forecast, with different winds on another day or in practice', () => {
  const daily = forecast(day);
  assert.deepEqual(daily, new Beach(day).gusts);
  assert.notDeepEqual(daily, forecast('2026-12-23'));
  assert.notDeepEqual(daily, forecast('practice-1'));
  assert.equal(new Set(daily.map(g => g.direction)).size, 2);
  for (const [i, g] of daily.entries()) {
    assert.ok(g.start - warningTime > (daily[i - 1]?.end ?? 0));
    assert.ok(g.end > g.start && g.power < 1.01);
  }
});

test('a pause orders one tower under the shade; rain during the bucket pat binds it', () => {
  const b = new Beach(day);
  b.step(.75);
  assert.equal(b.child.job, null);
  const origin = b.child.x;
  b.step(.4);
  assert.equal(b.child.job.site, 5);
  assert.ok(b.child.x < origin);
  b.step(.5);
  assert.ok(b.child.pat > 0);
  b.rain();
  b.step(1);
  assert.equal(b.child.job, null);
  assert.equal(b.towers.length, 4);
  assert.ok(b.towers[3].wet);
  b.step(2);
  assert.equal(b.ordered, 4);
  assert.equal(b.cloud.water, capacity - 1);
});

test('dry sand condensation costs a new order; the surf instead restores a full cloud', () => {
  const b = new Beach(day);
  b.rain();
  b.step(1.1);
  assert.equal(b.cloud.water, capacity);
  assert.equal(b.ordered, 4);
  assert.equal(b.saved, 0);
  b.steer(siteX(13));
  for (let i = 0; i < capacity; i++) {
    b.rain();
    b.step(.34);
  }
  assert.equal(b.cloud.water, 0);
  b.steer(.09);
  b.step(5, 0, true);
  assert.ok(b.offshore);
  assert.equal(b.cloud.water, capacity);
  assert.equal(b.refills, 1);
  assert.equal(b.ordered, 4);
});

test('one Surf tap holds an empty cloud against a shoreward gust until full', () => {
  const b = new Beach('2026-12-24');
  assert.equal(b.next.direction, 1);
  b.steer(siteX(2));
  b.step(b.next.start - capacity * .36);
  for (let i = 0; i < capacity; i++) {
    b.rain();
    b.step(.36);
  }
  assert.equal(b.cloud.water, 0);
  b.steer(.08);
  b.step(1.5);
  assert.ok(b.offshore);
  b.step(2.5);
  assert.equal(b.cloud.water, capacity);
  assert.equal(b.refills, 1);
  assert.equal(b.ordered, 3);
  assert.equal(b.destination, null);
});

test('manual steering can leave the surf before filling up', () => {
  const b = new Beach(day);
  b.cloud.water = 0;
  b.steer(.08);
  b.step(1.1);
  assert.ok(b.offshore);
  b.step(.5, 1);
  assert.equal(b.destination, null);
  assert.ok(!b.offshore);
  assert.equal(b.cloud.water, 0);
});

test('in a crowded row a drop hits the nearer bucket job instead of the finished keep', () => {
  const beach = new Beach(day);
  beach.cloud.x = siteX(3);
  beach.step(1.1);
  assert.equal(beach.child.job.site, 3);
  beach.cloud.x -= .016;
  beach.rain();
  beach.step(1.6);
  assert.ok(beach.towers.find(t => t.site === 3).wet);
  assert.ok(!beach.towers.find(t => t.site === 2).wet);
});

test('the same wind pushes an empty cloud farther, and a light cloud takes longer to dip', () => {
  const heavy = new Beach(day);
  const light = new Beach(day);
  for (const b of [heavy, light]) {
    b.step(b.next.start - .8);
    b.cloud.x = siteX(8);
  }
  light.cloud.water = 0;
  heavy.step(1.9);
  light.step(1.9);
  assert.ok(light.cloud.height > heavy.cloud.height);
  assert.ok(Math.abs(light.cloud.x - siteX(8)) > 2 * Math.abs(heavy.cloud.x - siteX(8)));
  heavy.step(.4, 0, true);
  light.step(.4, 0, true);
  assert.equal(heavy.cloud.height, 0);
  assert.ok(light.cloud.height > .6);
});

test('the first unwatched tower falls onto its downwind neighbor, unless rain stops the chain', () => {
  for (const seed of [day, '2026-12-24']) {
    const events = [];
    const b = new Beach(seed, (type, tower) => events.push([type, tower?.site]));
    b.step(12);
    const east = b.gusts[0].direction === 1;
    assert.deepEqual(b.result, { won: false, flag: east ? 'Gold' : 'Coral', chain: true });
    assert.deepEqual(events.filter(e => e[0] === 'fall'), [['fall', 5], ['fall', east ? 8 : 2]]);
    const protectedBeach = new Beach(seed, type => events.push([type]));
    protectedBeach.step(2.2);
    protectedBeach.steer(siteX(east ? 8 : 2), true);
    protectedBeach.step(8);
    assert.ok(events.some(([type]) => type === 'stop'));
    assert.equal(protectedBeach.result, null);
    assert.equal(protectedBeach.towers.filter(t => t.flag >= 0).length, 3);
  }
});

test('water expires and a flag can fall on its own', () => {
  const b = new Beach(day);
  b.steer(.08);
  b.step(15);
  assert.deepEqual(b.result, { won: false, flag: 'Coral', chain: false });
  const time = b.time;
  b.step(3);
  b.rain();
  assert.equal(b.time, time);
  assert.equal(b.spent, 0);
});

test('each falling neighbor propagates an impact and the last gust waits for the result', () => {
  const b = new Beach(day);
  b.step(2.3);
  b.steer(siteX(4));
  b.step(2.4);
  assert.equal(b.towers.length, 5);
  b.passed = 4;
  b.time = b.next.end - .01;
  b.towers[3].life = .001;
  b.step(.5);
  assert.equal(b.passed, 5);
  assert.equal(b.result, null);
  b.step(3);
  assert.equal(b.towers.length, 2);
  assert.deepEqual(b.result, { won: false, flag: 'Coral', chain: true });
});

test('touring the flags and returning to the surf wins consecutive days in real time', () => {
  for (let d = 1; d <= 31; d++) {
    const warnings = [];
    const b = new Beach('2026-12-' + String(d).padStart(2, '0'), type => {
      if (type === 'warning') warnings.push(b.time);
    });
    const play = seconds => {
      const hz = d % 2 ? 30 : 60;
      for (let i = 0; i < Math.round(seconds * hz); i++) b.step(1 / hz);
    };
    for (let lap = 0; lap < 6 && !b.result; lap++) {
      for (const site of [2, 8, 13]) {
        b.steer(siteX(site), true);
        play(1.1);
      }
      b.steer(.08);
      play(4.7);
    }
    assert.equal(b.result?.won, true, b.seed);
    assert.equal(b.passed, 5);
    assert.ok(b.refills >= 2);
    assert.equal(warnings.length, 5);
    assert.ok(warnings.every((t, i) => Math.abs(t - b.gusts[i].start + warningTime) < .02));
    assert.ok(b.towers.filter(t => t.flag >= 0).every(t => t.life > 0 && t.life <= bindTime));
  }
});
