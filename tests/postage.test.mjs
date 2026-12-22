import assert from 'node:assert/strict';
import test from 'node:test';
import { Delivery, offset, rotation, routes } from '../public/src/features/postage/delivery.js';
import { join, ringAt, road } from '../public/src/features/postage/globe.js';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}

function pinAll(game, running = false) {
  const passes = game.route.crossing.map((at, i) => ({ at, i })).sort((a, b) => a.at - b.at);
  for (const { at, i } of passes) {
    game.step(at - game.elapsed, running);
    assert.equal(game.state(i), 'ready');
    game.press(i);
    assert.equal(game.state(i), 'pinned');
  }
}

test('all three road surfaces meet at the brass sockets and agree with hit testing', () => {
  for (const route of routes) {
    for (let i = 0; i < 3; i++) {
      for (const t of [0, 1]) {
        const p = road(route, i, t);
        const socket = join(route, i + t);
        near(p.x, socket.x);
        near(p.y, socket.y);
      }
      for (const t of [.02, .5, .98]) {
        for (const angle of [-.71, 0, .71]) {
          const p = road(route, i, t, angle);
          assert.equal(ringAt(p.x, p.y), i);
        }
      }
    }
  }
  assert.equal(ringAt(390, 390), -1);
  assert.equal(ringAt(0, -370), -1);
});

test('every unpinned ring turns continuously and presents its road again each half turn', () => {
  for (const route of routes) {
    route.period.forEach((period, i) => {
      const t = route.crossing[i];
      for (let pass = 0; pass < 3; pass++) {
        const center = t + pass * period;
        near(offset(rotation(route, i, center)), 0);
        const turn = rotation(route, i, center + .01) - rotation(route, i, center);
        assert.equal(Math.sign(turn), route.turns[i]);
        assert.ok(Math.abs(offset(rotation(route, i, center + period * .25))) > route.tolerance);
      }
    });
  }
});

test('a close stamp snaps to the join, freezes only its strip and cannot be spent twice', () => {
  const game = new Delivery();
  game.step(game.route.crossing[0] - .45);
  assert.equal(game.state(0), 'ready');
  game.press();
  const [first, second, third] = game.rings.map(r => r.angle);
  near(offset(first), 0);
  assert.equal(game.perfect, 0);
  game.press(0);
  game.step(1);
  assert.equal(game.rings[0].angle, first);
  assert.notEqual(game.rings[1].angle, second);
  assert.notEqual(game.rings[2].angle, third);
  assert.equal(game.peels, 0);
  assert.equal(game.next, 1);
});

test('input uses the last visible green gate but does not stop the clock between frames', () => {
  const game = new Delivery();
  game.step(2.95);
  assert.equal(game.state(0), 'ready');
  const seen = game.rings[0].angle;
  game.step(.014, true, { betweenFrames: true });
  game.step(.001, false, { betweenFrames: true });
  assert.ok(offset(rotation(game.route, 0, game.elapsed)) > game.route.tolerance);
  game.press();
  assert.equal(game.state(0), 'pinned');
  near(game.rings[0].stamp.error, seen);
  near(game.time, 32 - 2.965);
  game.step(.005);
  near(game.rings[1].angle, rotation(game.route, 1, 2.97));

  const late = new Delivery();
  late.step(2.95);
  late.step(late.time, false, { betweenFrames: true });
  late.press();
  assert.equal(late.result, 'closed');
  assert.equal(late.connected, 0);
});

test('peeling a miss costs two seconds, then that strip continues from its frozen position', () => {
  const game = new Delivery();
  game.press();
  const angle = game.rings[0].angle;
  assert.equal(game.state(0), 'miss');
  game.step(1.25, true);
  assert.equal(game.progress, 0);
  assert.equal(game.rings[0].angle, angle);
  game.press();
  assert.equal(game.peels, 1);
  near(game.time, game.route.limit - 3.25);
  game.step(game.route.crossing[0]);
  game.press();
  assert.equal(game.connected, 1);
  assert.equal(game.perfect, 1);
});

test('a courier can run ahead only as far as the first gap, or stop mid-bridge', () => {
  const game = new Delivery(1);
  game.step(1.8);
  game.press(1);
  game.runToMailbox();
  game.step(2.1, true);
  assert.equal(game.connected, 0);
  assert.equal(game.progress, 0);
  game.press();
  assert.equal(game.connected, 2);
  game.step(.6, true);
  const stopped = game.progress;
  assert.ok(stopped > 0 && stopped < 1);
  game.step(.5);
  assert.equal(game.progress, stopped);
  game.runToMailbox();
  game.step(3);
  assert.equal(game.progress, 2);
  assert.equal(game.result, '');
});

test('all routes can be delivered early or in one sprint, with or without long frames', () => {
  for (let index = 0; index < routes.length; index++) {
    for (const running of [true, false]) {
      const times = [];
      for (const dt of [1 / 120, 1 / 30, .31, 40]) {
        const cues = [];
        const game = new Delivery(index, cue => cues.push(cue));
        pinAll(game, running);
        assert.equal(game.next, -1);
        assert.equal(game.perfect, 3);
        assert.equal(game.result, '');
        game.runToMailbox();
        for (let i = 0; i < 900 && !game.result; i++) game.step(dt);
        assert.equal(game.result, 'delivered');
        assert.equal(cues.filter(cue => cue === 'throw').length, 1);
        assert.equal(cues.at(-1), 'delivered');
        times.push(game.time);
      }
      for (const t of times) near(t, times[0]);
    }
  }
});

test('the letter itself must beat the lid, including an exact tie', () => {
  const sample = new Delivery();
  pinAll(sample);
  const pinned = sample.time;
  sample.step(30, true);
  const sprint = pinned - sample.time;
  for (const margin of [-.01, 0, .01]) {
    const game = new Delivery();
    pinAll(game);
    game.step(game.time - sprint - margin);
    game.step(sprint + 1, true);
    assert.equal(game.progress, 3);
    assert.equal(game.result, margin > 0 ? 'delivered' : 'closed');
    const snapshot = JSON.stringify(game);
    game.step(1);
    game.press(2);
    game.runToMailbox();
    assert.equal(JSON.stringify(game), snapshot);
  }
});

test('a miss on the last stamp can be peeled unless it strands the courier', () => {
  const game = new Delivery();
  game.step(2.3);
  game.press();
  game.step(2.4);
  game.press();
  game.press();
  assert.equal(game.state(2), 'miss');
  assert.equal(game.result, '');
  game.press();
  assert.equal(game.peels, 1);
  game.step(game.time - 1);
  assert.equal(game.state(2), 'next');
  game.press();
  assert.equal(game.result, 'stranded');
});

test('waiting or using the remaining time to peel closes the route, retry is fresh', () => {
  const game = new Delivery();
  game.press(0);
  game.step(31);
  game.press();
  assert.equal(game.result, 'closed');
  assert.equal(game.time, 0);
  const retry = new Delivery(game.index);
  assert.equal(retry.time, 32);
  assert.equal(retry.peels, 0);
  assert.ok(retry.rings.every(r => !r.stamp));
  retry.step(32);
  assert.equal(retry.result, 'closed');
});
