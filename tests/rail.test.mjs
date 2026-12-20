import test from 'node:test';
import assert from 'node:assert/strict';
import { LONG, SHORT, crease, distance, lerp, paperFrame, railway, timetable } from '../public/src/features/rail/route.js';
import { LIMIT, STEP, Service } from '../public/src/features/rail/service.js';

function until(s, predicate, timeout = 12) {
  for (let i = 0; i < timeout / STEP; i++) {
    if (predicate()) return;
    s.advance(STEP);
  }
  assert.fail(`Stuck in ${s.phase} at ${s.progress}`);
}

function fold(s, seconds) {
  const { join, pin } = s.stop;
  const frames = 30;
  for (let i = 0; i <= frames; i++) {
    s.pull(lerp(pin, join, i / frames));
    s.advance(seconds / frames);
  }
  s.release();
  until(s, () => s.phase === 'ride');
}

test('nightly routes vary, repeat on retry, and are physically printed on the back', () => {
  for (let night = 1; night <= 120; night++) {
    const route = timetable(night);
    assert.deepEqual(route, timetable(night));
    const names = route.map(s => s.station);
    assert.equal(new Set(names).size, 3);
    assert.ok(timetable(night + 1).every(s => !names.includes(s.station)));
    assert.equal(route.reduce((n, s) => n + s.passengers, 0), 6);
    for (const stop of route) {
      const f = crease(stop.tab, stop.join);
      assert.ok(distance(f.reflect(stop.tab), stop.join) < 1e-9);
      assert.ok(distance(f.reflect(stop.join), stop.tab) < 1e-9);
      const track = railway(stop);
      assert.ok(distance(track.at(track.seam), stop.join) < 1e-9);
      assert.ok(distance(track.at(track.length), stop.end) < 1e-9);
      for (const p of track.points) {
        if (p.d <= track.seam || p.d > track.length) continue;
        const print = f.reflect(p);
        assert.ok(print.x > 0 && print.x < LONG && print.y > 0 && print.y < SHORT);
        assert.ok(f.depth(print) > 0);
      }
    }
  }
});

test('the camera leaves room for diagonal corners on both sides of the map', () => {
  for (let night = 1; night <= 120; night++) {
    for (const stop of timetable(night)) {
      const frame = paperFrame(stop);
      for (const pin of [stop.pin, stop.join]) {
        const fold = crease(stop.tab, pin);
        for (const y of [0, SHORT]) {
          const p = { x: LONG, y };
          const corner = fold.depth(p) > 0 ? fold.reflect(p) : p;
          assert.ok(Math.abs(frame.y - corner.y) <= frame.height / 2 - 15);
          assert.ok(corner.x <= (pin === stop.pin ? frame.before : frame.after));
        }
      }
    }
  }
});

test('only a joined track departs; the first movement starts the clock', () => {
  const s = new Service(1);
  s.advance(70);
  assert.equal(s.elapsed, 0);
  s.pull(lerp(s.pin, s.stop.join, 0.25));
  s.release();
  s.advance(1);
  assert.equal(s.phase, 'fold');
  assert.ok(Math.abs(s.elapsed - 1) < .01);
  s.press();
  s.advance(.3);
  s.cancel();
  const parked = s.pin;
  s.advance(.2);
  assert.deepEqual(s.pin, parked);
  s.steer(-1, 0);
  until(s, () => s.aligned);
  s.steer(0, 0);
  assert.equal(s.phase, 'latch');
  s.advance(1);
  assert.deepEqual(s.pin, s.stop.join);
  assert.equal(s.phase, 'ride');
});

test('a rushed fold spills cake once, reduces friction and requires an earlier crease', () => {
  const cues = [];
  const slow = new Service(8), fast = new Service(8, cue => cues.push(cue));
  fold(slow, 1.3);
  fold(fast, 0.28);
  assert.equal(slow.iced, false);
  assert.equal(fast.iced, true);
  assert.equal(cues.filter(c => c === 'ice').length, 1);
  assert.ok(fast.friction < slow.friction);
  assert.ok(fast.zone.from < slow.zone.from);
  for (const s of [slow, fast]) {
    s.advance(2);
    s.press();
    s.advance(1.2);
  }
  assert.equal(slow.speed, 0);
  assert.ok(fast.speed > 0);
  assert.ok(slow.progress < fast.progress);
  assert.equal(slow.home, 0);
  slow.release();
  slow.advance(.5);
  assert.ok(slow.speed > 0);
});

test('missing a station costs time and reverses; only a stationary train unloads', () => {
  const s = new Service(3);
  fold(s, 1.4);
  until(s, () => s.progress > 1);
  assert.equal(s.home, 0);
  until(s, () => s.phase === 'reverse');
  assert.equal(s.misses, 1);
  until(s, () => s.ready);
  s.press();
  until(s, () => s.phase === 'unload');
  assert.equal(s.speed, 0);
  assert.equal(s.punches[0].misses, 1);
  assert.equal(s.punches[0].creases, 1);
});

test('braking at green delivers everyone and punches the actual, sometimes iced route', () => {
  for (let night = 1; night <= 12; night++) {
    for (const fast of [false, true]) {
      const s = new Service(night);
      for (const [i, stop] of s.itinerary.entries()) {
        until(s, () => s.phase === 'fold');
        s.press(fast);
        until(s, () => s.ready);
        s.advance(0.22);
        s.press();
        until(s, () => s.phase === 'unload');
        const punch = s.punches[i];
        assert.equal(punch.station, stop.station);
        assert.equal(punch.via, stop.via);
        assert.equal(punch.passengers, stop.passengers);
        assert.equal(punch.iced, fast);
        assert.equal(punch.creases, 1);
        assert.equal(punch.misses, 0);
        assert.equal(punch.time, s.elapsed);
      }
      s.advance(10);
      assert.equal(s.home, 6);
      assert.equal(s.phase, 'won');
      assert.equal(s.punches.at(-1).time, s.elapsed);
      assert.ok(s.elapsed < LIMIT);
    }
  }
});

test('timeout cuts off even a mid-fold run, without phantom passengers', () => {
  const s = new Service(1);
  s.press();
  s.advance(.5);
  s.release();
  s.advance(60);
  assert.equal(s.phase, 'late');
  assert.equal(s.elapsed, 60);
  assert.equal(s.home, 0);
  assert.deepEqual(s.punches, []);
});
