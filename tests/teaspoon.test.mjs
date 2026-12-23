import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Breakfast, courses, along, nearest, bearing, step, turn, LADLE, radius, hem, width, height,
} from '../public/src/features/teaspoon/table.js';
import { actionFor, hitTest, keyId } from '../public/src/features/teaspoon/controls.js';

function wait(game, seconds = 3) {
  for (let i = 0; i < Math.round(seconds / step); i++) game.advance();
}

const recipes = [[0, 1], [3, 0, 2], [3, 4, 0, 1]];

for (const [course, plan] of courses.entries()) {
  test(plan.name + ': hand off gravity, brace on the star and roll into the bowl on par', () => {
    const sounds = [];
    const game = new Breakfast(course, sound => sounds.push(sound));
    wait(game);
    assert.deepEqual([game.ball.x, game.ball.y], plan.start);
    for (const index of recipes[course]) {
      game.toggle(index);
      wait(game);
      const active = nearest(game.pieces, plan.compass);
      assert.equal(game.lock, active.index);
      assert.ok(Math.abs(turn(game.angle - bearing(active, plan.compass))) < .001);
    }
    assert.equal(game.braced, true);
    assert.equal(game.departed, false);
    assert.ok(Math.hypot(game.ball.x - plan.star[0], game.ball.y - plan.star[1]) < .01);
    assert.ok(sounds.includes('tick'));
    if (course > 0) assert.ok(sounds.includes('bank'));
    game.toggle(LADLE);
    wait(game);
    assert.equal(game.phase, 'won');
    assert.equal(game.moves, plan.par);
    assert.equal(game.lock, LADLE);
    assert.ok(Math.hypot(game.ball.x - plan.bowl[0], game.ball.y - plan.bowl[1]) < 67);
    assert.equal(sounds.at(-1), 'plop');
    game.undo();
    assert.equal(game.phase, 'play');
    assert.equal(game.braced, true);
    assert.equal(game.departed, false);
    game.toggle(LADLE);
    wait(game);
    assert.equal(game.phase, 'won');
  });

  test(plan.name + ': touching either end of each utensil selects that utensil', () => {
    const { pieces } = new Breakfast(course);
    for (const p of pieces) {
      for (const distance of [8 - p.offset, p.length - 8 - p.offset]) {
        assert.equal(hitTest(pieces, ...along(p, distance), 48), p.index);
      }
    }
    assert.equal(hitTest(pieces, ...plan.compass, 48), -1);
  });

  test(plan.name + ': early ladle yanks gravity sideways; Undo restores the whole table', () => {
    const game = new Breakfast(course);
    game.toggle(0);
    wait(game, .38);
    const before = structuredClone({ pieces: game.pieces, ball: game.ball, angle: game.angle, lock: game.lock });
    game.move(LADLE, .16);
    game.toggle(2);
    wait(game);
    assert.equal(game.phase, 'spill');
    assert.equal(game.lock, LADLE);
    assert.ok(Math.abs(Math.sin(game.angle)) < .001);
    assert.equal(game.moves, 2);
    game.undo();
    assert.equal(game.phase, 'play');
    for (const key of Object.keys(before)) assert.deepEqual(game[key], before[key]);
    game.undo();
    assert.equal(game.moves, 0);
    assert.deepEqual([game.ball.x, game.ball.y], plan.start);
  });
}

test('the needle locks by spoon bowl distance, never by handle, knife, or fork', () => {
  const game = new Breakfast();
  const [x, y] = game.plan.compass;
  Object.assign(game.pieces[3], { x, y });
  Object.assign(game.pieces[4], { x, y });
  const spoon = game.pieces[0];
  assert.equal(game.lock, 2);
  spoon.x = x - 175;
  assert.equal(nearest(game.pieces, [x, y]).index, 2);
  spoon.x = x - 173;
  assert.equal(nearest(game.pieces, [x, y]).index, 0);
});

test('dragging switches the magnet mid-gesture and creates one undo, not one per event', () => {
  const game = new Breakfast();
  const gesture = {};
  game.move(0, .5, gesture);
  wait(game, .25);
  assert.equal(game.lock, 2);
  game.move(0, .9, gesture);
  wait(game, .12);
  assert.equal(game.lock, 0);
  assert.ok(game.angle > Math.PI / 2 && game.angle < Math.PI);
  assert.ok(game.ball.vx < 0);
  game.move(0, 1, gesture);
  wait(game, 1);
  assert.equal(game.history.length, 1);
  game.undo();
  assert.equal(game.pieces[0].position, 0);
  assert.equal(game.lock, 2);
  assert.equal(game.moves, 0);
});

test('acceleration follows the turning red needle, not the destination spoon', () => {
  const game = new Breakfast();
  game.toggle(0);
  wait(game, .21);
  Object.assign(game.ball, { x: 84, y: 209, vx: 0, vy: 0 });
  game.advance();
  assert.ok(game.angle < Math.PI && game.angle > Math.PI / 2);
  assert.ok(Math.abs(Math.atan2(game.ball.vy, game.ball.vx) - game.angle) < 1e-9);
});

test('a missing bank strands the berry at the jam jar until the player rewinds', () => {
  const game = new Breakfast(1);
  game.toggle(0);
  wait(game);
  game.toggle(2);
  wait(game);
  assert.equal(game.braced, false);
  assert.ok(game.ball.y < game.plan.jam[1]);
  game.undo();
  game.toggle(3);
  wait(game);
  game.toggle(2);
  wait(game);
  assert.equal(game.braced, true);
});

test('a moved fork releases the berry; sliding the knife first puts it in the return lane', () => {
  const game = new Breakfast(2);
  game.toggle(3);
  wait(game);
  assert.ok(Math.abs(game.ball.y - game.plan.start[1]) < 2);
  game.toggle(4);
  wait(game);
  assert.equal(game.ball.y, height - hem - radius);
  game.toggle(0);
  wait(game);
  assert.ok(game.ball.x < width - hem - radius);
  assert.ok(game.ball.x > 800);
});

test('logical keyboard actions pair releases by physical code across a shifted AZERTY digit', () => {
  const press = { key: '1', code: 'Digit1', shiftKey: true };
  assert.equal(actionFor(press), 0);
  assert.equal(keyId(press), keyId({ key: '&', code: 'Digit1' }));
  assert.deepEqual(actionFor({ key: 'W', code: 'KeyZ' }), actionFor({ key: 'ArrowUp' }));
  assert.equal(actionFor({ key: 'z', code: 'KeyW' }), 'undo');
  assert.equal(actionFor({ key: ' ' }), 'step');
  assert.equal(actionFor({ key: 'R', ctrlKey: true }), undefined);
});
