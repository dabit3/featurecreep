import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COOLDOWN, DOCK, GEMS, H, PHASE_TIME, STEP, W,
  gate, intersects, newFlight, phase, security, step, waypoint,
} from '../public/src/features/wormhole/flight.js';
import { alignment, desk, edge, point, slide, POPUP_STEP, TRAVEL } from '../public/src/features/wormhole/layout.js';

function fly(f, input, seconds, linked = true) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(f, { x: 0, y: 0, ...input }, linked);
}

test('an unlinked rim and the wall beside an open rim both stop the ship', () => {
  const f = newFlight();
  fly(f, { x: 1 }, 3, false);
  assert.equal(f.room, 0);
  assert.ok(f.x < W && f.vx === 0);
  assert.equal(f.elapsed, 0);
  assert.equal(waypoint(f, 1, 150, 180, false), null);
  fly(f, { y: -1 }, 1);
  fly(f, { x: 1 }, .5);
  assert.equal(f.room, 0);
  assert.ok(f.x < W && f.y > 0);
});

test('edge crossing keeps velocity, counts time only in play and allows a retreat without loot', () => {
  const f = newFlight();
  fly(f, { x: 1 }, 1.35);
  assert.equal(f.room, 1);
  assert.ok(f.x > 0 && f.x < 32 && f.vx > 250);
  assert.ok(f.elapsed > 0 && f.elapsed < .1);
  fly(f, { x: -1 }, 2.2);
  assert.equal(f.room, 0);
  assert.equal(f.result, '');
  assert.equal(f.hull, 3);
});

test('pointer route steals all three crystals, realigns the shifted exit and banks only at the dock', () => {
  for (const shift of [58, -58]) {
    const f = newFlight();
    const visit = (room, pos, seconds) => fly(f, {
      target: waypoint(f, room, pos.x, pos.y, true), shift,
    }, seconds);
    visit(0, { x: W - 10, y: gate(f, 0) }, 1.8);
    assert.equal(f.room, 1);
    assert.ok(phase(f));
    for (const i of [0, 2, 1]) visit(1, GEMS[i], 1.8);
    assert.equal(f.loot, 3);
    assert.ok(f.taken.every(Boolean));
    assert.equal(f.shift, shift);
    assert.equal(phase(f), false);
    fly(f, { x: -1 }, 3, false);
    assert.equal(f.room, 1);
    assert.equal(f.result, '');
    visit(1, { x: 2, y: gate(f, 1) }, 1.3);
    assert.equal(f.room, 0);
    assert.equal(f.result, '');
    visit(0, DOCK, 2.5);
    assert.equal(f.result, 'won');
    const elapsed = f.elapsed;
    fly(f, { x: 1 }, 5);
    assert.equal(f.elapsed, elapsed);
  }
});

test('Phase has a cooldown; contact cannot cost the whole hull in one frame', () => {
  const f = newFlight();
  assert.equal(phase(f), false);
  const rotor = security(f).rotors[0];
  Object.assign(f, { room: 1, x: rotor.x, y: rotor.y, started: true });
  assert.equal(phase(f), true);
  assert.equal(phase(f), false);
  assert.equal(f.charge, COOLDOWN);
  fly(f, {}, PHASE_TIME - .05);
  assert.equal(f.hull, 3);
  fly(f, {}, .25);
  assert.equal(f.hull, 2);
  assert.equal(phase(f), false);
  fly(f, {}, 1);
  assert.equal(f.hull, 2);
  fly(f, {}, 3);
  assert.equal(f.hull, 0);
  assert.equal(f.result, 'lost');
  assert.equal(phase(f), false);
});

test('laser segments track the visible moving gap, both ends of each rotor and the vault level', () => {
  const f = newFlight();
  const first = security(f);
  assert.ok(!intersects({ x: 130, y: H / 2 }, first));
  assert.ok(intersects({ x: 130, y: 80 }, first));
  const [x, y, u, v] = first.beams[4];
  assert.ok(intersects({ x, y }, first));
  assert.ok(intersects({ x: u, y: v }, first));
  fly(f, {}, 2);
  assert.notDeepEqual(security(f).rotors, first.rotors);
  assert.notDeepEqual(security({ ...f, level: 2 }), security(f));
});

test('reduced motion holds the security preview still without disabling the hazards in play', () => {
  const f = newFlight();
  const initial = security(f);
  fly(f, { still: true }, 2);
  assert.deepEqual(security(f), initial);
  fly(f, { still: true, x: 1 }, 1.5);
  assert.equal(f.room, 1);
  assert.notDeepEqual(security(f), initial);
});

test('both title bars snap within reach on first entry and on the way out', () => {
  for (const i of [0, 1]) {
    const sign = i ? -1 : 1;
    const together = slide([-36, 36], i, sign * 68, 0);
    assert.equal(together[0], together[1]);
    assert.deepEqual(slide([-36, 36], i, sign * 170, 0), together);
    const exit = slide(together, i, sign * 60, 58);
    assert.equal(exit[0] - exit[1], 58);
    const inverted = slide(together, i, -sign * 60, -58);
    assert.equal(inverted[0] - inverted[1], -58);
    for (const delta of [-999, -63, 0, 32, 999]) {
      assert.ok(slide(exit, i, delta, 58).every(n => Math.abs(n) <= TRAVEL));
    }
  }
});

test('portrait and landscape keep both windows on screen and turn the input axes with them', () => {
  for (const [width, height, bar, stack] of [[1320, 524, 44, false], [820, 250, 32, false],
    [375, 620, 38, true], [320, 330, 38, true]]) {
    const rects = desk(width, height, bar, stack, [-TRAVEL, TRAVEL], [1, -1]);
    for (const rect of rects) {
      assert.ok(rect.left >= 0 && rect.top >= 0);
      assert.ok(rect.width + rect.left <= width && rect.height + rect.top <= height);
      const { x, y } = point(rect, rect.left + .25 * rect.width, rect.top + .75 * rect.height, stack);
      assert.ok(Math.abs(x - (stack ? .75 : .25) * W) < .001);
      assert.ok(Math.abs(y - (stack ? .25 : .75) * H) < .001);
    }
    const [a, b] = rects;
    assert.ok(stack ? b.top > a.top + a.height : b.left > a.left + a.width);
  }
});

test('two browser windows compare the facing edges in desktop space, not local canvas coordinates', () => {
  const win = { screenX: 0, screenY: 10, outerWidth: 660, innerWidth: 640, outerHeight: 840, innerHeight: 730 };
  const rect = { left: 0, right: 640, top: 94, height: 416 };
  const a = edge(win, rect, 0);
  assert.deepEqual(a, { x: 650, y: 204, height: 416 });
  const b = edge({ ...win, screenX: 664, screenY: 50, outerHeight: 800 }, rect, 1);
  assert.ok(alignment(a, b, 0).linked);
  assert.ok(!alignment(a, { ...b, x: 50 }, 0).linked);
  assert.ok(!alignment(a, { ...b, x: 1600 }, 0).linked);
  assert.ok(!alignment(a, b, 58).linked);
  assert.ok(alignment(a, { ...b, y: b.y - 58 }, 58).linked);
});

test('keyboard nudges cannot jump across the link range of a short popup', () => {
  const a = { x: 600, y: 0, height: 506 };
  for (const offset of [-12, 12]) {
    const b = { x: 608, y: (a.height - 168) / 2 + offset, height: 168 };
    assert.equal(alignment(a, b, 0).linked, false);
    b.y -= Math.sign(offset) * POPUP_STEP;
    assert.equal(alignment(a, b, 0).linked, true);
  }
});
