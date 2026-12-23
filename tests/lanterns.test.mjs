import assert from 'node:assert/strict';
import test from 'node:test';
import { Match, courtyards, cupLength, cupRecovery } from '../public/src/features/lanterns/match.js';
import { Keys } from '../public/src/features/lanterns/keys.js';

const still = { x: 0, y: 0 };
function go(game, i, onEvent) {
  const pos = game.wick(i);
  game.aim(pos.x, pos.y - game.field.size * .5);
  while (game.phase === 'playing' && !game.lit[i]) game.advance(1 / 60, still, onEvent);
}

test('one unstarted match, exact five-second reversals, then a burned finger', () => {
  const game = new Match(0, 1440, 900);
  const events = [];
  const time = seconds => game.advance(seconds, still, event => events.push([event, game.time]));
  time(30);
  assert.equal(game.time, 0);
  game.strike();
  for (let n = 0; n < 149; n++) time(1 / 30);
  assert.equal(game.direction, 1);
  time(1 / 30);
  assert.equal(game.direction, -1);
  assert.equal(game.untilFlip, 5);
  time(4.99);
  assert.equal(game.direction, -1);
  time(.01);
  assert.equal(game.direction, 1);
  time(100);
  assert.equal(game.remaining, 0);
  assert.equal(game.phase, 'burned');
  assert.deepEqual(events, [['flip', 5], ['flip', 10], ['flip', 15], ['burned', 18]]);
  game.strike();
  assert.equal(game.phase, 'burned');
});

test('ignition needs one uninterrupted hold; a lit wick is shelter, not another point', () => {
  const game = new Match(0, 1280, 720);
  game.strike();
  const events = [];
  const advance = (seconds, x = 0) => game.advance(seconds, { x, y: 0 }, e => events.push(e));
  game.aim(game.wick(0).x, game.wick(0).y);
  advance(1.35);
  assert.ok(game.ignition > .25 && game.ignition < 1);
  advance(.4, 1);
  assert.equal(game.ignition, 0);
  assert.equal(game.count, 0);
  const light = game.force;
  game.aim(game.wick(0).x, game.wick(0).y);
  advance(2);
  assert.ok(game.force > light);
  advance(3);
  assert.equal(game.count, 1);
  assert.equal(game.risk, 0);
  assert.deepEqual(events, ['light', 'flip']);
});

test('a single shield pulse protects the same rush that blows an exposed match out', () => {
  for (const cup of [false, true]) {
    const game = new Match(0, 1440, 900);
    game.strike();
    for (const i of [2, 1, 0]) {
      go(game, i);
      game.advance(.28, still);
    }
    assert.equal(game.count, 3);
    assert.equal(game.direction, -1);
    if (cup) assert.ok(game.cup());
    go(game, 3);
    assert.equal(game.phase, cup ? 'won' : 'blown');
    assert.equal(game.count, cup ? 4 : 3);
  }
});

test('cupping has a limited duration, a cooldown and cannot refresh early', () => {
  const game = new Match(2, 390, 844);
  assert.equal(game.cup(), false);
  game.strike();
  assert.ok(game.cup());
  game.advance(cupLength - .01, still);
  assert.ok(game.cupped);
  game.advance(.01, still);
  assert.ok(!game.cupped);
  assert.ok(!game.cup());
  game.advance(cupRecovery - cupLength, still);
  assert.equal(game.recovery, 0);
  assert.ok(game.cup());
});

test('all wind layouts have a safe route with a full reversal and six seconds to spare', () => {
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [400, 400], [600, 556]]) {
    for (const index of courtyards.keys()) {
      for (const reduced of [false, true]) {
        const game = new Match(index, width, height);
        game.reduced = reduced;
        game.strike();
        const forces = [];
        const events = [];
        for (const i of (game.direction > 0 ? [0, 1, 3, 2] : [3, 2, 0, 1])) {
          forces.push(game.force);
          go(game, i, e => events.push(e));
          game.advance(.25, still, e => events.push(e));
        }
        assert.equal(game.phase, 'won', [width, height, index, reduced].join('/'));
        assert.ok(game.remaining > 6);
        assert.ok(forces.every((f, i) => !i || f > forces[i - 1]));
        assert.equal(events.filter(e => e === 'light').length, 4);
        assert.ok(events.includes('flip'));
        assert.equal(events.at(-1), 'won');
        const time = game.time;
        game.advance(10, still);
        assert.equal(time, game.time);
      }
    }
  }
});

