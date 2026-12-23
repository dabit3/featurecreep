import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLEY, START, clamp, clock, covers, createRun, cue, lane, play, seams, shadeAt,
  shadows, squares, step, trace, turn,
} from '../public/src/features/shade/square.js';
import { crankKeys } from '../public/src/features/shade/keys.js';

function cross(run, steer = () => {}) {
  play(run);
  for (let tick = 0; tick < 2000 && run.phase === 'running'; tick++) {
    steer(run);
    step(run, 1 / 60);
  }
  return run.phase;
}

for (const [level, square] of squares.entries()) {
  test(square.name + ': handoffs with 750 ms reaction time and 4° tolerance keep every drop', () => {
    for (const error of [0, -4, 4]) {
      const run = createRun(level);
      assert.equal(clock(run), '11:' + (60 - square.minutes));
      let current = cue(run), readyAt = 0;
      const [, first, initial] = current;
      turn(run, first, initial + error);
      const phase = cross(run, () => {
        if (current !== cue(run)) {
          current = cue(run);
          readyAt = run.time + .75;
        }
        if (run.time < readyAt) return;
        const [, i, target] = current;
        const angle = run.angles[i];
        turn(run, i, angle + clamp(target + error - angle, -1, 1));
      });
      assert.equal(phase, 'safe');
      assert.equal(run.x, ALLEY);
      assert.equal(run.snow, 1);
      assert.ok(run.time < square.duration);
      assert.notEqual(clock(run), '12:00');
    }
  });

  test(square.name + ': neglect melts the courier; later squares punish flat signs', () => {
    const run = createRun(level);
    assert.equal(cross(run), 'puddle');
    assert.equal(run.snow, 0);
    assert.ok(run.x < ALLEY);
    const flat = createRun(level);
    flat.angles.fill(0);
    assert.equal(cross(flat), ['safe', 'puddle', 'noon'][level]);
    if (level === 2) assert.equal(clock(flat), '12:00');
  });

  test(square.name + ': rising sun sweeps and shortens the exact collision polygons', () => {
    const run = createRun(level);
    const early = shadows(run);
    run.time = square.duration;
    const late = shadows(run);
    early.forEach(({ vx, vy }, i) => {
      assert.ok(late[i].vy < vy && late[i].vx < 0 && vx > 0);
    });
    for (let angle = -50; angle <= 50; angle += 5) {
      run.angles.fill(angle);
      for (const panel of shadows(run)) {
        const { x, y, ux, uy, vx, vy } = panel;
        assert.ok(panel.det > 0);
        for (const [u, v, expected] of [[.5,.5,true], [.99,.01,true], [-.01,.4,false], [.5,1.02,false]]) {
          assert.equal(covers(panel, x + u * ux + v * vx, y + u * uy + v * vy), expected);
        }
      }
    }
  });
}

test('opposing gear train wraps around and cannot crank past the stops', () => {
  const run = createRun(1);
  run.angles.fill(0);
  turn(run, 2, 75);
  assert.deepEqual(run.angles, [-24, 0, 50]);
  assert.equal(turn(run, 2, 80), 0);
  assert.equal(run.angles[0], -24);
  turn(run, 2, -95);
  assert.deepEqual(run.angles, [24, 0, -50]);
});

test('lane stitches require two panels at the same crossing point', () => {
  const run = createRun();
  const stitches = () => seams(trace(0, shadows(run)));
  assert.deepEqual(stitches(), [undefined, undefined]);
  run.angles.fill(0);
  for (const [index, span] of stitches().entries()) {
    const x = (span.from + span.to) / 2;
    assert.equal(shadeAt(shadows(run), x, lane(0, x)), index ? 6 : 3);
  }
  turn(run, 1, 42);
  assert.equal(stitches()[0], undefined);
});

test('sunlight slows the courier; planning, pause and results freeze time', () => {
  const run = createRun();
  step(run, 2);
  assert.equal(run.time, 0);
  play(run);
  step(run, .1);
  assert.ok(run.x > START && run.x - START < (ALLEY - START) * .1 / run.square.crossing);
  assert.ok(run.snow < 1);
  play(run);
  const paused = structuredClone(run);
  step(run, 1);
  turn(run, 0, 0);
  assert.deepEqual(run, paused);
  cross(run);
  const final = structuredClone(run);
  step(run, 1);
  play(run);
  assert.deepEqual(run, final);
});

test('crank binds the typed key, not the physical layout; releases survive modifier changes', () => {
  const keys = crankKeys();
  assert.equal(keys.press({ key: 'A', code: 'KeyQ' }), -3);
  assert.equal(keys.press({ key: 'a', code: 'KeyQ', repeat: true }), 0);
  assert.ok(keys.advance(.3) < -3);
  keys.release({ key: 'q', code: 'KeyQ' });
  assert.equal(keys.advance(1), 0);
  assert.equal(keys.press({ key: 'q', code: 'KeyA' }), -1);
  keys.release({ key: 'Q' });
  assert.equal(keys.advance(1), 0);
  assert.equal(keys.press({ key: 'z', code: 'KeyY' }), undefined);
  assert.equal(keys.press({ key: 'ArrowRight' }), 3);
  keys.release({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(keys.advance(1), 0);
});
