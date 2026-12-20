import test from 'node:test';
import assert from 'node:assert/strict';
import { Approach, lightAt, missions, newSignal, Rescue } from '../public/src/features/outrun/rescue.js';
import { aimIn, projection } from '../public/src/features/outrun/flight.js';
import { echoText, screen } from '../public/src/features/outrun/display.js';
import { orbitMap } from '../public/src/features/outrun/scene.js';

function seeded(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const idle = { x: 0, y: 0 };

function jump(game, distance) {
  game.selected = distance;
  game.jump();
}

function reachChart(signal) {
  const game = new Rescue(signal);
  jump(game, signal.launch);
  assert.equal(game.stage, 'track');
  jump(game, signal.launch - signal.travel);
  assert.equal(game.stage, 'landing');
  game.jump();
  assert.equal(game.distance, 0);
  assert.equal(game.stage, 'chart');
  return game;
}

function fly(game, fps) {
  for (let tick = 0; tick < 35 * fps && game.stage === 'flight'; tick++) {
    game.step(1 / fps, { aim: game.flight.beacon });
  }
}

test('light arrives in event order as the observer gets closer, not as the clock advances', () => {
  const game = new Rescue(newSignal(0, seeded(1)));
  assert.equal(game.view, 'wreck');
  assert.equal(game.distance, 0);
  assert.deepEqual([50, 48, 36, 24, 12, 0].map(d => lightAt(game.signal, d)),
    ['station', 'launch', 'transit', 'landing', 'wreck', 'wreck']);
  jump(game, 100);
  assert.equal(game.distance, 0);
  jump(game, 24);
  assert.equal(game.stage, 'search', 'the pilot must be identified at launch first');
  assert.match(echoText(game), /farther/);
  jump(game, 48);
  assert.equal(game.stage, 'track');
  assert.equal(echoText(game), '');
  jump(game, 48);
  assert.equal(game.stage, 'track');
  assert.match(echoText(game), /closer/);
  jump(game, 12);
  assert.match(echoText(game), /farther/);
  jump(game, 24);
  assert.equal(game.stage, 'landing');
  assert.equal(game.errors, 3);
});

test('every generated signal has two valid exits, unique pod destinations and moved moons', () => {
  const random = seeded(71);
  for (const [i, mission] of missions.entries()) {
    const seen = new Set();
    for (let sample = 0; sample < 90; sample++) {
      const signal = newSignal(i, random);
      assert.ok(signal.travel > 0);
      assert.ok(mission.exits.includes(signal.launch));
      assert.ok(mission.exits.includes(signal.landing));
      assert.equal(new Set(signal.tracks).size, signal.pods);
      assert.ok(signal.past.includes(signal.target));
      assert.equal(signal.tracks[signal.pod], signal.target);
      assert.deepEqual(new Set(signal.past), new Set(signal.present));
      assert.ok(signal.past.every((id, idx) => id !== signal.present[idx]));
      assert.equal(reachChart(signal).errors, 0);
      seen.add(signal.target);
    }
    assert.ok(seen.size >= 3);
  }
});

test('wrong moons are ruled out even after another look at the same landing', () => {
  const signal = newSignal(3, seeded(8));
  const game = reachChart(signal);
  const wrong = signal.present.find(moon => moon !== signal.target);
  game.choose(wrong);
  assert.equal(game.stage, 'chart');
  assert.ok(game.ruledOut.has(wrong));
  game.jump();
  assert.equal(game.distance, signal.landing);
  game.choose(signal.target);
  assert.equal(game.flight, null, 'flight is only possible in the present');
  game.jump();
  game.choose(wrong);
  assert.equal(game.errors, 1);
  game.choose(signal.target);
  assert.equal(game.stage, 'flight');
  fly(game, 30);
  assert.equal(game.stage, 'rescued');
  assert.equal(game.score, 2);
});

test('the approach, lock and lift work on all six courses at different frame rates', () => {
  for (const i of missions.keys()) {
    for (const fps of [12, 30, 60, 144]) {
      const signal = newSignal(i, seeded(4));
      const game = reachChart(signal);
      game.choose(signal.target);
      fly(game, fps);
      assert.equal(game.stage, 'rescued', signal.name + ' @ ' + fps);
      assert.equal(game.flight.caught, signal.course.length);
      assert.equal(game.flight.lock, 1);
      assert.ok(game.flight.tow >= 1.9);
      assert.equal(game.score, 3);
    }
  }
});

test('the debrief skips rescued pilots and finishes after the last rescue in any order', () => {
  const game = reachChart(newSignal(1, seeded(7)));
  game.choose(game.signal.target);
  fly(game, 60);
  assert.equal(game.stage, 'rescued');
  assert.match(screen(game, [0, 3, 1, 0, 2, 0]), /data-mission="3">Next mission/);
  assert.match(screen(game, [0, 3, 1, 2, 2, 3]), /data-mission="0">Next mission/);
  const finished = screen(game, [1, 3, 1, 2, 2, 3]);
  assert.match(finished, /All pilots home/);
  assert.match(finished, /data-command="home">Finish/);
  assert.doesNotMatch(finished, /Next mission/);
});

test('misses repeat the beacon without rewinding the camera; retry keeps the same signal', () => {
  const signal = newSignal(0, seeded(7));
  const game = reachChart(signal);
  game.choose(signal.target);
  const f = game.flight;
  game.step(f.duration + .1, idle);
  assert.equal(f.missed, 1);
  const distance = f.descent;
  game.step(.5, idle);
  assert.equal(f.descent, distance);
  game.step(12, idle);
  assert.equal(game.stage, 'lost');
  assert.equal(game.score, 0);
  assert.equal(f.missed, 3);
  game.startFlight();
  assert.equal(game.flight.signal, signal);
  assert.equal(game.flight.missed, 0);
  fly(game, 60);
  assert.equal(game.score, 2);
});

test('leaving the pilot breaks the lock and the pickup can time out', () => {
  const f = new Approach(newSignal(0, seeded(9)));
  while (!f.final && !f.lost) f.step(.1, { aim: f.beacon });
  assert.ok(f.final);
  f.step(.9, { aim: f.beacon });
  const partial = f.lock;
  assert.ok(partial > 0 && partial < 1);
  f.step(1.5, { aim: { x: 1, y: 1 } });
  assert.ok(f.lock < partial);
  f.step(14, idle);
  assert.ok(f.lost);
  assert.ok(!f.rescued);
});

test('projection, steering and the moon hit areas agree across phone and desktop fields', () => {
  for (const [w, h] of [[294, 232], [358, 436], [768, 163], [1316, 515]]) {
    const field = { x: 16, y: 86, w, h };
    const { cx, cy, rx, ry } = projection(field);
    for (const { course } of missions) {
      for (const [x, y] of course) {
        const p = aimIn(field, cx + rx * x, cy + ry * y);
        assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-9);
      }
    }
    for (const count of [3, 4]) {
      const map = orbitMap(field, count);
      for (const a of map) {
        assert.ok(a.diameter >= 44);
        assert.ok(a.x - a.diameter / 2 >= field.x && a.x + a.diameter / 2 <= field.x + w);
        assert.ok(a.y - a.diameter / 2 >= field.y && a.y + a.diameter / 2 <= field.y + h);
        for (const b of map) if (b !== a) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.diameter);
      }
    }
  }
});
