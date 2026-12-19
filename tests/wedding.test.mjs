import test from 'node:test';
import assert from 'node:assert/strict';
import { DANCE, TOSS, Wedding, danceCenter, landing } from '../public/src/features/wedding/routine.js';
import { hullPosition, projection } from '../public/src/features/wedding/scene.js';

function follow(game, hz, useSails = true) {
  let leastShaded = 40;
  for (let i = 0; i < hz * DANCE; i++) {
    const { x, y } = danceCenter(i / hz);
    game.aim(x, y);
    if (useSails && i === 21 * hz) game.unfurl();
    game.step(1 / hz);
    leastShaded = Math.min(leastShaded, game.shaded);
  }
  assert.equal(game.time, DANCE);
  assert.equal(game.tossing, true);
  return leastShaded;
}

test('40 individual dancers start safe, then move independently', () => {
  const game = new Wedding();
  assert.equal(game.shaded, 40);
  assert.equal(new Set(game.guests.map(g => g.id)).size, 40);
  assert.ok(game.guests.every(g => game.covers(g)));
  const old = game.guests.map(g => g.x);
  game.step(.5);
  assert.ok(game.guests.every((g, i) => g.x !== old[i]));
  assert.equal(game.heat, 0);
});

test('one sail triples area (not radius) for exactly three seconds', () => {
  const game = new Wedding();
  game.step(.4);
  assert.equal(game.unfurl(), true);
  assert.ok(Math.abs(game.radius ** 2 - 3) < 1e-9);
  game.step(2.999);
  assert.ok(game.covers({ x: 1.7, y: 0 }));
  assert.equal(game.unfurl(), false);
  game.step(.001);
  assert.equal(game.sailsLeft, 0);
  assert.equal(game.radius, 1);
  assert.equal(game.unfurl(), false);
});

test('a returning guest cools; leaving one exposed ends the run and freezes the score', () => {
  const game = new Wedding();
  game.aim(10, 0);
  game.step(.6);
  assert.ok(game.x <= 2.25 && game.heat > 0);
  game.aim(0, 0);
  game.step(.9);
  assert.equal(game.heat, 0);
  game.step(10);
  assert.equal(game.result, 'sun');
  assert.equal(game.heat, 3);
  const end = game.time;
  const score = game.score;
  game.step(12);
  assert.equal(game.time, end);
  assert.equal(game.score, score);
  assert.equal(game.unfurl(), false);
});

test('the spin needs extra shade; a missed toss still saves the party', () => {
  const game = new Wedding();
  assert.ok(follow(game, 60, false) < 20);
  assert.ok(game.score < 8000);
  const danceScore = game.score;
  game.step(TOSS);
  assert.equal(game.result, 'missed');
  assert.equal(game.score, danceScore);
});

test('full shade and a catch are possible at phone and desktop frame rates', () => {
  for (const hz of [15, 30, 60, 120]) {
    const game = new Wedding();
    assert.equal(follow(game, hz), 40);
    assert.equal(game.score, 8000);
    game.aim(landing.x, landing.y);
    game.step(TOSS - .01);
    assert.equal(game.result, null);
    game.step(.1);
    assert.equal(game.time, DANCE + TOSS);
    assert.equal(game.result, 'caught');
    assert.equal(game.score, 10000);
  }
});

test('the bouquet is judged at landing, not when the ring first lights up', () => {
  const game = new Wedding();
  follow(game, 30);
  game.aim(landing.x, landing.y);
  game.step(1);
  assert.equal(game.coversLanding, true);
  game.step(TOSS - 1, -1, 0);
  assert.equal(game.result, 'missed');
});

test('touch targets and keyboard directions match the visible dance in either orientation', () => {
  for (const [w, h] of [[1366, 768], [390, 844], [844, 390], [768, 1024]]) {
    const { axes, point, inverse } = projection(w, h);
    const origin = point({ x: 0, y: 0 });
    assert.ok(point(axes(1, 0)).x > origin.x);
    assert.ok(point(axes(0, -1)).y < origin.y);
    for (let i = 0; i <= DANCE * 10; i++) {
      const target = danceCenter(i / 10);
      const { x, y } = point(target);
      assert.ok(x > 0 && x < w && y > 0 && y < h);
      const aim = inverse(x, y);
      assert.ok(Math.hypot(target.x - aim.x, target.y - aim.y) < 1e-9);
    }
  }
});

test('the open sails clear the dancers and stay on screen during the big spin', () => {
  for (const [w, h] of [[1280, 841], [390, 740], [740, 390], [768, 1024]]) {
    const view = projection(w, h);
    for (let time = 21.5; time <= 23.2; time += .05) {
      const center = danceCenter(time);
      const hull = hullPosition(view, { ...center, vx: 0, vy: 0 }, 1, time);
      const halfWidth = hull.width * Math.sqrt(3) / 2;
      const halfHeight = halfWidth * .43;
      assert.ok(hull.x >= halfWidth && hull.x + halfWidth <= w);
      assert.ok(hull.y > halfHeight);
      assert.ok(hull.y + halfHeight < view.point(center).y - 1.16 * view.r);
    }
  }
});

test('the portrait catch keeps the ship up the beach from the wedding party', () => {
  const view = projection(390, 740);
  const hull = hullPosition(view, { ...landing, vx: 0, vy: 0 }, 0, DANCE + TOSS);
  const party = view.point(danceCenter(DANCE));
  assert.ok(hull.y + hull.width / 3 < party.y - view.r);
  assert.ok(view.point(landing).y < party.y - 1.4 * view.r);
});
