import test from 'node:test';
import assert from 'node:assert/strict';
import { Spire, GRACE, ZENITH, FUSIONS, height, measure } from '../public/src/features/shards/spire.js';
import { actionFor, keyId } from '../public/src/features/shards/controls.js';

function play(path, run = new Spire()) {
  for (const lane of path) {
    assert.ok(run.aim(Number(lane)));
    run.drop();
    run.advance(.5);
  }
  return run;
}

test('fall, soft drop and instant drop land the same crystal, with one shift per fusion', () => {
  const a = new Spire(), b = new Spire(), c = new Spire();
  a.advance(5.4);
  b.advance(1, true);
  c.drop();
  for (const run of [a, b, c]) {
    assert.equal(run.turns, 1);
    assert.deepEqual(run.columns[2], [2, 1]);
    assert.equal(run.merges, 1);
    assert.ok(run.gravity > 0);
    assert.equal(run.altitude, 7);
    assert.equal(run.score, 110);
  }
});

test('each link in a cascade shifts gravity and scores; mid-fusion input cannot skip it', () => {
  const angles = [];
  const run = new Spire(type => { if (type === 'merge') angles.push(run.gravity); });
  run.drop();
  run.drop();
  run.drop();
  assert.equal(run.turns, 2);
  assert.equal(run.merges, 2);
  assert.equal(run.piece, null);
  run.advance(.25);
  assert.deepEqual(run.columns[2], [3]);
  assert.equal(run.merges, 3);
  assert.equal(run.score, 920);
  assert.ok(angles[0] < angles[1] && angles[1] < angles[2]);
  assert.equal(run.peak, 8);
  assert.ok(run.lean > 0);
});

test('height changes mechanical leverage; mass on the opposite flank offsets the field', () => {
  const stack = [[], [], [1, 2], [], []];
  const lower = [[], [], [2, 1], [], []];
  assert.equal(measure(stack, 0).load, 0);
  assert.ok(measure(stack, 8).load > measure(lower, 8).load);
  assert.equal(measure(stack, -8).load, -measure(stack, 8).load);
  const run = play('222222');
  assert.ok(run.critical);
  const load = run.load;
  const pull = run.gravity;
  run.advance(2);
  play('1', run);
  assert.ok(!run.danger && run.load < load);
  assert.ok(Math.abs(run.gravity) < pull);
  run.advance(1);
  assert.equal(run.strain, 0);
  assert.equal(run.phase, 'playing');
});

test('danger gives a real rescue window on both sides, and a collapse is terminal', () => {
  for (const lane of ['0', '4']) {
    const events = [];
    const run = play(lane.repeat(4), new Spire(type => events.push(type)));
    assert.ok(run.critical);
    assert.equal(Math.sign(run.load), lane === '0' ? -1 : 1);
    assert.ok(events.includes('warning'));
    run.advance(GRACE - run.strain - .1);
    assert.equal(run.phase, 'playing');
    run.advance(.2);
    assert.equal(run.phase, 'lost');
    const time = run.time;
    run.drop();
    run.advance(8);
    run.continue();
    assert.equal(run.time, time);
    assert.equal(events.filter(e => e === 'lost').length, 1);
  }
});

test('sliding off the center stack leaves a full lock delay on the lower stack', () => {
  const run = new Spire();
  run.advance(5.24);
  assert.ok(run.piece.contact > .2);
  run.move(-1);
  run.advance(.85);
  assert.equal(run.turns, 0);
  assert.equal(run.piece.y, run.tops[1]);
  run.advance(.2);
  assert.equal(run.turns, 1);
  assert.deepEqual(run.columns[1], [1, 0]);
});

test('a low piece cannot teleport across an occupied column or out of bounds', () => {
  const run = new Spire();
  run.aim(-20);
  assert.equal(run.piece.lane, 0);
  run.advance(5.5);
  assert.equal(run.aim(4), false);
  assert.equal(run.piece.lane, 1);
  run.move(1);
  assert.equal(run.piece.lane, 1);
});

test('zenith needs a stable spire and enough merges; endless keeps the board and score', () => {
  const run = play('22112222222');
  assert.equal(run.phase, 'playing');
  assert.ok(run.altitude >= ZENITH && run.merges >= FUSIONS);
  run.advance(.3);
  assert.equal(run.phase, 'won');
  const score = run.score;
  run.advance(5);
  assert.equal(run.score, score);
  run.continue();
  assert.ok(run.endless);
  play('2', run);
  assert.ok(run.score > score && run.altitude > ZENITH);
  assert.equal(run.phase, 'playing');
  const unsteady = play('222222222222');
  assert.ok(unsteady.altitude >= ZENITH && unsteady.danger);
  assert.equal(unsteady.phase, 'playing');
});

test('merging beyond violet still grows a distinct, heavier crystal', () => {
  const run = new Spire();
  run.columns[2] = [4, 3, 2, 1, 0];
  run.updateLoad();
  run.drop();
  run.advance(1);
  assert.deepEqual(run.columns[2], [5]);
  assert.equal(run.merges, 5);
  assert.ok(height(5) > height(4));
  assert.ok(run.critical);
});

test('translated keys take precedence; releases pair by physical key even if Shift changes', () => {
  const down = { key: 'A', code: 'KeyQ' };
  assert.equal(actionFor(down), 'left');
  assert.equal(keyId(down), keyId({ key: 'a', code: 'KeyQ' }));
  assert.equal(actionFor({ key: 'д', code: 'KeyD' }), 'right');
  assert.equal(actionFor({ key: 'ß', code: 'KeyS' }), 'down');
  assert.equal(actionFor({ key: 'Unidentified', code: 'Space' }), 'drop');
  assert.equal(actionFor({ key: 'Tab', code: 'Tab' }), undefined);
});

test('a last-second counterweight can finish an unbalanced tower at Zenith', () => {
  const game = play('22412222202');
  assert.equal(game.altitude, 25);
  assert.equal(game.merges, 3);
  assert.equal(game.danger, true);
  const pull = game.gravity;
  play('1', game);
  assert.equal(game.merges, 5);
  assert.ok(Math.abs(game.gravity) < Math.abs(pull));
  assert.ok(!game.danger);
  game.advance(.6);
  assert.equal(game.phase, 'won');
});

test('endless draws vary after the opening, with the same tier counts per bag', () => {
  const bags = [0, .99].map(n => {
    const game = new Spire(() => {}, () => n);
    game.queue.length = 0;
    game.spawn();
    return [game.piece.tier, ...game.queue];
  });
  assert.notDeepEqual(...bags);
  for (const bag of bags) assert.deepEqual(bag.sort(), [0, 0, 0, 0, 1, 1, 1, 2]);
});
