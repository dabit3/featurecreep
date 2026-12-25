import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Flight, Hz, along, gapAt, orbit, pullTime, seam, sight, stitches, targets, turn } from '../public/src/features/stitch/flight.js';
import { planets } from '../public/src/features/stitch/planets.js';
import { Journey } from '../public/src/features/stitch/journey.js';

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

function launch(game, hold) {
  if (hold) game.press();
  until(game, () => game.locked && game.sense * turn(game.angle - game.target.center) >= 0);
  assert.ok(game.centered);
  if (!hold) game.press();
  game.release();
  assert.equal(game.phase, 'dive');
  assert.ok(game.shot.hit);
  until(game, () => game.phase !== 'dive');
}

test('healed eyelets stay on the crust and separate on every crossing pattern', () => {
  for (const planet of planets) {
    const studs = planet.rows.flatMap((_, i) => seam(i, 0, planet));
    for (const [i, point] of studs.entries()) {
      assert.ok(Math.hypot(point.x, point.y) < 1, planet.name);
      for (const other of studs.slice(i + 1)) {
        assert.ok(Math.hypot(point.x - other.x, point.y - other.y) >= .095, planet.name);
      }
    }
  }
});

test('all ten planets can be sewn by taps alone or with aim assist, including both endings', () => {
  assert.equal(planets.length, 10);
  assert.equal(new Set(planets.map(p => p.name)).size, planets.length);
  assert.equal(new Set(planets.map(p => JSON.stringify(p.rows))).size, planets.length);
  for (const [level, planet] of planets.entries()) {
    for (const hold of [true, false]) {
      const game = new Flight(undefined, level);
      const cues = [];
      game.cue = name => cues.push(name);
      for (let i = 0; i < planet.rows.length; i++) {
        const before = game.closed;
        const sense = game.sense;
        assert.equal(game.target.index, i);
        launch(game, hold);
        assert.equal(game.phase, 'orbit');
        assert.equal(game.sense, planet.course === 'alternate' ? -sense : sense);
        assert.equal(game.marks.length, i + 1);
        assert.ok(game.closed > before && game.closed < 1);
        assert.ok(Math.abs(Math.hypot(game.pose.x, game.pose.y) - orbit) < 1e-8);
      }
      assert.equal(cues.filter(name => name === 'eye').length, 2 * game.stitches);
      assert.ok(game.target.final);
      launch(game, hold);
      assert.equal(game.phase, 'pull');
      if (hold) {
        until(game, () => game.phase === 'orbit');
        assert.equal(game.misses, 1);
        assert.equal(game.marks.length, game.stitches);
        launch(game, true);
        until(game, () => game.clear);
      }
      game.press();
      game.release();
      until(game, () => game.phase === 'won');
      assert.equal(game.ending, hold ? 'escape' : 'core');
      assert.equal(game.closed, 1);
      assert.equal(game.misses, hold ? 1 : 0);
      assert.ok(game.accuracy >= 80);
    }
  }
});

function checkDifficulty(hold) {
  let previousPace = 0;
  let previousWindow = Infinity;
  let previousLength = 0;
  for (const level of planets.keys()) {
    const game = new Flight(undefined, level);
    assert.ok(game.pace > previousPace);
    assert.ok(game.stitches >= previousLength);
    previousPace = game.pace;
    previousLength = game.stitches;
    let ticks = 0;
    for (let i = 0; i <= game.stitches; i++) {
      if (hold) game.press();
      until(game, () => game.locked);
      const pass = Object.assign(new Flight(undefined, level), game);
      until(pass, () => !pass.locked);
      const duration = pass.ticks - game.ticks;
      assert.ok(duration >= Hz * (hold ? .2 : .1), game.planet.name + ': too short to release');
      ticks += duration;
      launch(game, hold);
    }
    const average = ticks / (game.stitches + 1);
    assert.ok(average < previousWindow, game.planet.name);
    previousWindow = average;
  }
}

test('each course speeds up and shortens the average tap and assisted windows', () => {
  checkDifficulty(false);
  checkDifficulty(true);
});

test('red edges reject even geometrically aligned shots, then leave a safe retry', () => {
  for (const [level, planet] of planets.entries()) {
    if (!planet.guard) continue;
    const cues = [];
    const game = new Flight(name => cues.push(name), level);
    game.press();
    until(game, () => game.blocked);
    assert.ok(sight(game.target, game.angle).hit);
    assert.ok(!game.locked);
    game.release();
    assert.equal(cues.at(-1), 'burn');
    assert.equal(game.misses, 1);
    assert.equal(game.phase, 'orbit');
    assert.equal(game.marks.length, 0);
    launch(game, true);
    assert.equal(game.marks.length, 1);
    assert.equal(game.misses, 1);
  }
});

function withStorage(t, stored) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: stored && {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}

test('the chart resumes after either ending and replays retain the best scores across tabs', t => {
  const stored = new Map([['stitch-the-planet:endings', 'escape']]);
  withStorage(t, stored);
  const oldTab = new Journey();
  assert.deepEqual([...oldTab.endings], ['escape']);
  assert.deepEqual(oldTab.scores, []);
  for (const level of planets.keys()) {
    const journey = new Journey();
    assert.equal(journey.scores.length, level);
    journey.finish({ level, ending: level % 2 ? 'escape' : 'core', accuracy: 90 - level });
  }
  oldTab.finish({ level: 0, accuracy: 12, ending: 'core' });
  const resumed = new Journey();
  assert.deepEqual(resumed.scores, planets.map((_, i) => 90 - i));
  assert.deepEqual(resumed.endings, new Set(['core', 'escape']));
  stored.set('stitch-the-planet:scores', '[0,100,null,99]');
  assert.deepEqual(new Journey().scores, [0, 100]);
  stored.set('stitch-the-planet:scores', '{');
  assert.deepEqual(new Journey().scores, []);
});

test('without storage, retries and unlocks still work in memory', t => {
  withStorage(t, null);
  const journey = new Journey();
  journey.finish({ level: 0, ending: 'core', accuracy: 72 });
  journey.finish({ level: 0, ending: 'escape', accuracy: 0 });
  journey.finish({ level: 1, ending: 'escape', accuracy: 97 });
  assert.deepEqual(journey.scores, [72, 97]);
  assert.equal(journey.endings.size, 2);
});
