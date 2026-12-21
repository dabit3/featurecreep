import test from 'node:test';
import assert from 'node:assert/strict';
import { Shootout, tone, opening, judgeShot, heldTravel, FLIGHT, RESULT, SIGNAL, GOALS, LIMIT, MIN_WIDTH, ROUNDS }
  from '../public/src/features/accordion/match.js';
import { layout, postGrip } from '../public/src/features/accordion/stadium.js';
import { Terrace } from '../public/src/features/accordion/sound.js';

test('locking a goal needs no AudioContext until sound is enabled', () => {
  const sound = new Terrace();
  sound.start();
  sound.play('signal', 440);
  assert.equal(sound.enabled, false);
  assert.equal(sound.ctx, undefined);
});

function completeKick(m, result) {
  m.tick(m.runTime);
  assert.equal(m.phase, 'flight');
  m.tick(FLIGHT);
  assert.equal(m.phase, 'result');
  assert.equal(m.outcome, result);
  m.tick(RESULT);
}

function save(m) {
  m.lock();
  m.tick(SIGNAL);
  m.dive(m.lane);
  completeKick(m, 'save');
  assert.equal(m.phase, 'aim');
}

function shoot(m, verdict) {
  for (let i = 0; i < 300 && m.aim.verdict !== verdict; i++) m.tick(1 / 60);
  assert.equal(m.aim.verdict, verdict);
  const { target } = m.aim;
  m.shoot();
  assert.deepEqual(m.target, target);
  completeKick(m, verdict);
}

test('both rails stop independently, preserve the gap, and lock an exact shifted copy', () => {
  const m = new Shootout();
  m.slide('left', -12);
  m.slide('right', 13);
  assert.equal(m.goal.width, LIMIT * 2);
  m.slide('left', 7);
  assert.equal(m.goal.width, MIN_WIDTH);
  assert.equal(m.goal.right, LIMIT);
  m.slide('left', -2.383);
  m.slide('right', -12);
  assert.equal(m.goal.left, -2.38);
  assert.equal(m.goal.width, MIN_WIDTH);
  m.slide('right', 1.81);
  const expected = opening(-2.38, 1.81);
  m.lock();
  assert.equal(m.phase, 'signal');
  assert.notEqual(m.goal, m.away);
  assert.deepEqual(m.echo, opening(-LIMIT, LIMIT));
  m.slide('right', 1);
  m.tick(.7);
  assert.ok(m.echo.width > expected.width && m.echo.width < 2 * LIMIT);
  m.tick(.8);
  assert.deepEqual(m.away, expected);
  assert.deepEqual(m.echo, expected);
  m.tick(.2);
  m.dive(m.lane);
  completeKick(m, 'save');
  assert.deepEqual(m.posts, expected);
});

test('grabbing either edge of a large handle keeps its offset, unlike a rail click', () => {
  const v = layout(1920, 1080);
  const y = v.base - v.goalHeight * .52;
  for (const goal of [opening(-2.5, 2.5), opening(-LIMIT, LIMIT)]) {
    for (const side of ['left', 'right']) {
      for (const offset of [-31, 31]) {
        const x = v.x(goal[side]) + offset;
        assert.deepEqual(postGrip(v, goal, x, y), { side, offset });
        if (Math.abs(x - v.w / 2) <= v.span / 2) {
          assert.deepEqual(postGrip(v, goal, x, v.base), { side, offset: 0 });
        }
      }
    }
  }
  assert.deepEqual(postGrip(v, opening(-2.5, 2.5), v.x(1), v.base), { side: 'right', offset: 0 });
});

test('a one-second post hold covers the same distance at every refresh rate', () => {
  assert.equal(heldTravel(.1, .07), 0);
  for (const hz of [30, 60, 120, 144, 165, 240]) {
    const m = new Shootout();
    m.slide('left', m.goal.left + .12);
    for (let frame = 0; frame < hz; frame++) {
      m.slide('left', m.goal.left + heldTravel(m.time, 1 / hz));
      m.tick(1 / hz);
    }
    assert.equal(m.goal.left, -.48);
    assert.equal(m.goal.width, 2.98);
  }
});

test('closing the bellows raises the reeds by two octaves', () => {
  assert.equal(tone(MIN_WIDTH).note, 'C5');
  assert.equal(tone(2 * LIMIT).note, 'C3');
  assert.ok(Math.abs(tone(MIN_WIDTH).frequency / tone(2 * LIMIT).frequency - 4) < 1e-10);
  let last = Infinity;
  for (let w = MIN_WIDTH; w <= LIMIT * 2; w += .01) {
    const f = tone(w).frequency;
    assert.ok(f <= last);
    last = f;
  }
});

