import test from 'node:test';
import assert from 'node:assert/strict';
import { Hike } from '../public/src/features/trail/hike.js';
import { dailyTrail, dayNumber, onPath } from '../public/src/features/trail/trails.js';
import { gameForUrl, gamePages } from '../public/src/features/games.js';
import { ForestSound } from '../public/src/features/trail/sound.js';

function until(run, phase) {
  for (let i = 0; i < 1200 && run.phase !== phase; i++) run.advance(1 / 60);
  assert.equal(run.phase, phase);
}

function takePair(run) {
  const n = run.dropped;
  run.step(n + 2);
  run.step(n + 2);
  assert.equal(run.dropped, n + 1);
  run.step(n + 1);
  assert.equal(run.dropped, n + 2);
  run.step();
  assert.equal(run.dropped, n + 2);
}

function launch(run) {
  takePair(run);
  assert.equal(run.phase, 'dive');
  const [a, b] = run.crumbs;
  assert.notEqual(a.size, b.size);
  assert.equal(run.largest, a.size > b.size ? a : b);
  run.pinch(a, a);
  run.pinch(a, { ...b });
  assert.equal(run.phase, 'dive');
  run.pinch(a, b);
  until(run, 'fly');
  assert.equal(run.heading, -run.homeSide);
}

function steer(run, success) {
  for (const [i, good] of success.entries()) {
    if ((run.heading === run.homeSide) !== good) run.clap();
    run.advance(run.flapTime * .99);
    assert.equal(run.flaps.length, i);
    run.advance(run.flapTime * .02);
    assert.equal(run.flaps.length, i + 1);
    assert.equal(run.flaps[i], good);
  }
  assert.equal(run.phase, 'eat');
}

test('the woodland is the default without losing direct routes or shared spaces', () => {
  assert.equal(gameForUrl(new URL('https://example.org/')), 'breadcrumb-trail');
  assert.equal(Object.keys(gamePages).length, 31);
  for (const id of Object.keys(gamePages)) {
    assert.equal(gameForUrl(new URL('https://example.org/?game=' + id)), id);
  }
  assert.equal(gameForUrl(new URL('https://example.org/#space=scan-id')), 'irl-spaces');
});

test('daily trails turn over at UTC midnight with varied routes, light, gusts and sizes', () => {
  const day = dayNumber(new Date('2026-12-21T23:59:59Z'));
  assert.deepEqual(dailyTrail(day), dailyTrail(dayNumber(new Date('2026-12-21T00:00:00Z'))));
  assert.notDeepEqual(dailyTrail(day), dailyTrail(dayNumber(new Date('2026-12-22T00:00:00Z'))));
  const week = Array.from({ length: 8 }, (_, i) => dailyTrail(day + i));
  assert.equal(new Set(week.map(t => t.id)).size, 4);
  assert.equal(new Set(week.map(t => t.flipped)).size, 2);
  assert.ok(new Set(week.map(t => t.sizes.join())).size > 1);
  assert.ok(new Set(week.map(t => t.winds.join())).size > 1);
  for (const trail of week) {
    for (const path of [trail.wide, trail.tall]) {
      assert.deepEqual(onPath(path, 6.5), path.at(-1));
      assert.deepEqual(onPath(path, 0), path[0]);
      for (let i = 1; i <= 6; i += 2) {
        const a = onPath(path, i), b = onPath(path, i + 1);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 70);
      }
    }
  }
});

test('hiker retargets the nearest crumb, independent of size or placement order', () => {
  const run = new Hike(dailyTrail(20808));
  run.advance(1);
  assert.equal(run.hiker, 0);
  run.step(2);
  run.advance(.26);
  assert.ok(run.hiker > 0);
  assert.equal(run.nearest.step, 2);
  run.step(1);
  assert.equal(run.nearest.step, 1);
  run.advance(1);
  assert.ok(run.hiker < 1);
  assert.equal(run.crumbs.length, 2);
});

