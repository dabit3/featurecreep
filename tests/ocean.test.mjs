import test from 'node:test';
import assert from 'node:assert/strict';
import { camera } from '../public/src/features/ocean/scene.js';
import {
  arcY, field, gap, heightPerUnit, Rescue, sites, stepTime, surface, waters,
} from '../public/src/features/ocean/tide.js';

function advance(game, until, seconds = 10) {
  for (let i = 0; i < seconds / stepTime; i++) {
    if (until()) return;
    game.step(stepTime);
  }
  assert.fail('Timed out during ' + game.phase);
}

function fly(site = sites[0], raft = 54) {
  const game = new Rescue(site);
  game.pump(raft - game.raft);
  advance(game, () => game.hoist());
  advance(game, () => game.phase === 'ready');
  game.press();
  advance(game, () => game.skimming);
  return game;
}

test('even at the pump limits the tide neither invents nor loses water', () => {
  for (const site of sites) {
    const game = new Rescue(site);
    for (const amount of [-300, 0, 2, 32.4, 87, 98, 100, 300]) {
      game.pump(amount - game.raft);
      for (let i = 0; i < 60; i++) {
        const sea = waters(game.raft, site.period * i / 60, site);
        assert.ok(sea.raft >= 0 && sea.run >= 0);
        assert.ok(Math.abs(sea.raft + sea.run - 100) < 1e-10);
      }
    }
  }
});

test('high tide puts a low raft in reach without spending the return reserve', () => {
  const game = new Rescue();
  assert.equal(game.hoist(), false);
  game.pump(47 - game.raft);
  assert.equal(game.hoist(), false);
  advance(game, () => game.hoist());
  assert.ok(game.water.raft > game.raft);
  assert.ok(game.raftY >= heightPerUnit * game.site.lift);
  game.pump(25);
  assert.equal(game.raft, 47);
  assert.equal(game.hoist(), false);
  assert.equal(game.liftProgress, 0);
  advance(game, () => game.age >= 0.6);
  assert.ok(game.liftProgress > 0 && game.liftProgress < 1);
  advance(game, () => game.liftProgress === 1);
  assert.equal(game.phase, 'lift');
  advance(game, () => game.phase === 'ready');
  const before = game.x;
  game.step(stepTime);
  assert.equal(game.x, before);
});

test('shore gravity depends on the tide and proximity to the water', () => {
  const shore = field(24, 0, 52);
  for (const other of [field(24, 7, 52), field(80, 0, 52), field(24, 0, 27)]) {
    assert.ok(other.down < shore.down);
    assert.ok(other.forward < shore.forward);
  }
  assert.ok(shore.turn > field(24, 0, 27).turn);
  assert.ok(surface(1, 2, 40) < surface(1, 2, 50));
  assert.equal(surface(0, 2, 0), 0);
});

test('releasing before skimming aborts the dive, not the flight', () => {
  const game = fly();
  game.ready();
  game.press();
  game.step(stepTime);
  game.release();
  assert.equal(game.phase, 'run');
  assert.equal(game.skimming, false);
  for (let i = 0; i < 120; i++) game.step(stepTime);
  assert.ok(game.y > game.seaY);
  game.press();
  advance(game, () => game.skimming);
  assert.ok(game.vx > 14);
});

test('early launches, missed turns and overpumping have distinct recovery paths', () => {
  const game = fly();
  game.release();
  advance(game, () => game.phase === 'miss');
  assert.equal(game.reason, 'early');
  game.ready();
  assert.equal(game.raft, 54);
  assert.equal(game.reason, null);
  game.press();
  advance(game, () => game.phase === 'miss');
  assert.equal(game.reason, 'late');
  const dry = fly(sites[0], 88);
  assert.ok(dry.weak);
  advance(dry, () => dry.edge - dry.x <= 25);
  assert.ok(dry.predict().margin < 0);
  dry.release();
  advance(dry, () => dry.phase === 'miss');
  assert.equal(dry.reason, 'water');
});

test('an empty run has no surface to skim', () => {
  const game = new Rescue();
  game.pump(100);
  assert.ok(game.hoist());
  advance(game, () => game.phase === 'ready');
  game.press();
  advance(game, () => game.phase === 'miss');
  assert.equal(game.reason, 'water');
  assert.equal(game.skimming, false);
});

test('the displayed reserve only promises 40% when the run has it', () => {
  const game = new Rescue();
  game.pump(42.1);
  assert.equal(game.reserve, 39);
  assert.ok(game.weak);
  game.pump(-0.1);
  assert.equal(game.reserve, 40);
  assert.ok(!game.weak);
});

test('the release preview clears the mast and fits the landing deck on touch screens', () => {
  for (const site of sites) {
    const game = fly(site, 50);
    while (game.phase === 'run') {
      const shot = game.predict();
      if (shot.margin >= 0) {
        for (const [w, h] of [[390, 844], [844, 390], [1280, 720]]) {
          const view = camera(game, w, h, false);
          assert.ok(view.X(game.edge + gap + 37) <= w);
          for (let x = game.x; x < game.edge + gap; x += 2) {
            assert.ok(view.Y(arcY(shot, x)) > view.top);
          }
        }
      }
      game.step(stepTime);
    }
  }
});

for (const site of sites) {
  test(site.name + ': every crossing matches its preview and preserves launch speed', () => {
    const game = fly(site);
    for (let i = 0; i < site.jumps; i++) {
      assert.equal(game.jump, i);
      game.press();
      advance(game, () => game.skimming && game.predict().margin >= 0);
      for (let n = 0; n < 25; n++) game.step(stepTime);
      const shot = game.predict();
      assert.ok(arcY(shot, game.edge) >= site.cliff);
      assert.ok(arcY(shot, game.edge + gap) >= game.target);
      const speed = game.vx;
      game.release();
      assert.equal(game.phase, 'sling');
      assert.deepEqual(game.shot, shot);
      assert.ok(Math.abs(speed - Math.hypot(game.vx, game.vy)) < 1e-9);
      game.step(stepTime);
      assert.equal(game.y, arcY(shot, game.x));
      advance(game, () => game.phase !== 'sling');
      assert.ok(game.margin >= 0);
    }
    advance(game, () => game.phase === 'won');
    const time = game.time;
    game.step(stepTime);
    assert.equal(game.time, time);
  });
}
