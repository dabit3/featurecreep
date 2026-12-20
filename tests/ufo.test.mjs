import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, exposure, Flight } from '../public/src/features/ufo/flight.js';
import { layout, framePhoto, phonePose } from '../public/src/features/ufo/camera.js';

function lift(course = courses[0], side = 1) {
  const run = new Flight(course, side);
  run.point(run.target);
  run.advance(1);
  assert.equal(run.phase, 'lift');
  assert.equal(run.focus, 1);
  return run;
}

function expose(run, remaining) {
  run.advance(run.remaining - remaining);
  assert.ok(run.swerve());
  assert.equal(run.swerve(), false);
  run.advance(remaining + exposure);
  return run.shots.at(-1);
}

test('the countdown only starts once the beam settles on the gnome', () => {
  const run = new Flight();
  assert.equal(run.swerve(), false);
  run.advance(8);
  assert.equal(run.phase, 'aim');
  run.advance(.63, 1);
  run.advance(.2);
  assert.ok(run.aligned && run.focus < 1);
  run.advance(.25, -1);
  run.advance(.2);
  assert.equal(run.focus, 0);
  assert.equal(run.phase, 'aim');
  run.advance(.25, 1);
  run.advance(.8);
  assert.equal(run.phase, 'lift');
  assert.equal(run.events[0], 'lift');
});

test('a sharp UFO always fails, even if the gnome is perfectly in focus', () => {
  const still = lift();
  still.advance(still.remaining + exposure);
  assert.equal(still.phase, 'done');
  assert.equal(still.shots[0].error, null);
  assert.ok(still.shots[0].sharp);
  assert.equal(still.shots[0].blurred, false);
  assert.equal(still.score, 0);
  assert.equal(still.swerve(), false);
  const early = expose(lift(), 1.25);
  assert.ok(early.error < 0 && early.sharp && !early.passed);
  assert.equal(early.frames[0], early.frames.at(-1));
});

test('the phone integrates actual saucer travel throughout the green interval in both directions', () => {
  for (const side of [-1, 1]) {
    for (const ticks of [1, 16, 32, 64, 65]) {
      const run = lift(courses[0], side);
      const remaining = ticks / 120;
      const shot = expose(run, remaining);
      assert.equal(shot.passed, remaining <= run.course.window);
      assert.equal(shot.frames.length, 19);
      assert.equal(Math.sign(shot.frames.at(-1) - shot.frames[0]), -side);
      assert.ok(Math.abs(run.beam - run.target) < 1e-5);
      assert.deepEqual(run.events, ['lift', 'thrust', 'click', 'photo']);
      if (ticks === 32) assert.equal(run.score, 100);
    }
  }
});

test('moving the beam off the gnome during a well-timed swerve ruins the photo', () => {
  const run = lift();
  run.advance(run.remaining - .3);
  assert.ok(run.windowOpen);
  assert.ok(run.swerve());
  run.point(.1);
  run.advance(.5);
  assert.ok(run.shots[0].blurred);
  assert.equal(run.shots[0].sharp, false);
  assert.equal(run.shots[0].passed, false);
  assert.equal(run.score, 0);
});

test('wind must be tracked, and one clear frame in a double take voids the license', () => {
  const drift = expose(lift(courses[1]), .2);
  assert.ok(drift.blurred && !drift.sharp && !drift.passed);
  const run = lift(courses[2]);
  run.point(run.origin - run.course.wind);
  assert.ok(expose(run, .16).passed);
  assert.equal(run.phase, 'recover');
  assert.equal(run.swerve(), false);
  run.advance(1.1);
  assert.equal(run.phase, 'lift');
  run.point(run.origin + run.course.wind);
  run.advance(run.remaining + exposure);
  assert.equal(run.phase, 'done');
  assert.equal(run.shots.length, 2);
  assert.ok(run.shots[1].sharp && !run.shots[1].passed);
});

test('each course can be passed by following the gnome at phone and desktop frame rates', () => {
  for (const course of courses) {
    for (const fps of [24, 30, 60, 120]) {
      const run = lift(course);
      while (run.phase !== 'done' && run.elapsed < 12) {
        run.point(run.target);
        if (run.windowOpen && run.remaining <= course.window / 2) run.swerve();
        run.advance(1 / fps);
      }
      assert.equal(run.phase, 'done');
      assert.equal(run.shots.length, course.shots);
      assert.ok(run.shots.every(shot => shot.passed));
      assert.ok(run.score > 90 && run.score <= 100);
    }
  }
});

test('the witness photo contains both subjects across desktop and touch aspect ratios', () => {
  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844], [320, 568], [844, 390], [640, 320]]) {
    const v = layout(w, h, false);
    for (const side of [-1, 1]) {
      const gnome = v.x + side * .17 * v.span;
      const feet = v.ground - v.rise;
      for (const offset of [0, .17, .34]) {
        const ship = gnome - side * v.span * offset;
        const frame = framePhoto(v, ship, gnome, feet);
        assert.ok(frame.x >= 0 && frame.x + frame.width <= w + .001);
        assert.ok(frame.y >= 0 && frame.y + frame.height <= h + .001);
        assert.ok(frame.y < v.high && frame.y + frame.height > feet);
        assert.ok(frame.x <= ship - v.ship / 2);
        assert.ok(frame.x + frame.width >= ship + v.ship / 2);
        assert.ok(frame.x < Math.min(ship, gnome - v.figure * .3));
        assert.ok(frame.x + frame.width > Math.max(ship, gnome + v.figure * .38));
      }
    }
  }
});

test('the print keeps the full sweep of the saucer, not just its center frame', () => {
  for (const [w, h] of [[1440, 900], [1024, 673], [390, 844], [844, 390]]) {
    const v = layout(w, h, false);
    const gnome = v.x + .17 * v.span;
    for (const remaining of [.03, .27, .52]) {
      const shot = expose(lift(), remaining);
      const mean = shot.frames.reduce((sum, x) => sum + x, 0) / shot.frames.length;
      const ship = v.x + (mean - .5) * v.span;
      const streak = shot.frames.map(x => (x - mean) * v.span);
      const frame = framePhoto(v, ship, gnome, v.ground - v.rise, streak);
      for (const dx of streak) {
        assert.ok(frame.x <= ship + dx - v.ship / 2);
        assert.ok(frame.x + frame.width >= ship + dx + v.ship / 2);
      }
    }
  }
});

test('the witness phone is visible during play and its shutter clears the footer', () => {
  for (const [w, h] of [[1440, 900], [1024, 673], [390, 844], [844, 390], [568, 320], [320, 480]]) {
    for (const title of [true, false]) {
      const v = layout(w, h, title);
      const phone = phonePose(v, !title);
      assert.ok(v.hand > 40);
      assert.ok(phone.x + v.hand / 2 < w);
      assert.ok(phone.x - v.hand / 2 > 0);
      assert.ok(phone.y + 2.3 * v.hand < h - 44);
    }
  }
});
