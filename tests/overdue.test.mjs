import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, canLatch, chart, distance, fineRate, flankPoint, openShift, reframe, seek, steer,
  toggle, updateRecord,
} from '../public/src/features/overdue/orrery.js';
import { direction, physical, shortcut } from '../public/src/features/overdue/controls.js';
import { guiding, hitBook } from '../public/src/features/overdue/view.js';

function until(s, condition, seconds = 5) {
  for (let i = 0; i < seconds * 60 && !condition(); i++) advance(s, 1 / 60);
  assert.ok(condition(), 'Expected event before ' + seconds + 's elapsed');
}

const desktop = chart(1440, 625);
const portrait = chart(390, 525);
const landscape = chart(844, 225);
const square = chart(400, 224);

test('a shift starts on the first input, not on page load; call numbers and shelves are distinct', () => {
  for (const map of [desktop, portrait, landscape, square]) {
    const s = openShift(map);
    advance(s, 80);
    assert.equal(s.phase, 'ready');
    assert.equal(s.time, 0);
    assert.equal(s.light, 100);
    for (const key of ['color', 'number', 'ring', 'art']) {
      assert.equal(new Set(s.books.map(b => b[key])).size, 4);
    }
    for (const b of s.books) {
      assert.equal(hitBook(s, b), b);
      assert.ok(distance(b.slot, map.library) > map.globe);
      assert.ok(b.slot.x > 0 && b.slot.x < map.w && b.slot.y > 0 && b.slot.y < map.h);
    }
    toggle(s);
    assert.equal(s.tow, s.books[0]);
    assert.equal(s.events[0], 'latch');
  }
});

test('the due bell fires once; each outstanding loan accrues its own fine in real time', () => {
  const s = openShift(desktop);
  steer(s, s.map.spawn);
  advance(s, 23.9);
  assert.equal(fineRate(s), 0);
  assert.equal(s.light, 100);
  advance(s, .6);
  assert.equal(fineRate(s), 6);
  assert.ok(Math.abs(s.light - 97) < .001);
  const b = s.books[0];
  seek(s, b);
  steer(s, b.slot, true);
  until(s, () => b.shelved);
  assert.equal(s.count, 1);
  assert.equal(fineRate(s), 4.5);
  const atStamp = s.light;
  advance(s, 2);
  assert.ok(Math.abs(s.light - (atStamp - 9)) < .001);
  advance(s, 25);
  assert.equal(s.phase, 'lost');
  assert.equal(s.light, 0);
  assert.equal(s.events.filter(e => e === 'bell').length, 1);
  assert.equal(s.events.at(-1), 'lost');
  const time = s.time;
  advance(s, 1);
  toggle(s);
  seek(s, s.books[1]);
  steer(s, s.books[1].slot);
  assert.equal(s.time, time);
  assert.equal(s.phase, 'lost');
  assert.equal(openShift(s.map).count, 0);
});

test('a tug must flank the occluding planet before hooking the evasive volume', () => {
  for (const map of [desktop, portrait, landscape, square]) {
    const s = openShift(map);
    const b = s.books[3];
    const start = b.angle;
    seek(s, b);
    advance(s, 3.5);
    assert.equal(s.tow, null);
    assert.equal(canLatch(s, b), false);
    assert.ok(s.events.includes('rustle'));
    assert.ok(guiding(s));
    assert.notEqual(b.angle, start);
    steer(s, flankPoint(s));
    until(s, () => canLatch(s, b));
    assert.ok(distance(map.planet, s.tug) >= map.planet.r + 29.99);
    assert.ok(b.exposed);
    toggle(s);
    assert.equal(s.tow, b);
    assert.ok(!b.hiding);
    steer(s, b.slot);
    until(s, () => b.shelved);
    assert.equal(s.count, 1);
    assert.equal(s.tow, null);
  }
});

test('the line stretches, brakes under load and releases momentum without a false stamp', () => {
  const s = openShift(desktop);
  const b = s.books[0];
  toggle(s);
  advance(s, .45, 0, 1);
  assert.ok(b.vy > 0 && s.tug.vy > 0 && s.tug.vy < 380);
  assert.ok(distance(b, s.tug) > 125);
  toggle(s);
  const { y, vy } = b;
  advance(s, .2);
  assert.equal(s.tow, null);
  assert.ok(b.y > y && b.vy > 0 && b.vy < vy);
  assert.equal(s.events.at(-1), 'release');
  assert.equal(s.count, 0);
  seek(s, b);
  steer(s, s.books[1].slot, true);
  advance(s, 3);
  assert.equal(s.count, 0);
  assert.equal(s.tow, b);
  steer(s, b.slot);
  until(s, () => s.count === 1);
  assert.deepEqual([b.x, b.y], [b.slot.x, b.slot.y]);
  assert.equal(b.vx, 0);
});

