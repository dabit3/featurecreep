import test from 'node:test';
import assert from 'node:assert/strict';
import { Yard, bays, bodyHeight, point, rigs, socket, TRUSS } from '../public/src/features/battery/yard.js';
import { instructions, keyAction, keyId, pointerPlan } from '../public/src/features/battery/controls.js';

test('layout keys bind by label, release by physical location and ignore modified shortcuts', () => {
  const dvorak = { key: 'E', code: 'KeyD', shiftKey: true };
  const colemak = { key: 's', code: 'KeyD' };
  assert.equal(keyAction(dvorak), 'target');
  assert.equal(keyAction(colemak), undefined);
  assert.equal(keyAction({ key: 'd', code: 'KeyG' }), 'right');
  assert.equal(keyAction({ key: 'r', ctrlKey: true }), undefined);
  assert.equal(keyId({ key: 'A', code: 'KeyQ' }), keyId({ key: 'a', code: 'KeyQ' }));
  assert.equal(keyId({ key: '1', code: 'Digit1' }), keyId({ key: '&', code: 'Digit1' }));
  assert.equal(keyId({ key: 'D', code: 'Unidentified' }), keyId({ key: 'd' }));
});

function transfer(yard, bot) {
  assert.equal(yard.suggested, bot);
  const start = yard.actor;
  const path = yard.plan(null, socket(bot));
  assert.equal(path.target, bot);
  assert.ok(point(path, path.duration / 2).y > Math.max(path.start.y, path.end.y));
  assert.ok(yard.eject(path));
  assert.equal(yard.actor, null);
  assert.equal(yard.eject(path), false);
  const oldX = start.x;
  const events = yard.advance(.3, 1);
  assert.equal(start.x, oldX);
  assert.equal(bodyHeight(start), rigs[start.kind].folded);
  assert.ok(events.some(e => e.type === 'collapse'));
  assert.ok(yard.advance(1.1).some(e => e.type === 'catch'));
  assert.equal(yard.actor, bot);
  assert.equal(yard.flight, null);
}

function park(yard, rig) {
  transfer(yard, rig);
  yard.jump();
  assert.equal(yard.jumpBuffer, 0);
  assert.ok(yard.advance(2, 1).some(e => e.type === 'dock'));
  transfer(yard, yard.devin);
}

test('a misplaced loader stays where left, can be reclaimed and makes the high step reachable', () => {
  const yard = new Yard();
  transfer(yard, yard.loader);
  yard.advance(.3, 1);
  transfer(yard, yard.devin);
  assert.ok(!yard.docked(yard.loader));
  park(yard, yard.loader);
  for (const touch of [true, false]) {
    assert.match(instructions(yard, {}, touch)[0], /Climb the empty Loader/);
  }
  yard.advance(2, 1);
  assert.ok(yard.devin.blocked);
  yard.jump();
  yard.advance(1, 1);
  assert.equal(yard.devin.y, rigs.loader.folded);
  assert.match(instructions(yard, {}, false)[0], /Jump to the gate/);
  assert.ok(yard.devin.x < yard.bay.wall);
  yard.jump();
  yard.advance(2, 1);
  assert.equal(yard.result, 'clear');
});

test('a short crawler leaves a fatal gap; the docked truss is solid from end to end', () => {
  const yard = new Yard();
  yard.load(1);
  yard.advance(1, 1);
  yard.jump();
  yard.advance(3, 1);
  assert.equal(yard.result, 'lost');
  yard.retry();
  assert.equal(yard.retries, 1);
  assert.equal(yard.index, 1);
  park(yard, yard.crawler);
  assert.equal(yard.crawler.bridge, 1);
  assert.ok(yard.crawler.x + TRUSS > yard.bay.decks[1].left);
  yard.advance(2, 1);
  yard.jump();
  yard.advance(1.3, 1);
  assert.equal(yard.floor(yard.actor.x), -Infinity);
  assert.equal(yard.actor.y, rigs.crawler.folded);
  yard.advance(2, 1);
  assert.equal(yard.result, 'clear');
});

test('only a braced hull blocks the cutter, leaving clearance to walk but not jump under it', () => {
  const yard = new Yard();
  yard.load(2);
  yard.advance(2, 1);
  assert.match(yard.reason, /cutter/);
  yard.retry();
  park(yard, yard.shield);
  assert.ok(yard.covered);
  assert.equal(yard.beamBottom, rigs.shield.folded);
  assert.ok(!yard.inArc(yard.bay.beam, 0, rigs.devin.height));
  assert.ok(yard.inArc(yard.bay.beam, 1, rigs.devin.height + 1));
  yard.advance(3, 1);
  assert.ok(yard.actor.x > yard.bay.beam);
  yard.jump();
  yard.advance(2, 1);
  assert.equal(yard.result, 'clear');
});