test('keyboard steers diagonally without a speed boost, rotation preserves a live wick', () => {
  const game = new Match(0, 1440, 900);
  game.strike();
  const start = { ...game.tip };
  game.advance(.1, { x: -1, y: -1 });
  assert.ok(game.tip.x < start.x && game.tip.y < start.y);
  assert.ok(Math.hypot(game.tip.x - start.x, game.tip.y - start.y) <= game.field.speed * .1);
  game.aim(game.wick(1).x, game.wick(1).y);
  game.advance(.67, still);
  assert.ok(game.ignition > 0 && game.ignition < 1);
  game.resize(390, 844);
  assert.equal(game.nearest(), 1);
  game.advance(.6, still);
  assert.ok(game.lit[1]);
});

test('rotation keeps a tapped destination while the flame is still in flight', () => {
  const game = new Match(0, 390, 844);
  game.strike();
  const wick = game.wick(0);
  game.aim(wick.x, wick.y);
  game.advance(.15, still);
  assert.equal(game.nearest(), -1);
  game.resize(844, 390);
  game.advance(3, still);
  assert.ok(game.lit[0]);

  game.aim(422, 97.5);
  game.resize(390, 844);
  game.advance(2, still);
  assert.deepEqual(game.tip, { x: 195, y: 211 });
});

test('all courts can be won with just digital movement and releasing the keys at each wick', () => {
  for (const index of courtyards.keys()) {
    const game = new Match(index, 1280, 720);
    game.strike();
    const key = offset => Math.abs(offset) < game.field.radius * .6 ? 0 : Math.sign(offset);
    for (const i of game.direction > 0 ? [0, 1, 3, 2] : [3, 2, 0, 1]) {
      while (game.phase === 'playing' && !game.lit[i]) {
        const { x, y } = game.wick(i);
        game.advance(.08, { x: key(x - game.tip.x), y: key(y - game.tip.y) });
      }
      game.advance(.2, still);
    }
    assert.equal(game.phase, 'won');
    assert.equal(game.cups, 0);
  }
});

test('shelter follows the lee when the wind turns, while eaves and posts remain safe', () => {
  const game = new Match(0, 1280, 720);
  game.reduced = true;
  game.strike();
  const wick = game.wick(1);
  game.tip = { x: wick.x + game.field.size * .5, y: wick.y - game.field.size * .4 };
  assert.ok(game.inLee());
  game.advance(5, still);
  assert.ok(!game.inLee());
  game.tip.x = wick.x - game.field.size * .5;
  assert.ok(game.inLee());
  game.tip = { x: 1280 * .2, y: 430 };
  assert.ok(game.inLee());
  game.tip = { x: 640, y: 180 };
  assert.ok(game.inLee());
});

test('literal WASD, ZQSD and arrows pair releases by physical identity, with key fallback', () => {
  const keys = new Keys();
  assert.equal(keys.press({ key: 'a', code: 'KeyQ' }), 'left');
  assert.equal(keys.press({ key: 'Z', code: 'KeyY' }), 'up');
  assert.deepEqual(keys.axis(), { x: -1, y: -1 });
  keys.release({ key: 'b', code: 'KeyY' });
  assert.deepEqual(keys.axis(), { x: -1, y: 0 });
  keys.release({ key: 'A' });
  assert.deepEqual(keys.axis(), still);
  keys.press({ key: 'w', code: 'Unidentified' });
  keys.release({ key: 'w', code: 'KeyZ' });
  assert.deepEqual(keys.axis(), still);
  keys.press({ key: 'd', code: 'KeyD' });
  keys.press({ key: 'ArrowRight', code: 'ArrowRight' });
  keys.release({ key: 'd', code: 'KeyD' });
  assert.equal(keys.axis().x, 1);
  keys.clear();
  assert.deepEqual(keys.axis(), still);
  assert.equal(keys.press({ key: ' ', code: 'Space' }), 'action');
  assert.equal(keys.press({ key: ' ', code: 'Space', repeat: true }), null);
  keys.release({ key: ' ', code: 'Space' });
  assert.equal(keys.press({ key: ' ', code: 'Space' }), 'action');
});
