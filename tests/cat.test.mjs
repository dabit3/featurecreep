import test from 'node:test';
import assert from 'node:assert/strict';
import { Orbit, duration, tick, distance, homeward, orbitPoint } from '../public/src/features/cat/orbit.js';

function run(game, seconds) {
  for (let i = 0; i < Math.round(seconds / tick); i++) game.step();
}

function waitFor(game, mood) {
  for (let i = 0; i < 10 / tick && game.mood !== mood; i++) game.step();
  assert.equal(game.mood, mood);
}

test('observing, wiggling and swatting are visible before Earth is in danger', () => {
  const g = new Orbit();
  assert.equal(g.mood, 'watch');
  const planet = g.target;
  waitFor(g, 'wiggle');
  assert.ok(g.left > 2);
  waitFor(g, 'pounce');
  assert.equal(planet.loose, false);
  waitFor(g, 'recoil');
  assert.equal(planet.loose, true);
  const pos = { ...planet };
  run(g, .48);
  assert.ok(distance(planet, pos) > 36);
  waitFor(g, 'watch');
  assert.equal(g.target, g.earth);
  run(g, 7);
  assert.equal(g.phase, 'lost');
});

test('a quick flash does not lure Nova, but a sustained dot does', () => {
  const g = new Orbit();
  waitFor(g, 'wiggle');
  g.steer(-400, 193);
  g.press();
  run(g, .3);
  g.release();
  assert.equal(g.mood, 'wiggle');
  g.press();
  run(g, .1);
  assert.equal(g.mood, 'wiggle');
  run(g, .26);
  assert.equal(g.mood, 'pounce');
});

test('a dot in empty space diverts a swat; the cat actually hits where it committed', () => {
  const g = new Orbit();
  waitFor(g, 'wiggle');
  g.steer(-400, 193);
  g.press();
  waitFor(g, 'pounce');
  assert.equal(g.victim, undefined);
  g.steer(412, -200);
  g.release();
  waitFor(g, 'recoil');
  assert.deepEqual(g.strike, { x: -400, y: 193 });
  assert.equal(g.lures, 1);
  assert.equal(g.bonus, 100);
  assert.equal(g.worlds.some(p => p.loose), false);
});

test('a dragged laser cannot skip over Earth even between animation frames', () => {
  const g = new Orbit();
  const { x, y } = g.earth;
  g.steer(x - 95, y);
  g.press();
  g.steer(x + 95, y);
  g.release();
  assert.equal(g.mood, 'pounce');
  run(g, .55);
  assert.equal(g.reason, 'laser');
  assert.equal(g.phase, 'lost');
  assert.equal(g.lures, 0);
});

test('a spent laser cuts off and must be released before it can fire again', () => {
  const g = new Orbit();
  g.steer(-460, 208);
  g.press();
  run(g, 2.7);
  assert.equal(g.energy, 0);
  assert.equal(g.laser, false);
  g.release();
  g.press();
  assert.equal(g.laser, false);
  g.release();
  run(g, 1.7);
  assert.ok(g.energy > .3 && g.energy < .5);
  g.press();
  assert.equal(g.laser, true);
});

test('grabbing a planet just after impact does not score without steering', () => {
  const g = new Orbit(250, () => .4);
  waitFor(g, 'recoil');
  const p = g.target;
  g.steer(p.x, p.y);
  g.press(p);
  run(g, .55);
  assert.equal(g.tow, p);
  assert.equal(g.saves, 0);
  assert.equal(g.bonus, 0);
});

test('the tractor returns a loose planet at its new phase, only scoring once', () => {
  for (const height of [200, 320, 615]) {
    const g = new Orbit(height, () => .4);
    const p = g.target;
    waitFor(g, 'recoil');
    run(g, .82);
    const home = homeward(p);
    g.steer(p.x, p.y);
    assert.equal(g.nearest(12), p);
    g.press(p);
    assert.equal(g.laser, false);
    g.steer(home.x, home.y);
    run(g, .85);
    assert.equal(g.saves, 1);
    assert.equal(g.tow, null);
    assert.equal(g.bonus, 250);
    assert.equal(p.loose, false);
    assert.equal(distance(p, orbitPoint(p)), 0);
    assert.equal(g.phase, 'live');
  }
});

test('loose worlds exchange momentum, bounce at the edge and threaten Earth', () => {
  const g = new Orbit();
  const [a, earth, b] = g.worlds;
  Object.assign(a, { x: 250, y: 180, vx: 100, loose: true, age: 2 });
  Object.assign(b, { x: 300, y: 180, vx: -60, loose: true, age: 2 });
  g.step();
  assert.ok(a.vx < 0 && b.vx > 0);
  b.x = 499;
  g.step();
  assert.ok(b.vx < 0 && b.x <= 500 - b.r);
  Object.assign(a, { x: earth.x, y: earth.y });
  g.step();
  assert.equal(g.reason, 'collision');
  assert.equal(g.collider, a.name);
});

test('a patient pilot can last exactly 90 seconds across rotation, naps and the black hole', () => {
  const g = new Orbit(210, () => .48);
  const moods = new Set();
  let first, last;
  for (let n = 0; n < duration / tick; n++) {
    assert.equal(g.phase, 'live');
    if (n === 1240) g.resize(540);
    if (n === 5600) g.resize(200);
    moods.add(g.mood);
    if (g.mood === 'wiggle') {
      first ??= g.span;
      last = g.span;
      if (!g.laser && g.progress > .35) {
        g.steer(486, -g.height * .9);
        g.press();
      }
    } else if (g.laser) g.release();
    g.step();
  }
  assert.ok(moods.has('rings') && moods.has('nap') && moods.has('box'));
  assert.ok(first > last + .8);
  assert.equal(g.phase, 'won');
  assert.equal(g.time, 90);
  assert.equal(g.score, 900 + g.lures * 100);
  run(g, 3);
  assert.equal(g.time, 90);
});
