import test from 'node:test';
import assert from 'node:assert/strict';
import { cakes, cut, knife, through, whole, rollDuration } from '../public/src/features/party/cake.js';
import { Party, finish, serveStart } from '../public/src/features/party/party.js';

test('a crossing knife stops at the seam on the side it entered', () => {
  const first = cut([whole], knife(0, 0));
  for (const x of [-1, 1]) {
    const a = { x, y: .2 }, b = { x: -x, y: .2 };
    const second = cut(first.slices, through(a, b), a);
    assert.equal(second.slices.length, 3);
    assert.ok(Math.abs(second.slices.reduce((total, p) => total + p.area, 0) - whole.area) < 1e-10);
    assert.ok(second.seam.every(p => p.x * x >= -1e-10));
    assert.ok(second.seam.some(p => Math.abs(p.x) < 1e-10));
    assert.equal(cut(second.slices, knife(0, .5)), null);
  }
  for (const offset of [-2, -.96, -.01, 0, .01, .99, 1]) {
    assert.equal(cut(first.slices, knife(0, offset)), null);
  }
  const sliver = cut([whole], knife(0, -.8));
  assert.equal(cut(sliver.slices, knife(90, 0), { x: -.9, y: 0 }), null);
  assert.ok(cut(sliver.slices, knife(90, 0), { x: .9, y: 0 }));
});

test('a rim drag cannot skip a thin slice but may cross the extended seam off the cake', () => {
  const { slices } = cut([whole], knife(0, -.8));
  const drag = (x, y) => {
    const start = { x, y };
    return cut(slices, through(start, { x: -x, y }), start);
  };
  assert.equal(drag(-1.01, 0), null);
  assert.ok(drag(1.01, 0));
  // The first cut ends at y = .6; above that only the larger piece is on the knife's path.
  assert.ok(drag(-1.01, .7));
});

test('a tap off the rim aligns the guide without choosing a slice to enter', () => {
  const party = new Party();
  party.place(knife(0, -.8));
  party.slice();
  const outside = { x: -1.01, y: 0 };
  party.point(outside, { x: 1, y: 0 }, true);
  assert.equal(party.slice(), false);
  const inside = { x: -.9, y: 0 };
  party.point(inside, inside, false);
  assert.equal(party.preview, null);
  party.point(outside, outside, false);
  assert.equal(party.cuts.length, 1);
  assert.ok(party.slice());
  assert.ok(party.cuts[1].seam.some(p => p.x > .99));
});

test('taps align, drags cut, arrow steps work with a reversed knife, undo restores the selection', () => {
  const party = new Party();
  const a = { x: -.4, y: .8 }, b = { x: -.4, y: -.8 };
  party.point(a, a, false);
  assert.equal(party.guide.offset, -.4);
  party.point(a, b, true);
  assert.equal(party.slice(), true);
  party.move(1, 0);
  assert.ok(Math.abs(party.guide.offset / party.guide.nx - .125) < 1e-8);
  const preview = party.preview;
  party.slice();
  assert.equal(party.slice(), false);
  party.undo();
  assert.equal(party.preview, preview);
  party.undo();
  assert.deepEqual(party.slices, [whole]);
  party.move(0, -1);
  assert.equal(Math.round(party.guide.degrees), 175);
});

test('berries move across the cuts, rally a different child and reach each plate exactly once', () => {
  const party = new Party();
  party.slice();
  party.slice();
  assert.deepEqual(party.plan.order, [1, 2, 0]);
  const firstAim = party.forecast();
  party.point({ x: .5, y: 0 }, { x: -.375, y: 0 }, true);
  assert.deepEqual(party.aim, { degrees: 180, power: 14 });
  const path = party.forecast();
  assert.notEqual(firstAim, path);
  assert.equal(party.berries, party.cake.berries);
  party.tilt();
  assert.equal(party.path, path);
  party.tick(.5);
  assert.ok(path.some(frame => frame.some(p => p.lift > 0)));
  assert.ok(path.every(frame => frame.every(p => Math.hypot(p.x, p.y) + p.radius <= 1 + 1e-8)));
  party.tilt();
  party.undo();
  assert.equal(party.path, path);
  party.tick(rollDuration);
  assert.deepEqual(party.plan.order, [2, 0, 1]);
  assert.equal(party.dealing, false);
  party.tick(serveStart);
  assert.equal(party.dealing, true);
  assert.equal(party.done, false);
  assert.deepEqual(party.plan.turns.map(t => [t.from, t.to, t.portion.size]), [[2, 0, 25], [0, 1, 31], [1, 2, 44]]);
  party.tick(finish);
  assert.equal(party.win, true);
  assert.equal(new Set(party.plan.pieces.flatMap(p => p.berries)).size, party.cake.berries.length);
  assert.equal(new Set(party.plan.pieces.flatMap(p => p.icing)).size, party.cake.icing.length);
});

test('half the cake ties half the berries even after polygon area summation', () => {
  const play = offset => {
    const party = new Party();
    party.place(knife(90, offset));
    party.slice();
    party.place(knife(90, .4));
    party.slice();
    party.aimAt(10, 18);
    party.tilt();
    party.tick(0, true);
    return party;
  };
  const half = play(0);
  assert.deepEqual(half.plan.order, [2, 1, 0]);
  assert.equal(half.win, true);
  // A slightly smaller piece also displays as 50%, but Leo wins outright.
  assert.deepEqual(play(-.0001).plan.order, [1, 2, 0]);
});

test('retry keeps cuts but restores fruit; the wrong tilt can spoil the same cake', () => {
  const party = new Party();
  party.slice();
  party.slice();
  party.tilt();
  party.tick(0, true);
  assert.equal(party.win, false);
  assert.equal(party.plan.turns.filter(t => t.grin).length, 2);
  party.resetGuide();
  assert.equal(party.tilting, true);
  assert.equal(party.berries, party.cake.berries);
  for (let i = 0; i < 4; i++) party.move(0, -1);
  party.tilt();
  party.tick(0, true);
  assert.equal(party.win, true);
});

test('all four birthdays are solvable with keyboard steps and insensitive to frame rate', () => {
  const plans = [[0, 0, 0, 4], [18, 0, 9, 0], [0, 8, 0, 4], [0, 16, 36, 4]];
  assert.equal(plans.length, cakes.length);
  plans.forEach(([spin, slide, direction, strength], i) => {
    const play = (step, still = false) => {
      const party = new Party(i);
      for (let n = 0; n < spin; n++) party.move(0, 1);
      assert.ok(party.slice());
      for (let n = 0; n < slide; n++) party.move(1, 0);
      assert.ok(party.slice());
      for (let n = 0; n < direction; n++) party.move(1, 0);
      for (let n = 0; n < strength; n++) party.move(0, -1);
      party.tilt();
      while (party.running) party.tick(step, still);
      assert.ok(party.win, party.cake.name);
      return party.plan;
    };
    assert.deepEqual(play(1 / 120), play(.167));
    assert.deepEqual(play(6), play(0, true));
  });
});
