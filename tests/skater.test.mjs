import test from 'node:test';
import assert from 'node:assert/strict';
import { Pressing, bypassed, cueTime, grade, hop, master, needleAt, records, recovery }
  from '../public/src/features/skater/pressing.js';
import { geometry } from '../public/src/features/skater/turntable.js';

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' != ' + y);
const [waltz] = records;

for (const record of records) {
  test(record.name + ': timed leaps remove every audience sound but no melody', () => {
    const take = new Pressing(record);
    for (const noise of record.noises) {
      if (take.cuts.some(c => bypassed(c, noise.time))) continue;
      const cluster = record.noises.filter(n => n.time >= noise.time && n.time < noise.time + record.leap);
      const midpoint = (noise.time + cluster.at(-1).time) / 2;
      take.advance(midpoint - record.leap / 2 - take.time);
      assert.equal(take.onBeat, true);
      assert.ok(take.jump());
      assert.equal(take.jump(), undefined);
      assert.equal(take.onBeat, false);
    }
    take.advance(record.duration - take.time + .01);
    assert.equal(take.phase, 'cue');
    assert.equal(take.jump(), undefined);
    take.advance(cueTime);
    assert.equal(take.phase, 'listen');
    const { events, bridges, duration } = take.edit;
    const kinds = new Set(record.noises.map(m => m.kind));
    assert.equal(take.original.events.filter(e => kinds.has(e.kind)).length, record.noises.length);
    assert.equal(events.filter(e => kinds.has(e.kind)).length, 0);
    assert.deepEqual(events.filter(e => e.kind === 'note').map(e => e.pitch), record.notes.map(n => n.pitch));
    assert.deepEqual(events.filter(e => e.kind === 'hop').map(e => e.at), bridges.map(b => b.at));
    close(duration, record.duration - bridges.length * (record.leap - hop));
    for (const e of events) {
      if (e.kind !== 'hop') close(needleAt(take.edit, e.at), e.time);
    }
    take.advance(duration);
    assert.equal(take.phase, 'result');
    assert.equal(take.result.clean, true);
    assert.equal(take.result.quality, 100);
    take.replay();
    assert.equal(take.phase, 'cue');
    take.advance(cueTime + duration + .01);
    assert.equal(take.phase, 'result');
    assert.equal(take.edit.events, events);
  });
}

test('the stylus crosses the actual cut between two projected grooves', () => {
  const take = new Pressing(waltz);
  take.advance(2);
  const cut = take.jump();
  take.advance(waltz.duration - take.time + cueTime + cut.start + hop / 2);
  const g = geometry({ cx: 600, cy: 400, rx: 415, ry: 200 }, take, 0);
  const first = g.point(cut.start, 0), second = g.point(cut.end, 1);
  const contact = g.track(take.time);
  assert.equal(contact.cut, cut);
  close(contact.f, .5);
  close(contact.x, (first.x + second.x) / 2);
  close(contact.y, (first.y + second.y) / 2);
  take.advance(hop);
  assert.equal(g.track(take.time).lane, 1);
});

test('the first jump cue for a double cough covers both peaks', () => {
  const encore = records[2];
  const take = new Pressing(encore);
  take.advance(encore.noises[0].time - encore.leap + .04);
  assert.equal(take.onBeat, false);
  take.advance(.4);
  assert.equal(take.onBeat, true);
  const cut = take.jump();
  assert.equal(encore.noises.filter(n => bypassed(cut, n.time)).length, 2);
});

test('the full leap fits the phone width even on the outside groove', () => {
  for (const record of records) {
    const base = { cx: .5, cy: 0, rx: .79, ry: .4, portrait: true };
    for (let t = 0; t <= record.duration - record.leap; t += .05) {
      const take = new Pressing(record);
      take.advance(t);
      take.jump();
      take.advance(.5 * record.leap);
      const { x } = geometry(base, take, 0).track(take.time);
      // The split pose spans .59 screen widths, with its waist 61% across.
      assert.ok(x > .59 * .61 && 1 - x > .59 * .39);
    }
  }
});

test('early, late and careless edits produce different feedback and different audio', () => {
  const at = waltz.noises[0].time;
  const early = { start: at - .97, end: at - .01 };
  const late = { start: at + .01, end: at + .97 };
  assert.match(grade(waltz, [early]).advice, /later/);
  assert.match(grade(waltz, [late]).advice, /earlier/);
  const take = new Pressing(waltz);
  take.jump();
  take.advance(waltz.duration + cueTime + waltz.duration);
  assert.equal(take.result.clean, false);
  assert.equal(take.result.lost, 2);
  assert.equal(take.result.remaining, 3);
  assert.equal(take.edit.events.filter(e => e.kind === 'note').length, waltz.notes.length - 2);
  assert.equal(take.edit.events.filter(e => e.kind === 'cough').length, 2);
  assert.ok(take.result.quality < grade(waltz, []).quality);
});

test('a cut removes the takeoff attack, keeps the landing and respects recovery', () => {
  const start = waltz.noises[0].time, end = waltz.notes[3].time;
  const edit = master(waltz, [{ start, end }]);
  assert.ok(!edit.events.some(e => e.time === start));
  close(edit.events.find(e => e.time === end).at, start + hop);
  const take = new Pressing(waltz);
  take.jump();
  take.advance(waltz.leap);
  assert.equal(take.ready, false);
  take.advance(recovery);
  assert.equal(take.ready, true);
  take.advance(waltz.duration - take.time - waltz.leap / 2);
  assert.equal(take.jump(), undefined);
  take.advance(waltz.duration);
  assert.equal(take.jump(), undefined);
});
