import test from 'node:test';
import assert from 'node:assert/strict';
import { board, brisk, clearAt, dryTime, periods, pressureFor, SchoolDay, writeTime } from '../public/src/features/homework/lesson.js';
import { action, aim, contact, physical, Wipe } from '../public/src/features/homework/controls.js';

function pass(day, word, force = .25, direction = 1) {
  const dx = direction * word.width / 2;
  day.stroke({ x: word.x - dx, y: word.y }, { x: word.x + dx, y: word.y }, force);
}

test('eraser clears swept ink, not stationary taps, and sends one crisp answer per star', () => {
  const day = new SchoolDay();
  const star = day.slots[0];
  pass(day, star);
  day.tick(10);
  assert.equal(day.remaining, 32);
  day.start();
  day.stroke(star, star, 1);
  assert.equal(star.covered, 0);
  const start = { x: star.x - star.width / 2, y: star.y };
  day.stroke(start, { x: start.x + 10, y: start.y }, .25);
  assert.ok(star.covered > 0 && star.residue < 1);
  assert.equal(day.sheet.length, 0);
  pass(day, star);
  assert.equal(star.residue, .2);
  assert.equal(day.sheet[0], star);
  assert.equal(day.score, 200);
  assert.equal(day.left, 7);
  day.tick(dryTime + .01);
  pass(day, star, 1, -1);
  assert.equal(day.mistakes, 0);
  assert.equal(day.sheet.length, 1);
  pass(day, day.slots[5], brisk);
  assert.equal(day.sheet[1].residue, clearAt);
  assert.equal(day.score, 425);
});

test('fast flicks sample the entire row, reward notes and only penalize the stars', () => {
  const day = new SchoolDay();
  day.start();
  day.stroke({ x: 0, y: 75 }, { x: board.width, y: 75 }, pressureFor(3000));
  assert.deepEqual(day.sheet.map(w => w.slot), [0, 1, 2]);
  assert.ok(day.sheet.every(word => word.smeared));
  assert.equal(day.score, 180);
  assert.equal(day.mistakes, 1);
  assert.equal(day.grade, 'A');
  pass(day, day.slots[5], pressureFor(100, .9));
  assert.equal(day.phase, 'failed');
  assert.equal(day.grade, 'F');
  pass(day, day.slots[7]);
  assert.equal(day.sheet.length, 4);
  day.retry();
  assert.equal(day.phase, 'ready');
  assert.equal(day.mistakes, 0);
  assert.equal(day.score, 0);
  assert.equal(day.warning, null);
});

test('over-scrubbing a wet ghost updates the original answer and breaks the streak only once', () => {
  const events = [];
  const day = new SchoolDay(type => events.push(type));
  day.start();
  const first = day.slots[0];
  pass(day, first);
  pass(day, first, .25, -1);
  pass(day, first);
  assert.equal(day.sheet.length, 1);
  assert.equal(day.mistakes, 1);
  assert.equal(day.streak, 0);
  assert.equal(day.score, 0);
  assert.deepEqual(events, ['transfer', 'smear']);
  pass(day, day.slots[7]);
  assert.equal(day.score, 200);
});

test('the teacher warns before adding a new word and protects the nib until writing finishes', () => {
  const events = [];
  const day = new SchoolDay(type => events.push(type));
  day.start();
  day.tick(6);
  assert.deepEqual(events, ['warning']);
  assert.equal(day.slots[day.warning.slot], null);
  const seconds = day.warning.at - day.elapsed;
  assert.ok(seconds >= 2);
  day.tick(seconds);
  const added = day.slots[4];
  assert.ok(added.star);
  pass(day, added);
  assert.equal(added.covered, 0);
  day.tick(writeTime + .01);
  pass(day, added);
  assert.equal(day.sheet[0], added);
  assert.deepEqual(events, ['warning', 'rewrite', 'transfer']);
  day.tick(50);
  assert.equal(day.phase, 'dirty');
  assert.equal(day.remaining, 0);
  assert.equal(events.at(-1), 'bell');
});

test('rewrites never cover uncleared work or change submitted answers under a countdown', () => {
  const day = new SchoolDay();
  day.prepare(1, 500, 1);
  day.start();
  day.tick(10);
  assert.equal(day.warning, null);
  const word = day.slots.find(w => w.star);
  pass(day, word);
  assert.equal(day.warning.slot, word.slot);
  pass(day, word, 1, -1);
  assert.equal(day.mistakes, 0);
  day.tick(2.1);
  assert.equal(day.sheet[0], word);
  assert.notEqual(day.slots[word.slot], word);
  assert.equal(day.left, 9);
  day.tick(day.remaining);
  assert.equal(day.phase, 'dirty');
  day.retry();
  assert.equal(day.score, 500);
  assert.equal(day.grade, 'A');
  assert.equal(day.remaining, 28);
});

