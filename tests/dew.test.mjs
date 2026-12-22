import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, refract, voyages } from '../public/src/features/dew/crossing.js';
import { MeadowAudio } from '../public/src/features/dew/audio.js';

test('the still leaf waits for input; tilting reveals the archipelago at a cost', () => {
  const game = new Crossing();
  game.advance(70, 0, 0);
  assert.equal(game.dew, 1);
  assert.equal(game.time, 0);
  assert.equal(game.seen, 1);
  game.advance(.42, -1, 0);
  assert.ok(game.horizon > 1);
  assert.equal(game.seen, 2);
  assert.ok(game.distance < 0 && game.across < -.2 && game.dew < 1);
  game.advance(1, 0, 0);
  assert.ok(game.horizon < .5 && game.tilt < .001);
  assert.equal(game.seen, 2);
});

test('in a later voyage the lens sees past the surface mist', () => {
  const game = new Crossing(1);
  assert.equal(game.seen, 0);
  assert.ok(game.horizon > game.channel.at);
  game.advance(.35, 1, 0);
  assert.ok(game.horizon > game.course.channels.at(-1).at);
  assert.equal(game.seen, 0);
  game.gust();
  game.advance(.7, 0, 0);
  assert.equal(game.seen, 1);
});

test('the lens inverts both axes and compresses the rim', () => {
  const game = new Crossing();
  const center = game.horizon * .47;
  const near = refract(game, center + .1, .1);
  const far = refract(game, center + .4, .4);
  assert.ok(near.x < 0 && near.y < 0);
  assert.ok(far.x > near.x * 4 && far.y > near.y * 4);
  assert.ok(far.size < near.size);
  const opposite = refract(game, 0, -.5);
  assert.ok(opposite.x > 0 && opposite.y > 0);
});

test('each screen-axis tilt drains the drop; uphill motion requires wind', () => {
  for (const [cross, slope] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const game = new Crossing();
    game.advance(1, cross, slope);
    assert.ok(game.distance < 0 && game.dew < 1);
    game.gust();
    game.advance(.4, cross, slope);
    assert.ok(game.distance > 0);
  }
});

test('a wingbeat has a cooldown, a short buffer, and a stronger rhythmic push', () => {
  const game = new Crossing();
  game.gust();
  const normal = game.speed;
  game.gust();
  assert.equal(game.gusts, 1);
  game.advance(.9, 0, 0);
  game.gust();
  assert.equal(game.gusts, 1);
  game.advance(.11, 0, 0);
  assert.equal(game.gusts, 2);
  assert.ok(game.speed > normal);
});

test('straight gusts hit the reef, spill dew and cannot skip the gap', () => {
  const game = new Crossing();
  game.gust();
  game.advance(1.05, 0, 0);
  game.gust();
  game.advance(.9, 0, 0);
  assert.equal(game.passed, 0);
  assert.ok(game.hit > 0 && game.dew < .93);
  assert.ok(game.distance < game.channel.at);
});

test('a fallen drop ends the voyage; a retry starts clean', () => {
  const game = new Crossing(1);
  game.advance(32, 1, 0);
  assert.equal(game.result, 'lost');
  assert.equal(game.dew, 0);
  game.gust();
  const time = game.time;
  game.advance(1, -1, 0);
  assert.equal(game.time, time);
  assert.equal(game.gusts, 0);
  const retry = new Crossing(game.index);
  assert.equal(retry.course.name, 'Clover Channel');
  assert.equal(retry.dew, 1);
  assert.equal(retry.active, false);
});

for (const [index, course] of voyages.entries()) {
  test(course.name + ': steer through each gap and reach the bloom before the dew falls', () => {
    for (const step of [1 / 60, .08]) {
      const game = new Crossing(index);
      for (let frame = 0; !game.result && frame < 60 / step; frame++) {
        const target = game.channel ? game.channel.side * .7 : course.flower;
        const difference = target - game.across - .1 * game.drift;
        if (game.charge === 1) game.gust();
        game.advance(step, Math.abs(difference) > .18 ? Math.sign(difference) : 0, 0);
      }
      assert.equal(game.passed, course.channels.length);
      assert.equal(game.result, 'won');
      assert.ok(game.hit < 0 && game.dew > 0);
      assert.ok(Math.abs(game.across - course.flower) <= .44);
    }
  });
}

test('the meadow starts silent and creates no audio graph during muted play', () => {
  const audio = new MeadowAudio();
  for (const event of ['gust', 'lens', 'hit', 'clear', 'won', 'lost']) audio.play(event);
  audio.glide(1);
  audio.quiet();
  assert.equal(audio.enabled, false);
  assert.equal(audio.context, undefined);
});