test('a swoop steals the largest, not the latest; retry resets only the attacked pair', () => {
  const cues = [];
  const run = new Hike(dailyTrail(20808), (...cue) => cues.push(cue));
  const big = run.trail.sizes[0] > 1 ? 1 : 2;
  run.step(big);
  run.step(3 - big);
  until(run, 'stolen');
  assert.equal(cues.find(([name]) => name === 'snatch')[1].step, big);
  run.retry();
  assert.equal(run.dropped, 0);
  assert.equal(run.retries, 1);
  run.gentle = true;
  takePair(run);
  run.advance(45);
  assert.equal(run.phase, 'dive');
  assert.ok(run.approach < 1);
});

test('clap reverses heading, three flaps end the flight and a missed bite can be retried', () => {
  const run = new Hike(dailyTrail(20808));
  launch(run);
  run.advance(12);
  assert.equal(run.beat, 0);
  run.clap();
  assert.equal(run.heading, run.homeSide);
  run.clap();
  assert.equal(run.heading, -run.homeSide);
  steer(run, [false, false, true]);
  until(run, 'lost');
  run.retry();
  assert.equal(run.flaps.length, 0);
  assert.equal(run.dropped, 2);
  steer(run, [true, true, false]);
  until(run, 'lay');
  assert.equal(run.score, 2);
  assert.equal(run.dropped, 2);
});

test('a frame just short of the last crumb still completes each pair', () => {
  const run = new Hike(dailyTrail(20808));
  for (let pair = 0; pair < 3; pair++) {
    if (pair === 1) takePair(run);
    else {
      launch(run);
      steer(run, [true, true, true]);
    }
    until(run, 'walk');
    const end = run.end;
    for (let i = 0; i < 91; i++) run.advance(1 / 60);
    assert.equal(run.crumbs.length, 1);
    run.advance((end - run.hiker - 0.00005) / 1.32);
    assert.equal(run.crumbs.length, 0);
    assert.equal(run.phase, pair === 2 ? 'arrive' : 'lay');
    assert.equal(run.hiker, end);
  }
});

test('six steps, two defended pairs, then ring to win on every daily layout', () => {
  for (const orientation of ['wide', 'tall']) {
    for (let i = 0; i < 32; i++) {
      const cues = [];
      const run = new Hike(dailyTrail(20808 + i), name => cues.push(name));
      run.path = run.trail[orientation];
      run.ring();
      assert.equal(run.phase, 'lay');
      launch(run);
      steer(run, [true, true, true]);
      until(run, 'lay');
      takePair(run);
      until(run, 'lay');
      launch(run);
      steer(run, [true, true, true]);
      until(run, 'bell');
      assert.equal(run.dropped, 6);
      assert.equal(run.hiker, 6.5);
      assert.equal(run.score, 6);
      assert.equal(cues.filter(name => name === 'drop').length, 6);
      assert.equal(cues.filter(name => name === 'crumb').length, 6);
      assert.equal(cues.filter(name => name === 'bite').length, 2);
      run.step();
      run.advance(3);
      assert.equal(run.phase, 'bell');
      run.ring();
      run.ring();
      until(run, 'won');
      assert.equal(cues.filter(name => name === 'bell').length, 1);
    }
  }
});

test('a microphone transient counts once and a late permission grant is released', async t => {
  const audio = new ForestSound();
  const samples = new Float32Array(32);
  let peak = .04;
  audio.samples = samples;
  audio.meter = { getFloatTimeDomainData: buffer => buffer.fill(peak) };
  audio.stream = {};
  audio.quiet = .03;
  audio.lastPeak = -1;
  assert.equal(audio.heardClap(0), false);
  peak = .8;
  assert.equal(audio.heardClap(.1), true);
  assert.equal(audio.heardClap(.12), false);
  assert.equal(audio.heardClap(.6), false);
  audio.stream = null;

  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  });
  let grant;
  const request = new Promise(resolve => { grant = resolve; });
  const mediaDevices = { getUserMedia: () => request };
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices }, configurable: true });
  const pending = audio.listen();
  audio.stopMic();
  let stopped = false;
  grant({ getTracks: () => [{ stop: () => { stopped = true; } }] });
  assert.equal(await pending, false);
  assert.equal(stopped, true);
  assert.equal(audio.heardClap(1), false);
});
