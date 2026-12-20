import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEVIN, GOLD, GRIP, HZ, QUARTER, SILL, awards, contact, grip,
  paths, preview, remaining, startMove, step, swap, turn,
} from '../public/src/features/movers/carry.js';
import { jobs, measuredStudio } from '../public/src/features/movers/plans.js';
import { artUrl, framing } from '../public/src/features/movers/scene.js';
import { advice } from '../public/src/features/movers/dispatch.js';
import { createSound } from '../public/src/features/movers/audio.js';

const stop = { x: 0, y: 0 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

function carry(m, axis, goal) {
  const sign = Math.sign(goal - m[axis]);
  const input = { ...stop, [axis]: sign };
  for (let i = 0; i < HZ * 6 && (goal - m[axis]) * sign > 0.172; i++) {
    step(m, input);
    if (m.phase === 'loaded') return;
  }
  for (let i = 0; i < 20; i++) step(m, stop);
  assert.ok(Math.abs(goal - m[axis]) < 0.025, `${axis}: ${m[axis]} vs ${goal}`);
}

function pivot(m, direction) {
  const start = grip(m, m.pin);
  const clear = preview(m, direction).clear;
  assert.ok(turn(m, direction));
  assert.equal(turn(m, -direction), false);
  assert.equal(swap(m), false);
  for (let i = 0; m.pivot && i < HZ * 2; i++) {
    step(m, { x: -1, y: 1 });
    const a = grip(m, m.pin), b = grip(m, -m.pin);
    near(a.x, start.x);
    near(a.y, start.y);
    near(Math.hypot(b.x - a.x, b.y - a.y), GRIP * 2);
    assert.equal(contact(m.walls, m.x, m.y, m.angle), null);
  }
  assert.equal(m.pivot, null);
  assert.equal(clear, !m.dings);
}

test('launch stays silent until the player enables sound', () => {
  const sound = createSound();
  sound.wake();
  sound.play('flight');
  assert.equal(sound.toggle(), true);
  assert.equal(sound.toggle(), false);
});

test('planning is free; a blocked pivot rewinds about the same brake and costs one ding', () => {
  const m = startMove(jobs[0]);
  for (let i = 0; i < 500; i++) step(m, stop);
  assert.ok(preview(m, 1).clear);
  assert.equal(remaining(m), m.plan.seconds);
  assert.equal(m.phase, 'ready');
  pivot(m, -1);
  assert.equal(m.dings, 1);
  near(m.x, m.plan.start[0]);
  near(m.y, m.plan.start[1]);
  near(m.angle, 0);
  assert.ok(swap(m));
  assert.equal(m.pin, GOLD);
});

test('turn signals match the sweep, update on brake swap and go away in motion', () => {
  const m = startMove(jobs[0]);
  const opening = paths(m);
  assert.equal(opening.left.clear, false);
  assert.equal(opening.right.clear, true);
  assert.equal(paths(m, opening), opening);
  assert.match(advice(m, false, opening), /Press E/);
  assert.match(advice(m, true, opening), /right pivot/);
  swap(m);
  const swapped = paths(m, opening);
  assert.notEqual(swapped, opening);
  assert.equal(swapped.right.clear, false);
  assert.equal(swapped.swapClear, true);
  assert.match(advice(m, true, swapped), /Swap/);
  step(m, { x: 1, y: 0 });
  assert.equal(paths(m, swapped), null);
  assert.equal(m.dings, 0);
});

test('both jambs check the whole couch, including fabric wider than the robots', () => {
  for (const job of jobs) {
    const { walls } = startMove(job);
    const { door, gap } = job;
    assert.equal(contact(walls, door, -SILL / 2, QUARTER), null);
    assert.equal(contact(walls, door, 0, 0).kind, 'jamb');
    for (const side of [-1, 1]) {
      const x = door + side * (gap / 2 - 0.43);
      assert.equal(contact(walls, x, GRIP, QUARTER), null);
      assert.equal(contact(walls, x, 0, QUARTER).kind, 'jamb');
      assert.equal(contact(walls, door + 1.2 * side, -2, QUARTER).kind, 'ship');
    }
  }
});

test('sideways momentum scraping a jamb costs the clean star even as Devin recenters', () => {
  const m = startMove(jobs[0]);
  pivot(m, 1);
  carry(m, 'x', 5.82);
  carry(m, 'y', 0.35);
  for (let i = 0; i < 18; i++) step(m, { x: 1, y: 0 });
  assert.equal(m.dings, 0);
  carry(m, 'y', -3);
  assert.equal(m.phase, 'loaded');
  assert.equal(m.impact?.kind, 'jamb');
  assert.equal(m.dings, 1);
  assert.equal(awards(m), 2);
});

test('Devin helps line up the couch on both sides of the Dogleg divider', () => {
  const m = startMove(jobs[2]);
  const hint = () => advice(m, true, paths(m));
  carry(m, 'x', 2.66);
  pivot(m, 1);
  carry(m, 'y', 3.62);
  carry(m, 'x', 1.8);
  assert.match(hint(), /top end/);
  swap(m);
  pivot(m, -1);
  carry(m, 'y', 2.56);
  assert.match(hint(), /Nudge up/);
  carry(m, 'y', 1.82);
  assert.match(hint(), /Nudge down/);
  carry(m, 'y', 2.18);
  assert.match(hint(), /Slide right/);
  carry(m, 'x', 7.68);
  assert.match(hint(), /Back up/);
  carry(m, 'y', 4.1);
  assert.match(hint(), /Swap/);
  swap(m);
  assert.match(hint(), /pivot up/);
});

test('the crew can reach every ship using only the drive and brake controls', () => {
  const routes = [
    [1, ['x', 5.82]],
    [['x', 6.64], ['y', 8.16], 1, ['y', 3.32], 'swap', 1, ['x', 3.56], 'swap', ['y', 0.89], 1],
    [['x', 2.66], 1, ['y', 3.62], ['x', 1.8], 'swap', -1, ['x', 7.68], ['y', 4.1], 'swap', 1],
  ];
  jobs.forEach((job, i) => {
    const m = startMove(job);
    assert.equal(m.pin, DEVIN);
    for (const action of routes[i]) {
      if (action === 'swap') assert.ok(swap(m));
      else if (Array.isArray(action)) carry(m, ...action);
      else pivot(m, action);
    }
    carry(m, 'y', -3);
    assert.equal(m.phase, 'loaded', job.name);
    assert.ok(m.y + GRIP + 0.33 <= -SILL);
    assert.equal(m.dings, 0);
    assert.equal(awards(m), 3);
    assert.equal(turn(m, 1), false);
    assert.equal(swap(m), false);
  });
});

test('the door test changes the physical opening and stays loadable down to 5 mm clearance', () => {
  for (const invalid of [NaN, 92, 93.1, 171]) assert.throws(() => measuredStudio(invalid), RangeError);
  for (const cm of [93, 94, 96, 120, 170]) {
    const m = startMove(measuredStudio(cm));
    const edge = m.plan.door + (cm - 92) / 200;
    assert.equal(contact(m.walls, edge, 0, QUARTER), null);
    assert.equal(contact(m.walls, edge + 0.001, 0, QUARTER).kind, 'jamb');
    pivot(m, 1);
    carry(m, 'x', 5.82);
    carry(m, 'y', -3);
    assert.equal(m.phase, 'loaded');
    assert.equal(m.dings, 0);
  }
  assert.equal(jobs[0].gap, 1.44);
});

test('dawn stops the move even partway through a turn', () => {
  const m = startMove(jobs[0]);
  step(m, { x: 1, y: 0 });
  while (m.ticks < m.plan.seconds * HZ - 10) step(m, stop);
  turn(m, 1);
  for (let i = 0; i < 20; i++) step(m, stop);
  assert.equal(m.phase, 'dawn');
  assert.equal(remaining(m), 0);
  assert.equal(awards(m), 0);
  assert.equal(turn(m, 1), false);
});

test('the first view shows the room and destination, then tracks the loaded crew', () => {
  for (const plan of jobs) {
    for (const [width, height] of [[320, 568], [390, 844], [812, 375], [768, 1024], [1440, 900]]) {
      const view = framing(plan, width, height, 0);
      assert.ok(view.x > 0 && view.x + plan.width * view.zoom < width);
      assert.ok(view.y - 2 * view.zoom > 0);
      assert.ok(view.y + plan.depth * view.zoom * 10 / Math.sqrt(136) < height - 42);
      const docked = framing(plan, width, height, 1);
      const door = docked.x + plan.door * docked.zoom;
      assert.ok(door - docked.zoom > 0 && door + docked.zoom < width);
      assert.ok(docked.y - 4.1 * docked.zoom > 0);
    }
  }
});

test('all room scans and animation sheets travel with the game module', async () => {
  for (const name of ['orbit', 'tunnel', 'hero', 'parcel', 'truck', 'crew', 'turns', ...jobs.map(j => j.art)]) {
    const file = new URL(artUrl(name));
    assert.equal(file.pathname, new URL('../public/src/features/movers/art/' + name + '.webp', import.meta.url).pathname);
    const data = await readFile(file);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});
