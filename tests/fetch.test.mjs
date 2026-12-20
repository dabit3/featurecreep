import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, ROUND, REACH, FEINT, PIVOT, orbit } from '../public/src/features/fetch/flight.js';

test('a new round starts with Buddy carrying Chicxulub and idling loses', () => {
  const f = new Flight();
  assert.equal(f.left, 60);
  const { dog, rock } = f.paths();
  assert.equal(dog.x, rock.x);
  assert.equal(dog.y, rock.y);
  f.step(60);
  assert.equal(f.result, 'lost');
  assert.equal(f.hits, 0);
  assert.ok(f.elapsed < 4);
  assert.equal(f.fake(), false);
  assert.equal(f.events.at(-1).name, 'impact');
});

test('the visible intercept matches contact and center hits buy extra time', () => {
  function trial(offset) {
    const f = new Flight();
    f.step(f.duration);
    assert.equal(f.stage, 'fall');
    const contact = f.incoming(1);
    assert.equal(contact.x, f.aim);
    assert.equal(contact.y, orbit(f.aim));
    f.target = contact.x + offset;
    f.step(f.duration);
    return f;
  }
  const perfect = trial(0), glancing = trial(REACH - .002);
  assert.equal(perfect.hits, 1);
  assert.equal(perfect.perfect, 1);
  assert.equal(glancing.hits, 1);
  assert.equal(glancing.perfect, 0);
  assert.ok(perfect.duration > glancing.duration);
  assert.ok(perfect.catch.size < glancing.catch.size);
  assert.equal(trial(-REACH - .002).stage, 'miss');
});

test('fake throw diverts Buddy once, including a last moment save', () => {
  for (const stage of ['bring', 'fall', 'miss', 'away']) {
    const f = new Flight();
    if (stage === 'away') f.target = f.aim;
    while (f.stage !== stage && !f.result) f.step(f.duration);
    assert.equal(f.stage, stage);
    const before = f.paths();
    const time = f.elapsed;
    assert.ok(f.fake());
    assert.equal(f.paths().rock.x, before.rock.x);
    assert.deepEqual(f.paths().dog, before.dog);
    assert.equal(f.paths().ball.x, f.x);
    f.step(FEINT - .01);
    assert.equal(f.stage, 'fake');
    f.step(.02);
    assert.equal(f.stage, 'bring');
    assert.ok(Math.abs(f.elapsed - time - 5.01) < .0001);
    assert.equal(f.fake(), false);
    assert.equal(f.hits, stage === 'away' ? 1 : 0);
    assert.ok(new Flight().fake());
  }
});

test('the ship moves continuously, brakes, and stays on the playable arc', () => {
  const f = new Flight();
  f.direction = 1;
  f.step(.1);
  assert.ok(f.x > .5 && f.x < .65);
  f.direction = 0;
  f.step(.2);
  assert.ok(f.vx < .001);
  f.direction = -1;
  f.step(1);
  assert.equal(f.x, .08);
  f.direction = 1;
  f.step(1);
  assert.equal(f.x, .92);
});

test('Buddy accelerates on every return and 60 s of successful steering wins', () => {
  for (const rand of [0, .5, .999]) {
    const f = new Flight(() => rand);
    let previous = 0, returns = 0;
    while (!f.result) {
      if (f.stage === 'bring') f.target = f.aim;
      f.step(f.duration);
      if (f.returns !== returns) {
        returns++;
        assert.ok(f.speed > previous);
        previous = f.speed;
      }
      assert.ok(f.aim >= .119 && f.aim < .881);
    }
    assert.equal(f.result, 'won');
    assert.equal(f.elapsed, ROUND);
    assert.ok(f.hits > 20);
    assert.equal(f.hits, f.perfect);
    assert.equal(f.events.at(-1).name, 'saved');
    f.step(2);
    assert.equal(f.left, 0);
  }
});

test('frame subdivision preserves the outcome, even through an impact', () => {
  for (const fps of [12, 24, 60, 120]) {
    const f = new Flight(() => .3);
    f.target = f.aim;
    while (!f.result) f.step(1 / fps);
    assert.equal(f.hits, 1);
    assert.equal(f.result, 'lost');
    assert.ok(Math.abs(f.elapsed - (3.55 + 1.26 + 2.78 / 1.079 + .26)) < 1e-7);
  }
});

test('the dog, rock and guide stay continuous through a complete fetch', () => {
  const f = new Flight(() => .8);
  f.target = f.aim;
  for (const next of ['fall', 'away', 'bring', 'fall']) {
    f.step(f.duration - f.age - 1e-5);
    const before = f.paths();
    f.step(2e-5);
    assert.equal(f.stage, next);
    for (const actor of ['dog', 'rock']) {
      for (const key of ['x', 'y', 'size']) {
        assert.ok(Math.abs(f.paths()[actor][key] - before[actor][key]) < .0001, next + ' ' + actor + ' ' + key);
      }
    }
  }
  assert.ok(Math.abs(f.aim - f.x) > REACH);
});

test('the fake throw can run out the clock but does not add time or a bounce', () => {
  const f = new Flight(() => .9);
  while (f.left > FEINT - .1) {
    f.target = f.aim;
    f.step(.1);
  }
  const hits = f.hits;
  assert.ok(f.fake());
  f.step(FEINT);
  assert.equal(f.result, 'won');
  assert.equal(f.hits, hits);
  assert.equal(f.elapsed, ROUND);
});

test('Buddy reaches the decoy before turning and rejoins the rock without a jump', () => {
  for (const delay of [0, 1.5]) {
    const f = new Flight();
    f.step(delay);
    f.fake();
    f.step(PIVOT * FEINT - 1e-5);
    const { dog, ball } = f.paths();
    assert.ok(Math.hypot(ball.x - dog.x, ball.y - dog.y) < .0001);
    f.step(2e-5);
    assert.equal(f.paths().ball, null);
    f.step(FEINT - f.age - 1e-5);
    const before = f.paths();
    f.step(2e-5);
    assert.equal(f.stage, 'bring');
    for (const actor of ['dog', 'rock']) {
      const { x, y } = f.paths()[actor];
      assert.ok(Math.hypot(before[actor].x - x, before[actor].y - y) < .0001);
    }
  }
});
