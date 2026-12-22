import test from 'node:test';
import assert from 'node:assert/strict';
import { Recital, pieces, step, target } from '../public/src/features/recital/recital.js';

function play(game, input, sound) {
  while (!game.result && game.time <= game.piece.duration + step) game.tick(input(game), sound);
  return game;
}

test('the three scores tighten both the beat and the final window', () => {
  assert.equal(pieces.length, 3);
  for (const [index, piece] of pieces.entries()) {
    const prior = pieces[index - 1];
    for (const { pitch, partner } of piece.notes.slice(0, -1)) {
      assert.ok(Number.isInteger(pitch));
      assert.ok(Number.isInteger(partner));
    }
    assert.equal(piece.notes.at(-2).register, 'trim');
    assert.equal(piece.notes.at(-1).register, 'chord');
    if (prior) {
      assert.ok(piece.notes[0].duration < prior.notes[0].duration);
      assert.ok(piece.tolerance < prior.tolerance);
      assert.ok(piece.notes.at(-2).duration < prior.notes.at(-2).duration);
    }
  }
});

test('following the score with a human reaction delay wins every recital without a jump', () => {
  for (const index of pieces.keys()) {
    const pending = [];
    let previous = 0, input = 0;
    const game = play(new Recital(index), ({ time, cue }) => {
      if (cue !== previous) pending.push({ when: time + .2, cue });
      previous = cue;
      if (pending.length && time >= pending[0].when) input = pending.shift().cue;
      return input;
    });
    assert.equal(game.result, 'win');
    assert.equal(game.jumps, 0);
    assert.equal(game.feet, 3);
    assert.equal(game.note.register, 'chord');
    assert.ok(game.aligned);
    const end = game.time;
    game.tick(-1);
    assert.equal(game.time, end);
  }
});

test('bass lifts the moon even with no haul; treble needs payout to keep contact', () => {
  const game = new Recital();
  const start = game.height;
  while (game.note.register === 'bass') game.tick(0);
  assert.ok(game.height > start);
  assert.equal(game.feet, 3);
  while (game.note.register === 'treble') game.tick(-1);
  assert.equal(game.feet, 3);
  assert.equal(game.jumps, 0);
});

test('a mistimed hold unloads the casters one by one, then the pianist knocks the moon down', () => {
  const game = new Recital();
  const contacts = new Set();
  let jumps = 0, thumps = 0;
  const sound = { jump() { jumps++; }, thump() { thumps++; } };
  while (!game.jump && !game.result) {
    contacts.add(game.feet);
    game.tick(1, sound);
  }
  const height = game.height;
  while (game.jump && !game.result) {
    contacts.add(game.feet);
    game.tick(1, sound);
  }
  assert.deepEqual([...contacts], [3, 2, 1, 0]);
  assert.equal(jumps, 1);
  assert.ok(thumps > 0);
  assert.ok(game.height < height);
  for (let i = 0; i < 60; i++) game.tick(-1, sound);
  assert.equal(game.feet, 3);
});

test('no idle or fixed hold can win, even after the pianist recovers', () => {
  for (const index of pieces.keys()) {
    for (const input of [0, 1, -1]) {
      const game = play(new Recital(index), () => input);
      assert.ok(['low', 'lifted', 'high'].includes(game.result));
    }
  }
});

test('only the final chord scores and requires both alignment and full ground contact', () => {
  for (const [offset, lift, jump, result] of [
    [8, 0, 0, 'win'], [8.01, 0, 0, 'high'], [-8.01, 0, 0, 'low'],
    [0, .025, 0, 'lifted'], [0, 0, .3, 'win'],
  ]) {
    const game = new Recital();
    game.cursor = game.piece.notes.length - 2;
    game.time = game.piece.duration - 2 * step;
    game.height = target + offset;
    game.lift = lift;
    game.jump = jump;
    game.tick(0);
    assert.equal(game.result, null);
    game.tick(0);
    assert.equal(game.result, result);
  }
});
