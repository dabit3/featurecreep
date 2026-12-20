import test from 'node:test';
import assert from 'node:assert/strict';
import { bellDelay, duration, limit, outcome, Round, sight, tick, watching } from '../public/src/features/stash/round.js';
import { framing, courseAt } from '../public/src/features/stash/cove.js';

function advance(game, seconds) {
  for (let i = 0; i < Math.round(seconds / tick); i++) game.step();
}

test('the timer waits for a helm order; steering overrides an assigned course', () => {
  const g = new Round();
  advance(g, 2);
  assert.equal(g.time, 0);
  g.raid(1);
  const x = g.player.x;
  g.step(1, 0);
  assert.equal(g.point, null);
  assert.ok(g.player.x > x);
  assert.equal(g.time, tick);
});

test('all layouts resolve painted targets and open water back to the same simulation', () => {
  for (const size of [[1440, 900], [390, 844], [844, 390], [2560, 1080]]) {
    const f = framing(...size);
    for (const ship of new Round().ships) {
      const { x, y } = f.berth(ship);
      assert.equal(courseAt(f, x, y - f.size / 2).team, ship.id);
    }
    const { x, y } = f.project({ x: 240, y: 360 });
    const p = courseAt(f, x, y);
    assert.ok(Math.abs(p.x - 240) < 1e-6 && Math.abs(p.y - 360) < 1e-6);
  }
});

test('portrait taps above the red mast steer into open water instead of docking', () => {
  const f = framing(390, 844);
  assert.deepEqual(courseAt(f, 195, 475), f.unproject(195, 475));
  const [home, pip] = new Round().ships;
  const p = f.berth(home);
  assert.equal(courseAt(f, p.x, p.y - f.size * .25).team, home.id);
  assert.equal(courseAt(f, p.x, p.y + f.unit * 1.6).team, home.id);
  const q = f.berth(pip);
  assert.equal(courseAt(f, q.x, q.y - f.size * .777).team, pip.id);
});

test('portrait lights and bell use their painted reach, and both edges of a raid land in range', () => {
  const f = framing(390, 844);
  const g = new Round();
  g.reach = f.reach;
  assert.ok(f.ry / f.rx < 1.5);
  const pip = g.ships[1];
  pip.angle = Math.PI / 2;
  const { x, y } = f.project(pip);
  assert.ok(watching(pip, f.unproject(x, y + f.ry * (sight.range - 1)), g.reach));
  assert.ok(!watching(pip, f.unproject(x, y + f.ry * (sight.range + 1)), g.reach));
  Object.assign(g.crew[1], { target: 0, x: 500, y: 325 });
  assert.ok(!g.intruder(g.crew[1]));
  g.crew[1].y = 399;
  assert.ok(g.intruder(g.crew[1]));
  for (const offset of [-65, 65]) {
    g.raid(1, offset);
    Object.assign(g.player, g.point);
    g.movePlayer(0, 0);
    assert.equal(g.player.target, 1);
  }
});

test('hidden raider transfers exactly two coins then returns to reload', () => {
  const events = [];
  const g = new Round(name => events.push(name));
  const pip = g.ships[1];
  Object.assign(g.player, { x: pip.x, y: pip.y + 80, target: 1 });
  pip.angle = .25;
  for (let i = 0; i < 114; i++) g.stash(g.player);
  assert.equal(g.player.returning, true);
  assert.deepEqual(g.ships.map(s => s.coins), [4, 8, 6]);
  assert.deepEqual(events, ['coin', 'coin']);
  g.raid(2);
  advance(g, 1.7);
  assert.ok(events.includes('reload'));
  assert.equal(g.player.load, 2);
  assert.equal(g.player.returning, false);
  assert.ok(g.player.x > 340);
});

test('a brief glance interrupts a toss; sustained exposure sends you home empty-handed', () => {
  const g = new Round();
  const pip = g.ships[1];
  const p = g.player;
  Object.assign(p, { x: pip.x, y: pip.y + 85, target: 1, progress: .95 });
  pip.angle = Math.PI / 2;
  assert.ok(watching(pip, p));
  g.stash(p);
  assert.equal(p.progress, 0);
  assert.equal(p.returning, false);
  for (let i = 0; i < 56; i++) g.stash(p);
  assert.ok(p.returning);
  assert.equal(g.stats.spotted, 1);
  assert.equal(pip.coins, 6);
});

test('bell clears nearby raiders once; body blocking works during cooldown', () => {
  const g = new Round();
  const [, pip, snap] = g.crew;
  Object.assign(pip, { x: 605, y: 510, target: 0 });
  snap.target = 0;
  g.ring();
  assert.ok(pip.returning);
  assert.ok(!snap.returning);
  assert.equal(g.cooldown, bellDelay);
  g.cooldown = 3;
  Object.assign(snap, { x: 605, y: 510 });
  g.ring();
  assert.equal(g.cooldown, 3);
  assert.equal(g.stats.blocked, 1);
  Object.assign(g.player, { x: 590, y: 510 });
  g.guard();
  assert.ok(snap.returning);
  assert.equal(g.stats.blocked, 2);
});

test('a sunk rival can no longer watch or accept a new course', () => {
  const g = new Round();
  const pip = g.ships[1];
  pip.coins = limit - 1;
  pip.angle = .3;
  Object.assign(g.player, { x: pip.x, y: pip.y + 85, target: 1, progress: .999 });
  g.stash(g.player);
  assert.ok(pip.sunk);
  pip.angle = Math.PI / 2;
  assert.ok(!watching(pip, g.player));
  g.raid(1);
  assert.equal(g.point, null);
});

test('the lightest ship wins, including draws and early sinking', () => {
  const g = new Round();
  assert.equal(outcome(g.ships), 'tie');
  g.ships[0].coins--;
  assert.equal(outcome(g.ships), 'win');
  g.ships[1].coins -= 2;
  assert.equal(outcome(g.ships), 'loss');
  const idle = new Round();
  idle.raid(0);
  advance(idle, duration);
  assert.equal(idle.ships[0].coins, limit);
  assert.equal(idle.result, 'sunk');
  assert.ok(idle.time < duration);
});

test('a full minute of raids and guards conserves gold and freezes at the bell', () => {
  const g = new Round();
  for (let i = 0; i < duration / tick; i++) {
    if (i % 60 === 0) {
      if (g.crew.some(a => g.intruder(a))) g.ring();
      if (!g.player.returning && g.player.target === null && !g.point) {
        g.raid(g.ships[1].coins < g.ships[2].coins ? 1 : 2);
      }
    }
    g.step();
    assert.ok(g.ships.every(s => s.coins >= 0 && s.coins <= limit));
    assert.equal(g.ships.reduce((n, s) => n + s.coins, 0), 18);
  }
  assert.equal(g.result, 'win');
  assert.equal(g.time, duration);
  assert.ok(g.stats.blocked && g.stats.planted && g.stats.received);
  const end = JSON.stringify(g);
  g.raid(1);
  g.ring();
  g.step(1, 0);
  assert.equal(JSON.stringify(g), end);
});