test('taps and queued drags can shelve all four in either shift across aspect ratios', () => {
  for (const map of [desktop, portrait, landscape, square, chart(590, 550), chart(1024, 768)]) {
    for (const night of [false, true]) {
      const s = openShift(map, night, () => .1);
      const slots = s.books.map(b => b.slot);
      for (const b of s.books) {
        if (b.hiding) {
          steer(s, flankPoint(s));
          until(s, () => canLatch(s, b));
        }
        seek(s, b);
        if (b.id % 2 === 0) until(s, () => s.tow === b || b.shelved);
        if (!b.shelved) steer(s, b.slot, true);
        until(s, () => b.shelved);
        advance(s, .15);
      }
      assert.equal(s.phase, 'won');
      assert.equal(s.events.filter(e => e === 'stamp').length, 4);
      assert.equal(s.events.at(-1), 'won');
      assert.equal(s.count, 4);
      assert.ok(s.light > 0);
      assert.equal(fineRate(s), 0);
      assert.equal(distance(s.books[0].slot, slots[0]) > 1, night);
    }
  }
});

test('a rotated screen keeps the current loan, clock and stamps', () => {
  const s = openShift(portrait);
  toggle(s);
  steer(s, s.tow.slot);
  until(s, () => s.count === 1);
  seek(s, s.books[1]);
  until(s, () => s.tow !== null);
  const { time, tow } = s;
  reframe(s, landscape);
  assert.equal(s.time, time);
  assert.equal(s.tow, tow);
  assert.equal(distance(s.books[0], s.books[0].slot), 0);
  steer(s, tow.slot);
  until(s, () => s.count === 2);
});

test('Night shift moves shelves, doubles fines and can end in confiscation', () => {
  const s = openShift(desktop, true, () => .8);
  assert.notEqual(s.books[0].berth, 0);
  steer(s, s.map.spawn);
  advance(s, 11);
  assert.equal(fineRate(s), 12);
  assert.ok(Math.abs(s.light - 88) < .001);
  advance(s, 9);
  assert.equal(s.phase, 'lost');
});

test('only wins count; speed and starlight records improve independently', () => {
  const record = { time: 45, light: 72 };
  assert.equal(updateRecord({ phase: 'lost', time: 32, light: 0 }, record), record);
  const a = updateRecord({ phase: 'won', time: 44, light: 61 }, record);
  const b = updateRecord({ phase: 'won', time: 46, light: 87 }, a);
  assert.deepEqual(a, { time: 44, light: 72 });
  assert.deepEqual(b, { time: 44, light: 87 });
});

test('layout-aware shortcuts pair by physical key and do not drop a second held direction', () => {
  const held = new Map();
  for (const e of [{ key: 'a', code: 'KeyQ' }, { key: 'ArrowLeft', code: 'ArrowLeft' },
    { key: 'z', code: 'KeyW' }]) held.set(physical(e), shortcut(e));
  assert.deepEqual(direction(held), [-1, -1]);
  held.delete(physical({ key: 'Q', code: 'KeyQ' }));
  assert.deepEqual(direction(held), [-1, -1]);
  held.delete(physical({ key: 'ArrowLeft', code: 'ArrowLeft' }));
  assert.deepEqual(direction(held), [0, -1]);
  held.delete(physical({ key: 'w', code: 'KeyW' }));
  assert.deepEqual(direction(held), [0, 0]);
  assert.equal(shortcut({ key: 'e', code: 'KeyD' }), 'line');
  assert.equal(shortcut({ key: 'б', code: 'KeyE' }), 'line');
  assert.equal(shortcut({ key: ' ', code: 'Space' }), 'line');
  assert.equal(shortcut({ key: 'Unidentified', code: 'ArrowRight' }), 'right');
  assert.equal(physical({ key: 'W', code: 'Unidentified' }), 'w');
});
