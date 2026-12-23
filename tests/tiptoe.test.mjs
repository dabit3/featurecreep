import test from 'node:test';
import assert from 'node:assert/strict';
import {
  courses, firstHit, foot, pose, reach, sector, stride, suggestion, tip,
} from '../public/src/features/tiptoe/physics.js';
import { Pomander, secondsPerStep } from '../public/src/features/tiptoe/game.js';
import { keyBindings } from '../public/src/features/tiptoe/controls.js';
import { Diorama } from '../public/src/features/tiptoe/scene.js';

function* settings(count) {
  for (let code = 0; code < 3 ** count; code++) {
    yield Array.from({ length: count }, (_, i) => Math.floor(code / 3 ** i) % 3);
  }
}

const clean = [[1, 2, 1, 1, 0, 1], [1, 1, 2, 1, 0, 0], [0, 0, 2, 1, 2, 0]];

test('AZERTY and QWERTZ actions follow the key, releases follow the physical switch', () => {
  const keyboard = keyBindings();
  for (const [key, code, action] of [
    ['1', 'Digit1', 0], ['6', 'Digit6', 5], ['A', 'KeyQ', 'left'],
    ['w', 'KeyZ', 'longer'], ['z', 'KeyW', 'undo'], ['Z', 'KeyY', 'undo'],
    ['u', 'KeyU', 'undo'], [' ', 'Space', 'roll'], ['Enter', 'Enter', 'roll'],
  ]) {
    assert.equal(keyboard.press({ key, code }), action);
    assert.equal(keyboard.press({ key, code, repeat: true }), 'repeat');
    keyboard.release({ key: '&', code });
    assert.equal(keyboard.press({ key, code }), action);
    keyboard.release({ key });
  }
  assert.equal(keyboard.press({ key: 'y', code: 'KeyZ' }), null);
  assert.equal(keyboard.press({ key: 'ArrowDown' }), 'shorter');
  keyboard.release({ key: 'ArrowDown', code: 'ArrowDown' });
  assert.equal(keyboard.press({ key: 'Unidentified', code: 'ArrowDown' }), 'shorter');
  keyboard.clear();
  assert.equal(keyboard.press({ code: 'Digit3' }), 2);
});

test('each clove and its numbered tack resolve to the same radial drag handle', () => {
  for (const r of [26, 65, 105]) {
    const table = new Diorama({ getContext: () => null }, {});
    table.center = { x: 125, y: 100, angle: 0 };
    table.r = r;
    assert.equal(table.handle(125, 100, courses[0].start), null);
    for (const [length, distance] of reach.entries()) {
      const pins = Array(6).fill(length);
      const body = pose(pins, 0);
      pins.forEach((_, i) => {
        for (const radius of [.716, distance]) {
          const p = tip(body, i, radius);
          const handle = table.handle(125 + p.x * r, 100 + (body.y - p.y) * r, pins);
          assert.equal(handle.i, i);
          assert.ok(Math.abs(handle.ux * p.x + handle.uy * (body.y - p.y) - radius) < 1e-8);
        }
      });
    }
  }
});

test('dragging a still-rotated clove after a snag edits that clove along its visible axis', () => {
  const table = new Diorama({ getContext: () => null }, {});
  table.r = 90;
  for (const pins of [courses[0].start, [1, 2, 1, 1, 1, 1]]) {
    const body = pose(pins, firstHit(courses[0], pins).beat);
    for (const wobble of [0, -.07, .07]) {
      const angle = body.angle + wobble;
      table.center = { x: 350 + wobble * table.r, y: 220, angle };
      pins.forEach((pin, i) => {
        const p = tip({ ...body, angle }, i, reach[pin]);
        const dx = p.x - body.x, dy = body.y - p.y;
        const handle = table.handle(table.center.x + dx * table.r, table.center.y + dy * table.r, pins);
        assert.equal(handle.i, i);
        assert.ok(Math.abs(handle.ux * dx + handle.uy * dy - reach[pin]) < 1e-8);
      });
    }
  }
});

