import test from 'node:test';
import assert from 'node:assert/strict';
import { Shuffle, clipStrength, columns, inBounds, kitchens, leapTime, rows } from '../public/src/features/fridge/shuffle.js';

const right = [1, 0], left = [-1, 0], up = [0, -1], down = [0, 1];
const solutions = [
  [[2, 1, up], [4, 1, right], [5, 0, left, down], [2, 3, up], [5, 4, up], [1, 5, up], [3, 5, up]],
  [[1, 1, up], [3, 2, up], [2, 3, up], [5, 2, left, left], [4, 3, left], [4, 4, up], [1, 5, up]],
  [[4, 1, up], [6, 0, left], [6, 1, left, left], [1, 2, right], [5, 3, up], [2, 3, left],
    [2, 4, up], [4, 3, left], [4, 4, up], [0, 4, right], [2, 5, up], [3, 5, up], [4, 5, up], [6, 4, left]],
];

for (const [index, kitchen] of kitchens.entries()) {
  test(kitchen.name + ': five clean rows can be assembled with slides alone', () => {
    const events = [];
    const game = new Shuffle(index, name => events.push(name));
    assert.equal(kitchen.layout.length, rows);
    assert.ok(kitchen.layout.every(row => row.length === columns));
    assert.deepEqual(game.magnets.map(m => m.letter).sort(), [...kitchen.words.join(''), 'X'].sort());
    assert.equal(game.checked.size, 0);
    game.advance(100);
    assert.equal(game.time, 0);
    for (const [x, y, ...path] of solutions[index]) {
      const m = game.at(x, y);
      for (const dir of path) {
        assert.equal(game.slide(m, ...dir), true);
        game.advance(0.24);
      }
    }
    assert.equal(game.phase, 'won');
    assert.equal(events.filter(name => name === 'check').length, 5);
    assert.equal(events.at(-1), 'won');
    assert.equal(game.magnets.filter(m => !m.word).length, 1);
    game.advance(100);
    assert.equal(game.slide(game.bait, ...left), false);
    assert.equal(game.hearts, clipStrength);
  });
}

test('a shove transfers energy down the line and a wall stops the whole line', () => {
  const game = new Shuffle();
  const m = game.at(3, 1), l = game.at(4, 1), k = game.at(5, 1);
  assert.equal(game.slide(m, ...right), true);
  assert.deepEqual([m.x, l.x, k.x], [4, 5, 6]);
  assert.ok(m.wobble > l.wobble && l.wobble > k.wobble && k.wobble > 0);
  assert.equal(game.slide(m, ...right), false);
  assert.deepEqual([m.x, l.x, k.x], [4, 5, 6]);
  game.advance(5);
  assert.equal(game.target, null);
  const dinner = new Shuffle(1);
  assert.equal(dinner.slide(dinner.at(2, 0), ...right), false);
  assert.equal(dinner.at(2, 0).letter, 'S');
});

test('a locked word shoves as one body, can be packed, and never scores twice', () => {
  const game = new Shuffle();
  game.slide(game.at(2, 1), ...up);
  assert.equal(game.checked.size, 1);
  game.slide(game.at(1, 0), ...down);
  assert.deepEqual([1, 2, 3].map(x => game.at(x, 1).word), ['JAM', 'JAM', 'JAM']);
  assert.equal(game.at(3, 2).letter, 'M');
  assert.equal(game.pack('MILK'), false);
  assert.equal(game.pack('JAM'), true);
  assert.equal(game.pack('JAM'), false);
  assert.ok(game.checked.has('JAM'));
  assert.equal(game.at(2, 1), undefined);
});

test('fast motion outweighs a later gentle slide; the spare can steal attention until takeoff', () => {
  const game = new Shuffle();
  game.jiggle(game.bait);
  game.advance(8);
  const j = game.at(1, 0);
  game.slide(j, ...left, 0.9);
  game.slide(game.at(5, 0), ...right, 0.16);
  assert.equal(game.target, j);
  game.slide(game.bait, ...left, 1);
  assert.equal(game.target, game.bait);
  game.advance(1 - leapTime + 0.01);
  assert.equal(game.leap.target, game.bait);
  game.jiggle(j);
  assert.equal(game.target, game.bait);
  game.advance(leapTime);
  assert.ok(game.bait.y < 5);
  assert.equal(game.hearts, 3);
});

test('a top-row pounce hits the list and a low shove can launch a different letter into it', () => {
  for (const direct of [true, false]) {
    let result;
    const game = new Shuffle(0, (name, info) => { if (name === 'strike') result = info; });
    game.jiggle(game.bait);
    game.advance(8.45);
    const m = direct ? game.at(1, 0) : game.at(5, 1);
    game.jiggle(m);
    game.advance(0.6);
    assert.equal(result.target, m);
    assert.equal(result.hit, true);
    assert.equal(result.slam.letter, direct ? 'J' : 'I');
    assert.equal(game.hearts, 2);
  }
});

test('a bored cat knocks off the paper in three swipes, even across a long frame', () => {
  const game = new Shuffle();
  game.jiggle(game.bait);
  game.advance(9);
  assert.equal(game.hearts, 2);
  game.advance(30);
  assert.equal(game.phase, 'lost');
  assert.equal(game.hearts, 0);
  assert.equal(game.time, 27);
  game.jiggle(game.bait);
  assert.equal(game.phase, 'lost');
  assert.equal(new Shuffle().hearts, 3);
});

test('repeated drags and pounces conserve unique, in-bounds magnets and rigid words', () => {
  let seed = 17;
  const pick = array => array[(seed = seed * 16807 % 2147483647) % array.length];
  for (const [i, kitchen] of kitchens.entries()) {
    const game = new Shuffle(i);
    for (const [x, y, ...path] of solutions[i].slice(0, 3)) {
      const m = game.at(x, y);
      for (const dir of path) game.slide(m, ...dir);
    }
    for (let step = 0; step < 1800 && !game.finished; step++) {
      game.slide(pick(game.magnets), ...pick([right, left, down, up]));
      game.advance(0.07);
      const occupied = new Set();
      for (const m of game.magnets) {
        assert.ok(inBounds(m.x, m.y) && !game.fixed(m.x, m.y));
        occupied.add(m.y * columns + m.x);
      }
      assert.equal(occupied.size, kitchen.words.join('').length + 1);
      for (const word of game.checked) {
        const members = game.magnets.filter(m => m.word === word).sort((a, b) => a.x - b.x);
        assert.equal(members.map(m => m.letter).join(''), word);
        assert.ok(members.every((m, j) => m.x === members[0].x + j && m.y === members[0].y));
      }
    }
  }
});
