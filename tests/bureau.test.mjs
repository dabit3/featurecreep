import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Filing, LEAP, LIMIT, STAMPS, WAIVERS, stage } from '../public/src/features/bureau/filing.js';
import { artUrl } from '../public/src/features/bureau/window.js';

const desktop = stage(1280, 560);
const layouts = [desktop, stage(390, 570), stage(844, 300), stage(320, 350)];

test('the clock waits for input and a long frame cannot extend the DMV deadline', () => {
  const g = new Filing(desktop);
  g.advance(100);
  assert.equal(g.time, 0);
  assert.equal(g.submit(), false);
  g.start();
  g.advance(19.99);
  assert.equal(g.phase, 'playing');
  g.advance(2);
  assert.equal(g.phase, 'closed');
  assert.equal(g.time, 20);
  assert.equal(g.events.at(-1).type, 'closed');
  g.jump();
  assert.equal(g.penDown(0, 0), false);
  assert.equal(g.submit(), false);
  assert.equal(g.phase, 'closed');
});

test('waivers require a pointer stroke during a jump, with only one per leap', () => {
  const g = new Filing(desktop);
  g.start();
  assert.equal(g.penDown(20, 20), false);
  g.jump();
  assert.ok(g.penDown(20, 20));
  g.advance(.05);
  g.penMove(21, 21);
  g.penUp();
  assert.equal(g.waivers.length, 0, 'a tap is not a signature');
  assert.ok(g.penDown(20, 20));
  g.penMove(10, 35);
  g.penMove(44, 11);
  g.penMove(60, 20);
  assert.deepEqual(g.waivers, [[[20, 20], [10, 35], [44, 11], [60, 20]]]);
  g.penUp();
  g.jump();
  assert.equal(g.penDown(20, 20), false);
  g.advance(LEAP);
  g.jump();
  assert.ok(g.penDown(40, 40));
  g.advance(LEAP + .01);
  g.penMove(100, 100);
  assert.equal(g.waivers.length, 1, 'landing lifts the pen');
});

test('a sweep warns, strikes once, voids one stamp and briefly locks out jumping', () => {
  for (const layout of layouts) {
    const g = new Filing(layout);
    g.start();
    g.advance(2, 0, g.drops[0].x);
    assert.equal(g.stamps, 1);
    assert.ok(g.beams[0].warned);
    assert.equal(g.beams[0].x, null);
    g.advance(1.34);
    assert.equal(g.hits, 1);
    assert.equal(g.stamps, 0);
    assert.equal(g.events.at(-1).voided, true);
    g.jump();
    assert.equal(g.airborne, false);
    g.advance(.35);
    assert.equal(g.hits, 1);
    g.jump();
    assert.ok(g.airborne);
  }
});

test('following the jump cue clears the entire ribbon, even at the firing edge', () => {
  for (const rush of [false, true]) {
    for (const layout of layouts) {
      for (const target of [0, .25, .5, .75, 1]) {
        const g = new Filing(layout, rush);
        g.start();
        const beam = g.beams[0];
        while (!beam.done) {
          g.advance(1 / 30, 0, target);
          if (!g.airborne && g.shouldJump(beam, 0, target)) g.jump();
        }
        assert.ok(g.events.some(e => e.type === 'jump'));
        assert.equal(g.hits, 0);
        assert.equal(g.shouldJump(beam), false);
      }
    }
  }
});

test('a running jump cue accounts for the trailing edge and the end of the lane', () => {
  for (const layout of layouts) {
    for (const rush of [false, true]) {
      for (const touch of [false, true]) {
        const g = new Filing(layout, rush);
        const beam = g.beams[0];
        const direction = touch ? 0 : beam.direction;
        const target = touch ? (rush ? .94 : .06) : null;
        g.start();
        g.advance(beam.start + (rush ? -.27 : .25), 0, rush ? .27 : .5);
        while (!beam.done) {
          g.advance(1 / 60, direction, target);
          if (!g.airborne && g.shouldJump(beam, direction, target)) g.jump();
        }
        assert.equal(g.events.filter(e => e.type === 'jump').length, 1);
        assert.equal(g.hits, 0);
      }
    }
  }
});

// File using only movement, jumps and pointer strokes, without editing the state.
function run(layout, rush, fps) {
  const g = new Filing(layout, rush);
  const moveAt = rush ? [1.65, 3.68] : [2.15, 4.05];
  const jumpAt = rush ? [1.85, 4] : [2.45, 5.5];
  g.start();
  for (let i = 0; i < 7 * fps && !g.complete; i++) {
    const t = i / fps;
    const target = g.drops[moveAt.filter(when => t >= when).length].x;
    if (t >= jumpAt[0]) {
      jumpAt.shift();
      g.jump();
      assert.ok(g.penDown(10, 50));
    }
    g.advance(1 / fps, 0, target);
    if (!g.complete) assert.equal(g.submit(), false);
    if (g.airborne) {
      g.penMove(25, 25);
      g.penMove(62, 51);
      g.penUp();
    }
  }
  return g;
}

test('regular and rush can be filed cleanly at phone, landscape and desktop sizes', () => {
  for (const rush of [false, true]) {
    for (const layout of layouts) {
      for (const fps of [12, 25, 60, 144]) {
        const g = run(layout, rush, fps);
        assert.equal(g.stamps, STAMPS);
        assert.equal(g.waivers.length, WAIVERS);
        assert.equal(g.hits, 0);
        assert.equal(g.phase, 'playing', 'collecting alone is not a victory');
        const elapsed = g.time;
        assert.equal(g.submit(), true);
        assert.equal(g.submit(), false);
        g.advance(LIMIT);
        assert.equal(g.time, elapsed);
        assert.equal(g.phase, 'filed');
      }
    }
  }
});

test('a completed form cannot be filed after losing a stamp', () => {
  const g = run(desktop, false, 60);
  g.advance(4);
  assert.ok(g.hits);
  assert.equal(g.submit(), false);
  assert.equal(g.waivers.length, WAIVERS);
});

test('all office plates and sprite atlases resolve from the versioned module', async () => {
  for (const name of ['carbon', 'clerk', 'runner', 'stamp', 'hall', 'mobile', 'desk', 'ink', 'grain', 'motes']) {
    const file = new URL(artUrl(name));
    assert.ok(file.pathname.endsWith('/src/features/bureau/art/' + name + '.webp'));
    const data = await readFile(file);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});
