import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act, advance, atRisk, centre, clock, destination, finished, position, present,
  roomOf, start, step, tag, threshold, visible,
} from '../public/src/features/ghost/estate.js';
import { actionFor, controls, keyId } from '../public/src/features/ghost/controls.js';

function until(s, seconds, dx, dy) {
  const end = Math.round(seconds / step);
  while (s.tick < end && !finished(s)) advance(s, dx, dy);
}

function tap(s, point) {
  act(s, 'tap', destination(s, point));
}

test('alternate layouts select by key, release by physical key and leave browser shortcuts alone', () => {
  for (const [key, action] of Object.entries({
    w: 'up', A: 'left', s: 'down', d: 'right', ArrowUp: 'up', ArrowRight: 'right',
    ' ': 'scare', E: 'scare', Shift: 'hide', q: 'hide', f: 'hide',
  })) assert.equal(actionFor({ key }), action);
  const down = { key: 'a', code: 'KeyQ' };
  assert.equal(actionFor(down), 'left');
  assert.equal(keyId(down), keyId({ key: 'q', code: 'KeyQ' }));
  assert.equal(keyId({ key: 'A' }), 'a');
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) assert.equal(actionFor({ key: 'r', [modifier]: true }), undefined);
  assert.equal(actionFor({ key: 'constructor' }), undefined);
});

test('tapping Shift hides on release, but asking for help or tabbing back never does', t => {
  const page = new EventTarget();
  page.querySelector = selector => selector === 'dialog[open]' ? null : page;
  page.querySelectorAll = () => [];
  globalThis.document = globalThis.window = page;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const actions = [];
  controls(page, action => actions.push(action), () => {});
  const send = (type, key, code) => page.dispatchEvent(Object.assign(new Event(type), { key, code }));
  for (const other of ['?', 'Tab']) {
    send('keydown', 'Shift', 'ShiftLeft');
    send('keydown', other);
    send('keyup', other);
    send('keyup', 'Shift', 'ShiftLeft');
  }
  send('keydown', 'Shift', 'ShiftRight');
  assert.deepEqual(actions, ['help']);
  send('keyup', 'Shift', 'ShiftRight');
  assert.deepEqual(actions, ['help', 'hide']);
});

test('the clock waits for input; a nearby scare starts the night and puts the ghost on film', () => {
  const s = start();
  advance(s);
  assert.equal(s.time, 0);
  assert.equal(clock(s.time), '9:00 PM');
  assert.equal(visible(s), false);
  act(s, 'scare');
  assert.equal(s.visibility, 63);
  assert.equal(s.scared, 1);
  assert.equal(present(s).length, 0);
  assert.equal(s.buyers[0].fledAt, 0);
  until(s, 2.5);
  assert.equal(s.buyers.length, 0);
  assert.equal(atRisk(s), true);
  until(s, 8);
  assert.equal(s.phase, 'caught');
  assert.deepEqual(s.photo, { time: 6, room: 2, caught: true });
  const lost = structuredClone(s);
  act(s, 'hide');
  advance(s);
  assert.deepEqual(s, lost);
});

test('a locked frame stays on the original room; phasing through a floor dodges it', () => {
  const s = start();
  act(s, 'scare');
  until(s, 3);
  assert.ok(atRisk(s));
  act(s, 'move');
  until(s, 3.5, 0, -1);
  assert.equal(roomOf(s.ghost), 1);
  assert.equal(s.camera.room, 2);
  assert.equal(atRisk(s), false);
  until(s, 6);
  assert.equal(s.phase, 'live');
  assert.deepEqual(s.photo, { time: 6, room: 2, caught: false });
  assert.ok(s.visibility > threshold);
});

