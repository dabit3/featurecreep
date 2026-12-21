import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bounds, Concert, dailyExhibit, exhibits, finaleLength, judge, marker,
} from '../public/src/features/swap/concert.js';

test('the score shows the winning window in the final second of every exhibit', () => {
  const daily = Array.from({ length: 365 }, (_, i) => dailyExhibit(new Date(Date.UTC(2026, 0, i + 1))));
  for (const exhibit of [...exhibits, ...daily]) {
    const { duration } = exhibit;
    const { open, close } = bounds(exhibit);
    assert.ok(duration - 1000 < open && open < close && close < duration);
    assert.equal(marker(exhibit, 0), 0);
    assert.equal(marker(exhibit, duration - 1000), .6);
    assert.equal(marker(exhibit, duration), 1);
    assert.ok(.6 < marker(exhibit, open) && marker(exhibit, open) < marker(exhibit, close));
    assert.ok(marker(exhibit, close) < 1);
    for (const time of [open, duration - exhibit.lead, close]) {
      const act = judge(exhibit, time);
      assert.ok(act.saved && act.finished && act.fell && act.bow && act.won);
      assert.deepEqual(act.cheers.map(p => p.seat), ['cat']);
    }
    assert.equal(judge(exhibit, open - 1).won, false);
    assert.equal(judge(exhibit, close + 1).won, false);
  }
});

test('a near miss saves only one goal; the loudest disaster beats a silent timeout', () => {
  const [milk] = exhibits;
  const { open, close } = bounds(milk);
  const early = judge(milk, open - 1);
  const late = judge(milk, close + 1);
  const disaster = judge(milk, 140);
  const timeout = judge(milk, milk.duration);
  assert.ok(early.saved && !early.finished && !early.bow);
  assert.equal(early.cheers.length, 0);
  assert.ok(!late.saved && late.finished && late.bow);
  assert.deepEqual(late.cheers.map(p => p.seat), ['owl', 'bird']);
  assert.ok(!disaster.saved && !disaster.finished && disaster.fell && disaster.bow);
  assert.deepEqual(disaster.cheers.map(p => p.seat), ['bird', 'dog']);
  assert.ok(timeout.missed && !timeout.fell && !timeout.bow);
  assert.equal(timeout.cheers.length, 0);
  assert.ok(disaster.damage > timeout.damage && disaster.damage > late.damage);
  assert.ok(disaster.damage > judge(milk, 1500).damage);
});

test('pause freezes input, the swap locks once, and retry clears the finale', () => {
  const run = new Concert(exhibits[1]);
  const { duration, lead } = run.exhibit;
  run.start();
  run.advance(duration - lead);
  run.paused = true;
  run.advance(10000);
  run.swap();
  assert.equal(run.time, duration - lead);
  assert.equal(run.act, null);
  run.paused = false;
  run.swap();
  const act = run.act;
  assert.ok(act.won);
  run.advance(800);
  run.swap();
  assert.equal(run.act, act);
  run.paused = true;
  run.advance(finaleLength);
  assert.equal(run.finale, 800);
  run.start();
  assert.equal(run.exhibit, exhibits[1]);
  assert.equal(run.time, 0);
  assert.equal(run.finale, 0);
  assert.equal(run.act, null);
  run.advance(duration + 30);
  assert.equal(run.phase, 'swap');
  assert.ok(run.act.missed);
  run.advance(finaleLength);
  assert.equal(run.phase, 'result');
});

test('the daily show is stable all day and changes at UTC midnight', () => {
  const today = dailyExhibit(new Date('2026-12-21T00:00:00Z'));
  const tomorrow = dailyExhibit(new Date('2026-12-21T19:00:00-05:00'));
  assert.deepEqual(today, dailyExhibit(new Date('2026-12-21T23:59:59.999Z')));
  assert.equal(today.date, '2026-12-21');
  assert.equal(tomorrow.date, '2026-12-22');
  assert.notEqual(today.prop, tomorrow.prop);
  assert.notDeepEqual(bounds(today), bounds(tomorrow));
});
