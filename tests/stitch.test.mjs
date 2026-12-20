import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Flight, Hz, along, gapAt, orbit, pullTime, sight, stitches, targets, turn } from '../public/src/features/stitch/flight.js';

test('games in the shared document never compete for a control ID', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

function until(game, ready) {
  for (let i = 0; i < Hz * 25; i++) {
    if (ready()) return;
    game.step();
  }
  assert.fail('Stuck in ' + game.phase + ' on row ' + game.target.index);
}

function fire(game, offset = 0) {
  game.press();
  until(game, () => Math.abs(turn(game.angle - game.target.center) - offset) < .003);
  game.release();
  assert.equal(game.phase, 'dive');
  until(game, () => game.phase !== 'dive');
}

function thread() {
  const game = new Flight();
  for (let i = 0; i <= stitches; i++) fire(game);
  assert.equal(game.phase, 'pull');
  return game;
}

test('the gold sector is the exact view through the eyelets, including wrapped angles', () => {
  for (const target of targets) {
    assert.ok(target.start < target.center && target.center < target.end);
    for (let i = 0; i < 720; i++) {
      const angle = i * Math.PI / 360;
      const relative = turn(angle - target.center);
      const inside = relative >= target.start - target.center && relative <= target.end - target.center;
      assert.equal(sight(target, angle).hit, inside);
    }
    for (const angle of [target.start, target.center, target.end]) {
      const game = new Flight();
      game.target = target;
      game.angle = angle;
      game.press();
      game.release();
      const shot = game.shot;
      assert.equal(shot.hit, true);
      target.eyes.forEach((eye, i) => {
        assert.ok(shot.crossings[i] > 0);
        const p = along(shot.start, shot.direction, shot.crossings[i]);
        assert.ok(Math.hypot(p.x - eye.x, p.y - eye.y) <= target.aperture + 1e-8);
      });
    }
  }
});

test('threading pairs closes both plates in order; missing or cancelling never advances', () => {
  const cues = [];
  const game = new Flight(name => cues.push(name));
  game.press();
  game.cancel();
  game.release();
  assert.equal(game.misses, 0);
  game.press();
  game.release();
  assert.equal(game.phase, 'orbit');
  fire(game, -.4);
  assert.equal(game.misses, 2);
  assert.equal(game.marks.length, 0);
  for (let i = 1; i <= stitches; i++) {
    const before = game.closed;
    fire(game);
    assert.equal(game.marks.length, i);
    assert.ok(game.closed > before && game.closed < 1);
    assert.ok(Math.abs(game.gap - gapAt(i)) < 1e-8);
    assert.ok(Math.abs(Math.hypot(game.pose.x, game.pose.y) - orbit) < 1e-8);
  }
  assert.equal(cues.filter(c => c === 'eye').length, stitches * 2);
  assert.equal(game.target.final, true);
  assert.ok(game.accuracy < 80);
});

test('exactly one second separates the two victories; an extra release cannot change the ending', () => {
  for (const ticks of [0, Hz - 1, Hz, Hz * pullTime - 1]) {
    const game = thread();
    for (let i = 0; i < ticks; i++) game.step();
    const core = ticks < Hz;
    assert.equal(Math.hypot(game.pose.x, game.pose.y) < 1 - 1e-8, core);
    game.press();
    game.release();
    assert.equal(game.ending, core ? 'core' : 'escape');
    until(game, () => game.phase === 'won');
    assert.equal(game.closed, 1);
    assert.equal(Math.hypot(game.pose.x, game.pose.y) < .01, core);
    assert.equal(game.accuracy, 100);
  }
});

test('a late pull slips the loop but leaves the five sewn stitches intact for a retry', () => {
  const game = thread();
  until(game, () => game.phase === 'orbit');
  assert.equal(game.marks.length, stitches);
  assert.equal(game.misses, 1);
  assert.equal(game.ending, null);
  fire(game);
  until(game, () => game.clear);
  game.press();
  assert.equal(game.ending, 'escape');
  assert.ok(game.accuracy < 100);
});