test('the chair fades its occupant, sells, then carries them to the door unless they exit', () => {
  const s = start();
  act(s, 'scare');
  until(s, 2.8);
  assert.ok(atRisk(s));
  act(s, 'hide');
  assert.equal(s.ghost.inside, 'chair');
  assert.ok(s.visibility > threshold);
  assert.equal(atRisk(s), false);
  until(s, 4.8);
  assert.equal(s.visibility, 0);
  assert.equal(s.lots[0].state, 'inspecting');
  until(s, 6);
  assert.equal(s.lots[0].state, 'sold');
  assert.equal(s.photos, 1);
  until(s, 10);
  assert.equal(s.lots[0].state, 'moving');
  assert.equal(s.ghost.x, s.lots[0].x);
  const escape = structuredClone(s);
  act(escape, 'hide');
  until(escape, 13);
  assert.equal(escape.phase, 'live');
  assert.equal(escape.ghost.inside, null);
  assert.equal(escape.lots[0].state, 'gone');
  until(s, 13);
  assert.equal(s.phase, 'sold');
  assert.equal(s.ghost.x, position(0, false).x);
});

test('a visible ghost must hide to recharge before another scare', () => {
  const s = start();
  act(s, 'scare');
  until(s, 3);
  tap(s, { x: 724, y: 156 });
  until(s, 9);
  tap(s, centre(present(s)[0]));
  until(s, 14);
  assert.equal(s.visibility, 100);
  tap(s, { x: 815, y: 604 });
  until(s, 21);
  tap(s, centre(present(s)[0]));
  until(s, 22.5);
  assert.equal(s.scared, 2);
  assert.equal(present(s).length, 1);
  tap(s, tag(s.lots.find(l => l.id === 'clock')));
  until(s, 24);
  assert.equal(s.ghost.inside, 'clock');
  assert.ok(s.visibility < 80);
});

test('ignoring the first visitor loses to an offer, even with clean photos', () => {
  const s = start();
  act(s, 'move');
  until(s, 12);
  assert.equal(s.phase, 'offer');
  assert.equal(s.time, 11);
  assert.equal(s.photo.caught, false);
});

test('an offer at 11 PM retries the second showing, not the instant before losing', () => {
  const s = start();
  const armoire = s.lots.find(l => l.id === 'armoire');
  for (const time of [0, 8.5, 20.5, 25.5]) {
    until(s, time);
    tap(s, centre(present(s)[0]));
    until(s, time + 1.65);
    tap(s, tag(armoire));
  }
  until(s, 40);
  assert.equal(s.scared, 4);
  assert.equal(s.phase, 'offer');
  assert.equal(s.time, 40);
  assert.equal(s.wave, 1);
});

test('pointer targets alone can clear all three waves, but leaving the last buyer loses', () => {
  const s = start();
  tap(s, centre(present(s)[0]));
  const lot = id => tag(s.lots.find(l => l.id === id));
  const frames = [];
  for (const [second, target] of [
    [1.5, 'chair'], [9.9, 'buyer'], [11.8, 'mirror'], [16.65, [768, 170]],
    [19.25, 'clock'], [21, 'buyer'], [22.5, 'clock'], [24.6, [733, 175]],
    [26.3, 'buyer'], [28.2, 'sideboard'], [31.4, [466, 230]], [33.5, 'buyer'],
    [34.7, 'armoire'], [38.6, [184, 272]], [41, 'buyer'], [41.85, 'sideboard'],
    [45.4, 'buyer'], [47, 'armoire'], [49.8, 'buyer'], [51.05, 'armoire'],
    [53.45, 'buyer'], [54.9, 'armoire'],
  ]) {
    until(s, second);
    assert.equal(s.phase, 'live', 'at ' + second);
    assert.equal(s.wave, Math.floor(second / 20));
    if (s.camera) frames.push(s.camera.delay);
    const point = Array.isArray(target) ? { x: target[0], y: target[1] }
      : target === 'buyer' ? centre(present(s)[0]) : lot(target);
    tap(s, point);
  }
  until(s, 57.1);
  assert.equal(s.scared, 9);
  assert.equal(s.ghost.inside, 'armoire');
  const late = structuredClone(s);
  act(late, 'hide');
  until(late, 60);
  assert.equal(late.phase, 'late');
  tap(s, centre(present(s)[0]));
  until(s, 58.5);
  assert.equal(atRisk(s), true);
  tap(s, { x: 757, y: 569 });
  until(s, 60);
  assert.ok(frames[0] > frames.at(-1));
  assert.equal(s.phase, 'won');
  assert.equal(s.scared, 10);
  assert.equal(s.photos, 10);
  assert.equal(clock(s.time), '12:00 AM');
  assert.ok(s.lots.every(l => l.state === 'gone'));
});
