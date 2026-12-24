import test from 'node:test';
import assert from 'node:assert/strict';
import { GOAL, Run, TURN } from '../public/src/features/sheep/rhythm.js';

function leg(run, reaction = .23) {
  run.advance(reaction - run.clock);
  run.tap();
  run.advance(run.period - TURN - run.clock + .0001);
}

test('one tap only clears the outbound jump; the return needs its own press', () => {
  const events = [];
  const run = new Run(type => events.push(type));
  run.advance(.3);
  run.tap();
  run.advance(.95);
  run.tap();
  run.tap();
  run.advance(1.4);
  assert.equal(run.pass, 'under');
  assert.equal(run.laps, 0);
  assert.deepEqual(events, ['early', 'creak', 'bell', 'jump', 'land']);
  run.advance(1);
  assert.equal(run.result, 'lost');
  assert.deepEqual(events.slice(-3), ['creak', 'bell', 'lost']);
  run.tap();
  run.advance(10);
  assert.equal(run.laps, 0);
  assert.equal(events.filter(event => event === 'lost').length, 1);
});

test('a missed jump cannot be rescued after the beam', () => {
  const run = new Run();
  run.advance(run.window - run.clock + .01);
  run.tap();
  assert.equal(run.result, 'lost');
  assert.equal(run.pass, 'over');
  assert.equal(run.launch, null);
});

test('early grace fires with the bell; late taps still clear but break a perfect streak', () => {
  const run = new Run();
  leg(run, -.05);
  assert.equal(run.streak, 0);
  leg(run);
  leg(run);
  assert.equal(run.streak, 2);
  leg(run, run.window - .01);
  assert.equal(run.streak, 0);
  assert.equal(run.longest, 2);
  assert.equal(run.laps, 2);
});

test('resume gives a fresh cue without resetting a committed leap', () => {
  const events = [];
  const run = new Run(type => events.push(type));
  run.advance(.4 - run.clock);
  run.resume();
  assert.equal(run.clock, -TURN);
  run.advance(.5);
  run.tap();
  run.advance(.24);
  const before = run.flight;
  run.resume();
  assert.equal(run.flight, before);
  assert.equal(events.filter(e => e === 'bell').length, 2);
});

test('a dark-lap press spanning the bell leaves its full reaction window audible', () => {
  const events = [];
  const run = new Run(event => events.push(event));
  run.laps = GOAL - 1;
  run.leg('over', -.08);
  const early = run.clock;
  run.advance(.081, true);
  assert.deepEqual(events, ['bell']);
  run.advance(.2, true);
  run.tap(early);
  assert.deepEqual(events, ['bell', 'early']);
  run.advance(run.window - run.clock - .001);
  run.tap();
  assert.equal(events.at(-1), 'jump');
});

test('a dark-lap hold can pause or score at press time without shifting the return bell', () => {
  const events = [];
  const run = new Run(event => events.push(event));
  run.laps = GOAL - 1;
  run.leg('over', -.1);
  run.advance(.3);
  run.advance(.52, true);
  assert.equal(run.result, null);
  assert.equal(run.launch, null);
  run.resume();
  run.advance(.2 - run.clock);
  const press = run.clock;
  run.advance(.3, true);
  run.tap(press);
  assert.equal(run.streak, 1);
  run.advance(run.period - TURN - .5 + .001);
  run.advance(TURN);
  assert.equal(run.pass, 'under');
  assert.ok(Math.abs(run.clock - .001) < .00001);
  assert.equal(events.at(-1), 'bell');
  assert.equal(events.filter(e => e === 'bell').length, 3);
});

test('every jump and duck crosses center at the peak and lands on the opposite side', () => {
  for (const late of [false, true]) {
    const run = new Run();
    for (let n = 0; n < GOAL * 2; n++) {
      const direction = n % 2 ? -1 : 1;
      const reaction = late ? run.window - .001 : .001;
      run.advance(reaction - run.clock);
      run.tap();
      const duration = (run.period - TURN - reaction) * .81;
      for (const narrow of [false, true]) assert.ok(run.position(narrow) * direction < -.46);
      run.advance(duration / 2);
      for (const narrow of [false, true]) assert.ok(Math.abs(run.position(narrow)) < .001);
      run.advance(duration / 2 + .001);
      for (const narrow of [false, true]) assert.ok(run.position(narrow) * direction > .46);
      run.advance(run.period - TURN - run.clock + .001);
    }
    assert.equal(run.result, 'won');
  }
});

test('twenty complete laps keep a regular final tempo and count once per return', () => {
  const times = [], counts = [];
  let elapsed = 0;
  const run = new Run(event => {
    if (event === 'bell') times.push(elapsed - run.clock);
    if (event === 'count') counts.push(run.laps + 1);
  });
  for (let frame = 0; !run.result && frame < 10000; frame++) {
    const dt = [.016, .023, .046, .011][frame % 4];
    elapsed += dt;
    run.advance(dt);
    if (run.clock >= .2 && run.waiting) run.tap();
  }
  assert.equal(run.result, 'won');
  assert.equal(run.laps, 20);
  assert.equal(run.streak, 40);
  assert.deepEqual(counts, Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(times.length, 40);
  for (let i = 31; i < 40; i++) {
    assert.ok(Math.abs(times[i] - times[i - 1] - run.period) < .001);
  }
});