test('all three lessons, including six rewrites, can be completed before the bell for A+', () => {
  const day = new SchoolDay();
  let score = 0;
  for (const [i, lesson] of periods.entries()) {
    assert.equal(day.lesson, lesson);
    const count = day.left + lesson.rewrites.length;
    day.start();
    while (day.phase === 'playing') {
      const word = day.slots.find(w => w && !w.done);
      pass(day, word, word.star ? .2 : .98);
      day.tick(1);
    }
    assert.equal(day.written, i + 1);
    assert.equal(day.sheet.length, count);
    assert.equal(new Set(day.sheet.map(w => w.text)).size, count);
    assert.ok(day.sheet.every(w => !!w.text && w.star !== w.smeared));
    assert.equal(day.grade, 'A+');
    assert.ok(day.remaining > 0 && day.score > score);
    score = day.score;
    day.next();
    assert.equal(day.score, score);
  }
  assert.equal(day.phase, 'won');
});

test('fast clears still require every rewrite and carry one lost star per period into the final grade', () => {
  const day = new SchoolDay();
  for (const lesson of periods) {
    day.start();
    for (const word of day.slots) {
      if (word) pass(day, word, word.star && !day.mistakes ? 1 : .2);
    }
    for (const star of lesson.rewrites) {
      assert.equal(day.phase, 'playing');
      assert.equal(day.left, 0);
      const { at, slot } = day.warning;
      day.tick(at - day.elapsed);
      day.tick(writeTime + .01);
      assert.equal(day.left, 1);
      assert.equal(day.slots[slot].star, star);
      pass(day, day.slots[slot]);
    }
    assert.equal(day.written, lesson.rewrites.length);
    assert.equal(day.mistakes, 1);
    assert.ok(day.phase === 'between' || day.phase === 'won');
    day.next();
  }
  assert.equal(day.grade, 'C');
});

test('keyboard selection skips gaps and a held wipe stays within the selected word', () => {
  const day = new SchoolDay();
  assert.equal(aim(day, 3, 'next'), 5);
  assert.equal(aim(day, 8, 'right'), 8);
  assert.equal(aim(day, 1, 'down'), 4);
  assert.equal(aim(day, 4, 'up'), 1);
  assert.equal(aim(day, 4, 'left'), 3);
  const wipe = new Wipe(day.slots[0]);
  day.start();
  for (let i = 0; i < 85 && !day.mistakes; i++) {
    const { from, to } = wipe.advance(1 / 60, false);
    day.stroke(from, to, .16);
    day.tick(1 / 60);
    if (i === 25) assert.equal(day.score, 200);
  }
  assert.equal(day.sheet.length, 1);
  assert.equal(day.mistakes, 1);
  assert.equal(aim(day, 8, 'next'), 1);
});

test('physical releases pair across layouts, key names take priority and pressure ignores mouse defaults', () => {
  assert.equal(action({ key: 'a', code: 'KeyQ' }), 'left');
  assert.equal(action({ key: 'z', code: 'KeyW' }), 'up');
  assert.equal(action({ key: 'ß', code: 'KeyD' }), 'right');
  assert.equal(action({ key: 'ArrowDown' }), 'down');
  assert.equal(action({ key: 'Unidentified', code: 'ShiftRight' }), 'brisk');
  assert.equal(action({ key: ' ', code: 'Unidentified' }), 'gentle');
  assert.equal(action({ key: 'Unidentified', code: 'Space' }), 'gentle');
  assert.equal(physical({ key: 'A', code: 'KeyQ' }), physical({ key: 'q', code: 'KeyQ' }));
  assert.equal(physical({ key: 'D' }), physical({ key: 'd' }));
  const point = { clientX: 150, clientY: 75, timeStamp: 1234, pressure: .99 };
  const bounds = { left: 50, top: 25, width: 200, height: 100 };
  assert.deepEqual(contact(point, bounds), { x: 500, y: 225, t: 1.234, force: 0 });
  assert.equal(contact({ ...point, pointerType: 'pen' }, bounds).force, .99);
});