test('relay: Devin can power a second obstruction from the first bridge without retracting it', () => {
  const yard = new Yard();
  yard.load(3);
  assert.deepEqual(yard.targets, [yard.crawler]);
  park(yard, yard.crawler);
  yard.advance(2, 1);
  yard.jump();
  yard.advance(1, 1);
  assert.deepEqual(yard.targets, [yard.crawler, yard.shield]);
  const hint = target => instructions(yard, { preview: yard.plan(target) }, false);
  assert.match(hint(yard.crawler)[0], /Crawler/);
  assert.match(hint(yard.crawler)[1], /retracts/);
  assert.match(hint(yard.shield)[0], /Bulwark/);
  park(yard, yard.shield);
  assert.equal(yard.crawler.bridge, 1);
  assert.equal(yard.actor.y, rigs.crawler.folded);
  yard.advance(3, 1);
  yard.jump();
  yard.advance(2, 1);
  assert.equal(yard.result, 'clear');
  assert.equal(yard.throws, 4);
});

test('the first green Bulwark position allows a drop from the longest relay bridge', () => {
  const yard = new Yard();
  yard.load(3);
  park(yard, yard.crawler);
  yard.advance(2, 1);
  yard.jump();
  yard.advance(1, 1);
  transfer(yard, yard.shield);
  yard.advance(.3, 1);
  yard.advance(.3);
  assert.ok(!yard.covered);
  for (let i = 0; i < 60 && !yard.covered; i++) yard.advance(1 / 120, 1);
  assert.ok(yard.covered);
  transfer(yard, yard.devin);
  yard.advance(3, 1);
  assert.ok(yard.devin.x > yard.bay.beam);
  assert.equal(yard.result, null);
});

test('reclaiming the bridge under Devin drops the empty shell and offers a retry', () => {
  const yard = new Yard();
  yard.load(3);
  park(yard, yard.crawler);
  yard.advance(2, 1);
  yard.jump();
  yard.advance(1, 1);
  assert.ok(yard.eject(yard.plan(yard.crawler)));
  yard.advance(3);
  assert.equal(yard.result, 'lost');
  assert.match(yard.reason, /bridge retracted/);
  yard.retry();
  assert.equal(yard.actor, yard.devin);
  assert.equal(yard.suggested, yard.crawler);
});

test('missed free throws discharge; retry restores the only cell, not another bot', () => {
  const yard = new Yard();
  const miss = yard.plan(null, { x: 6.8, y: .2 });
  assert.ok(!miss.locked);
  yard.eject(miss);
  yard.advance(2);
  assert.equal(yard.result, 'lost');
  assert.equal(yard.actor, null);
  yard.retry();
  assert.equal(yard.actor, yard.devin);
  assert.equal(yard.throws, 1);
  assert.ok(!yard.flight && !yard.result);
});

test('returning a drag to a foot, face or socket cancels without ejecting', () => {
  const yard = new Yard();
  for (const i of [0, 1, 2]) {
    yard.load(i);
    const target = yard.suggested;
    for (const bot of [yard.devin, target]) {
      if (bot === target) transfer(yard, target);
      const foot = { x: bot.x - rigs[bot.kind].foot * .72, y: bot.y + .1 };
      for (const point of [foot, socket(bot), { x: bot.x, y: bot.y + bodyHeight(bot) - .15 }]) {
        assert.equal(pointerPlan(yard, point), null);
      }
      assert.equal(pointerPlan(yard, socket(yard.suggested)).target, yard.suggested);
    }
  }
});

test('the last crossing needs the original airborne shell and its airborne battery to meet', () => {
  const yard = new Yard();
  yard.load(bays.length - 1);
  assert.equal(yard.plan(), null);
  yard.advance(2, 1);
  assert.ok(yard.latched);
  yard.eject(yard.plan());
  yard.advance(3);
  assert.equal(yard.result, 'lost');
  for (const pointer of [true, false]) {
    yard.retry();
    yard.advance(2, 1);
    if (!pointer) yard.charge = .5;
    const path = yard.plan(null, pointer ? yard.receiver : undefined);
    assert.ok(path.locked && path.self);
    yard.eject(path);
    yard.advance(.75);
    assert.equal(yard.actor, null);
    assert.equal(yard.devin.power, 0);
    assert.ok(yard.flight.y > yard.devin.y && yard.devin.y > 1);
    assert.equal(yard.floor(yard.devin.x), -Infinity);
    assert.ok(yard.advance(.75).some(e => e.type === 'win'));
    assert.equal(yard.devin.x, yard.bay.exit);
    assert.equal(yard.actor, yard.devin);
    assert.equal(yard.result, 'won');
  }
});