test('a foot always bears the weight; all nine transitions roll forward continuously', () => {
  for (const [a, b] of settings(2)) {
    const pins = [a, b, a, b, a, b];
    let previous;
    for (let frame = 0; frame <= 1200; frame++) {
      const beat = frame / 100;
      const body = pose(pins, beat);
      const ends = pins.map((pin, i) => tip(body, i, reach[pin]));
      assert.ok(body.y >= 1 && ends.every(p => p.y >= -1e-10));
      assert.ok(Math.abs(ends[foot(body.pivot)].y) < 1e-10);
      if (previous) {
        assert.ok(body.x > previous.x && body.x - previous.x < 0.02);
        assert.ok(Math.abs(body.y - previous.y) < 0.02);
      }
      if (Number.isInteger(beat)) {
        assert.equal(body.x, stride * beat);
        assert.equal(body.angle, sector * beat);
        assert.equal(body.y, reach[pins[foot(beat)]]);
      }
      previous = body;
    }
  }
});

test('a taller foot lifts the peel but can drive its opposite clove into the silver', () => {
  const table = courses[0];
  const pins = [...table.start];
  const first = firstHit(table, pins);
  assert.equal(first.obstacle.kind, 'crumb');
  assert.equal(first.caught, 1);
  pins[1] = 2;
  const second = firstHit(table, pins);
  assert.equal(second.obstacle.kind, 'ring');
  assert.equal(second.caught, 1);
  assert.equal(second.support, 4);
  assert.deepEqual(suggestion(table, pins), { index: 4, value: 0, hit: second });
  pins[4] = 0;
  assert.equal(firstHit(table, pins), null);
  pins[0] = pins[3] = 2;
  assert.ok(firstHit(table, pins).beat < 4.5, 'adjacent cloves can catch before the apex');
});

test('one medium clove must both clear gingerbread and fit under a ring one turn later', () => {
  const pins = [...clean[1]];
  pins[1] = 0;
  assert.equal(firstHit(courses[1], pins).obstacle.step, 2);
  pins[1] = 2;
  assert.equal(firstHit(courses[1], pins).obstacle.step, 8);
});

for (const [index, course] of courses.entries()) {
  test(course.name + ': all 729 rigs agree across frame rates and hints always converge', () => {
    const moves = new Map();
    let wins = 0;
    for (const pins of settings(6)) {
      const hit = firstHit(course, pins);
      const guide = suggestion(course, pins, hit);
      if (!hit) {
        wins++;
        assert.equal(guide, null);
      } else {
        const { index: i, value } = guide;
        assert.ok(i === hit.support || i === hit.caught);
        assert.ok(hit.obstacle.kind === 'crumb' ? value > pins[i] : value < pins[i]);
        const next = [...pins];
        next[i] = value;
        const retry = firstHit(course, next);
        assert.ok(!retry || retry.obstacle.step >= hit.obstacle.step, 'advice keeps earlier obstacles clear');
        moves.set(pins.join(''), next.join(''));
      }
      for (const dt of [1 / 60, 0.137]) {
        const game = new Pomander(index);
        game.pins = [...pins];
        game.roll();
        while (game.phase === 'rolling') game.advance(dt);
        assert.equal(game.phase, hit ? 'caught' : 'won');
        assert.equal(game.beat, hit?.beat ?? course.finish);
        assert.deepEqual(game.pins, pins);
      }
    }
    assert.equal(wins, [64, 4, 1][index]);
    assert.equal(firstHit(course, clean[index]), null);
    for (let key of moves.keys()) {
      for (let i = 0; i < 6 && moves.has(key); i++) key = moves.get(key);
      assert.ok(!moves.has(key), 'one hint per clove suffices');
    }
  });
}

test('snag, refit, stop, undo and retry keep changes isolated from the other tables', () => {
  const events = [];
  const game = new Pomander(0, (kind, step) => events.push([kind, step]));
  game.roll();
  game.advance(1);
  assert.equal(game.phase, 'caught');
  game.advance(1.1);
  assert.equal(game.phase, 'ready');
  assert.equal(game.selected, 1);
  assert.equal(game.guide.value, 2);
  game.adjust(1, 2);
  game.roll();
  game.advance(secondsPerStep);
  game.stop();
  assert.equal(game.beat, 0);
  assert.equal(game.hint().index, 4);
  game.adjust(4, 0);
  game.reset();
  assert.deepEqual(game.pins, courses[0].start);
  game.undo();
  assert.deepEqual(game.pins, clean[0]);
  events.length = 0;
  game.roll();
  game.advance(10);
  assert.equal(game.phase, 'won');
  assert.equal(game.rolls, 3);
  assert.deepEqual(events.filter(([type]) => type === 'step').map(([, n]) => n), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(events.at(-1)[0], 'saucer');
  assert.deepEqual(new Pomander(0).pins, [1, 1, 1, 1, 1, 1]);
});
