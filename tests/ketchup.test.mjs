import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, bestOf, distance, EXIT, newOrder, primed, strike, target } from '../public/src/features/ketchup/order.js';
import { boatX, geometry } from '../public/src/features/ketchup/view.js';
import { physicalKey, shortcut } from '../public/src/features/ketchup/controls.js';

function pour(s, offCenter = 0) {
  assert.equal(strike(s), 'tap');
  advance(s, .16);
  assert.equal(strike(s), 'glug');
  const dog = s.dogs[s.served];
  advance(s, dog.center + offCenter / dog.speed - s.time - .105);
  assert.equal(target(s), dog);
  assert.equal(strike(s), 'squirt');
}

test('two dry thumps build pressure; breaking yield moves a finite plug before landing', () => {
  const s = newOrder();
  advance(s, 30);
  assert.equal(s.time, 0);
  assert.equal(strike(s), 'tap');
  assert.equal(primed(s), false);
  assert.ok(s.structure < 1 && s.pressure > 0);
  const { pressure, structure } = s;
  advance(s, .4);
  assert.ok(s.structure > structure && s.pressure < pressure);
  assert.equal(strike(s), 'glug');
  assert.equal(s.jets.length, 0);
  assert.equal(primed(s), true);
  advance(s, 1);
  assert.equal(strike(s), 'squirt');
  advance(s, .08);
  assert.equal(s.served, 0);
  advance(s, .12);
  assert.equal(s.served, 1);
  const jet = s.jets[0];
  assert.ok(jet.structure < s.structure && jet.stress < jet.initial);
  assert.ok(s.dogs[0].ribbon > 0 && s.dogs[0].ribbon < 1);
  advance(s, .5);
  assert.equal(s.dogs[0].ribbon, 1);
  assert.equal(s.jets.length, 0);
});

test('a hard prime + light finish is safe, but overpressure or repeated blows cause a wave', () => {
  const s = newOrder();
  assert.equal(strike(s, true), 'glug');
  advance(s, 1);
  assert.equal(strike(s), 'squirt');
  advance(s, .6);
  assert.equal(s.served, 1);
  for (const pattern of [[true, true], [false, false, true], [false, false, false, false]]) {
    const next = newOrder();
    for (const hard of pattern) {
      strike(next, hard);
      advance(next, .07);
    }
    assert.equal(next.phase, 'wave');
    const final = structuredClone(next);
    strike(next);
    advance(next, 60);
    assert.deepEqual(next, final);
  }
});

test('one light smack just after contact is safe; a second pour on the same dog is not', () => {
  const s = newOrder();
  pour(s, -.3);
  advance(s, .11);
  assert.equal(strike(s), 'tap');
  advance(s, .43);
  assert.equal(strike(s), 'glug');
  assert.equal(strike(s), 'squirt');
  advance(s, .15);
  assert.equal(s.phase, 'double');
  assert.equal(s.served, 1);
  assert.equal(s.dogs[0].hits, 2);
});

test('counter spills can be recovered but a bare dog leaving ends the shift', () => {
  const s = newOrder();
  pour(s);
  advance(s, 1.34);
  strike(s, true);
  strike(s);
  advance(s, .6);
  assert.equal(s.spills, 1);
  assert.equal(s.streak, 0);
  assert.equal(s.score, 75);
  assert.equal(s.phase, 'playing');
  advance(s, 8);
  assert.equal(s.phase, 'missed');
  assert.ok(distance(s.dogs[1], s.time) >= EXIT);
  assert.equal(s.served, 1);
});

test('a perfect shift chains six ribbons and rings once, regardless of the shuffle or pace', () => {
  for (const rush of [false, true]) {
    for (const random of [0, .55, .999]) {
      const s = newOrder(rush, () => random);
      const sounds = [];
      for (let i = 0; i < 6; i++) {
        pour(s);
        advance(s, .7, name => sounds.push(name));
      }
      assert.equal(s.phase, 'won');
      assert.equal(s.score, 750);
      assert.ok(s.dogs.every(d => d.ribbon === 1 && d.hits === 1));
      assert.deepEqual(sounds, [...Array(6).fill('clean'), 'won']);
    }
  }
});

test('a later win preserves the best score and time from another tab or this session', () => {
  const first = { score: 710, time: 12.93 };
  const slower = { score: 382, time: 13.29 };
  assert.deepEqual(bestOf(undefined, first, slower), first);
  assert.deepEqual(bestOf(first, null, slower), first);
  const faster = { score: 450, time: 12.89 };
  assert.deepEqual(bestOf(slower, first, faster), { score: 710, time: 12.89 });
  assert.deepEqual(bestOf(first, faster, { score: 735, time: 13 }), { score: 735, time: 12.89 });
});

test('the opening boat fits and no two boats overlap at the counter on touch or desktop', () => {
  for (const [w, h] of [[390, 622], [844, 252], [400, 227], [1440, 657], [900, 790]]) {
    const view = geometry(w, h);
    for (const value of [0, .999]) {
      const s = newOrder(false, () => value);
      assert.ok(boatX(view, s.dogs[0], 0) > view.width / 2);
      for (let t = 0; t < 15; t += .02) {
        const centers = s.dogs.map(d => boatX(view, d, t))
          .filter(x => x > -view.width / 2 && x < w + view.width / 2);
        for (let i = 1; i < centers.length; i++) {
          assert.ok(centers[i - 1] - centers[i] >= view.width, w + 'px at ' + t);
        }
      }
    }
  }
});

test('shortcuts prefer the printed key, fall back to physical position and pair changed releases', () => {
  for (const key of [' ', 'Enter', 'Z', 'z']) assert.equal(shortcut({ key }), 'light');
  assert.equal(shortcut({ key: 'z', code: 'KeyX' }), 'light');
  assert.equal(shortcut({ key: 'X', code: 'KeyZ' }), 'hard');
  assert.equal(shortcut({ key: 'ч', code: 'KeyX' }), 'hard');
  assert.equal(shortcut({ code: 'NumpadEnter' }), 'light');
  assert.equal(physicalKey({ key: 'Z', code: 'KeyW' }), physicalKey({ key: 'w', code: 'KeyW' }));
  assert.equal(physicalKey({ key: 'X' }), physicalKey({ key: 'x' }));
});