test('a narrow goal covers both corners without diving but leaves no way past the other keeper', () => {
  const m = new Shootout(() => .97);
  m.slide('left', -.8);
  m.slide('right', .8);
  for (let i = 0; i < ROUNDS; i++) {
    m.lock();
    m.tick(SIGNAL);
    assert.equal(m.lane, 0);
    completeKick(m, 'save');
    for (let j = 0; j < 240; j++) {
      assert.notEqual(m.aim.verdict, 'goal');
      m.tick(1 / 30);
    }
    shoot(m, 'blocked');
  }
  assert.equal(m.saves, ROUNDS);
  assert.equal(m.goals, 0);
  assert.ok(m.finished && !m.won);
});

test('at full width a late dive, the wrong side, or no dive all end the match', () => {
  for (const input of ['late', 'wrong', 'none']) {
    const m = new Shootout(() => .94);
    m.slide('left', -LIMIT);
    m.slide('right', LIMIT);
    m.lock();
    m.tick(SIGNAL);
    assert.equal(m.lane, 1);
    if (input === 'wrong') {
      m.dive(-1);
      m.dive(1);
      assert.equal(m.choice, -1);
    }
    m.tick(m.runTime);
    m.tick(FLIGHT - .1);
    if (input === 'late') m.dive(1);
    m.tick(.11);
    assert.equal(m.outcome, input === 'late' ? 'late' : 'conceded');
    m.tick(RESULT);
    assert.ok(m.finished && !m.won);
    assert.equal(m.saves, 0);
    assert.equal(m.scores.length, 0);
  }
});

test('a wide goal demands a faster read but gives a playable first scoring window each round', () => {
  const wide = new Shootout(() => .8);
  const narrow = new Shootout(() => .8);
  wide.slide('left', -LIMIT);
  wide.slide('right', LIMIT);
  narrow.slide('left', -.8);
  narrow.slide('right', .8);
  for (let i = 0; i < ROUNDS; i++) {
    save(wide);
    save(narrow);
    assert.ok(wide.runTime < narrow.runTime);
    for (let frame = 0; frame < 60 && wide.aim.verdict !== 'goal'; frame++) wide.tick(1 / 60);
    for (let frame = 0; frame < 18; frame++) {
      assert.equal(wide.aim.verdict, 'goal');
      wide.tick(1 / 60);
    }
    shoot(wide, 'goal');
    shoot(narrow, 'blocked');
  }
});

test('five saves and at least three goals are both required; results only count once', () => {
  for (let goals = 2; goals <= ROUNDS; goals++) {
    const m = new Shootout(() => .68);
    for (let i = 0; i < ROUNDS; i++) {
      assert.equal(m.round, i + 1);
      assert.equal(m.phase, 'set');
      m.slide('left', -LIMIT);
      m.slide('right', LIMIT);
      save(m);
      shoot(m, i < goals ? 'goal' : 'blocked');
    }
    assert.equal(m.won, goals >= GOALS);
    m.tick(100);
    assert.ok(m.finished);
    assert.equal(m.saves, ROUNDS);
    assert.equal(m.goals, goals);
    assert.equal(m.scores.length, ROUNDS);
  }
});

test('clear chances, saves, crossbar, upright and misses include the ball radius', () => {
  const shot = (x, y) => judgeShot(opening(-3, 3), { x, y }, { x: 0, lean: 0 });
  assert.equal(shot(.3, 1.3), 'blocked');
  assert.equal(shot(2.8, 1.9), 'goal');
  assert.equal(shot(-3.1, 1.9), 'frame');
  assert.equal(shot(1.7, 2.31), 'frame');
  assert.equal(shot(-3.2, 1.9), 'wide');
});

test('the posts, keeper, rail and spot fit desktop and both phone orientations', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [320, 568], [568, 320], [768, 1024],
    [320, 480], [480, 320], [390, 500]]) {
    const v = layout(w, h);
    if (v.compact && w < 480) assert.ok(v.top - v.goalHeight * .084 - 23 > 48 + 36);
    assert.ok(v.x(-LIMIT) > 18 && v.x(LIMIT) < w - 18);
    assert.ok(v.top > 0 && v.base > v.top && v.base + v.ball < v.spot);
    assert.ok(v.spot < h - 100 && v.person > 0);
  }
});
