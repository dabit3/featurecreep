import test from 'node:test';
import assert from 'node:assert/strict';
import { Evacuation, door, floors, waiting } from '../public/src/features/exit/evacuation.js';
import { AtriumAudio } from '../public/src/features/exit/audio.js';
import { layout, targetAt } from '../public/src/features/exit/fixtures.js';

function settle(game, fps = 60) {
  for (let i = 0; game.job && !game.result && i < 7 * fps; i++) game.step(1 / fps);
  assert.ok(!game.job || game.result, 'a single command finishes without another input');
}

function act(game, target) {
  game.activate(target);
  settle(game);
}

function fit(game, id) {
  const before = game.rungs.length;
  act(game, id);
  assert.equal(game.held, id);
  act(game, 'ladder');
  assert.equal(game.rungs.length, before + 1);
  assert.equal(game.held, null);
}

test('the crowd shifts at the snap, not on approach, fit or idle', () => {
  const effects = [];
  const game = new Evacuation(0, cue => effects.push(cue));
  assert.equal(game.x, door);
  const tiles = () => game.people.map(p => p.tile);
  game.step(60);
  act(game, 'door');
  act(game, 'ladder');
  assert.equal(game.canUndo, false);
  game.activate(0);
  game.step(.2);
  assert.ok(game.x < door);
  assert.deepEqual(tiles(), [1, 2, 3]);
  settle(game);
  assert.deepEqual(effects.slice(-2), ['take', 'steps']);
  assert.deepEqual(tiles(), [0, 1, 2]);
  act(game, 2);
  act(game, 'ladder');
  act(game, 0);
  assert.equal(game.canPush, true);
  assert.deepEqual(tiles(), [0, 1, 2]);
  act(game, 'ladder');
  assert.equal(game.right, true);
  game.step(3);
  assert.equal(game.safe, 1);
  act(game, 'door');
  assert.ok(!game.result);
  act(game, 2);
  assert.equal(game.right, false);
  assert.deepEqual(tiles(), [0, 0, 1]);
});

test('the first step is a switch, not an automatic rescue; undo restores every tile', () => {
  const game = new Evacuation();
  fit(game, 0);
  fit(game, 1);
  act(game, 2);
  assert.equal(game.result, 'blocked');
  assert.match(game.reason, /first step/);
  game.undo();
  assert.equal(game.result, null);
  assert.ok(game.available(2));
  assert.equal(game.held, null);
  assert.equal(game.onStrip.length, 2);
  act(game, 'ladder');
  game.step(3);
  assert.equal(game.safe, 2);
  game.undo();
  assert.ok(game.people.every(waiting));
  assert.deepEqual(game.people.map(p => p.tile), [-1, 0, 1]);
  assert.equal(game.pushes, 0);
  game.undo();
  assert.equal(game.held, 1);
  assert.equal(game.rungs.length, 1);
});

test('a long arrow can jump the landing even with timely pushes', () => {
  for (const i of [1, 2]) {
    const game = new Evacuation(i);
    act(game, game.floor.signs.findIndex(s => s.steps > game.floor.width));
    assert.equal(game.result, 'blocked');
    assert.match(game.reason, /shorter/);
    game.undo();
    assert.ok(!game.embarked);
    assert.deepEqual(game.people.map(p => p.tile), game.floor.people);
  }
});

test('retarget, buffer a slot on the run, cancel with movement and undo mid-run', () => {
  const game = new Evacuation();
  game.activate(0);
  game.step(.08);
  game.activate(1);
  game.activate('ladder');
  settle(game);
  assert.deepEqual(game.rungs, [1]);
  const x = game.x;
  game.activate(2);
  game.step(.1);
  game.undo();
  assert.equal(game.x, x);
  assert.ok(game.available(2));
  game.activate(2);
  game.step(.1);
  game.cancelApproach();
  game.step(.3, -1);
  assert.ok(game.x < x);
  game.step(1);
  assert.equal(game.held, null);
  assert.equal(game.walking, false);
});

test('a second tap during approach preserves the undo point and the buffered rung', () => {
  const game = new Evacuation();
  game.activate(0);
  game.step(.2);
  game.activate('ladder');
  game.activate(0);
  settle(game);
  assert.deepEqual(game.rungs, [0]);
  game.undo();
  assert.equal(game.held, 0);
  game.undo();
  assert.equal(game.x, door);
  assert.equal(game.embarked, false);
});

// Sign indexes in wall order. The bar is a deliberate push on the bottom step.
const routes = [[2, 0, '|', 1, '|'], [2, '|', 1, '|', 3, '|', 0, '|'],
  [2, '|', 4, 1, '|', 0, 3, '|']];
for (const [index, floor] of floors.entries()) {
  test(floor.name + ': the visitor climbs down, everyone leaves and the sign man goes last', () => {
    for (const fps of [15, 60, 120]) {
      const sounds = [];
      const game = new Evacuation(index, cue => sounds.push(cue));
      for (const target of routes[index]) {
        if (target === '|') act(game, 'ladder');
        else fit(game, target);
        assert.ok(!game.result);
      }
      assert.equal(game.pushes, floor.par);
      assert.ok(game.directed);
      assert.ok(game.visitor.leaveAt >= game.visitor.downAt);
      assert.ok(!game.visitor.safe);
      game.activate('door');
      game.step(.45);
      assert.ok(!game.result);
      settle(game, fps);
      assert.equal(game.result, 'clear');
      assert.equal(game.x, door);
      assert.equal(game.safe, game.total);
      assert.equal(sounds.filter(cue => cue === 'chime').length, game.total);
      assert.deepEqual(sounds.slice(-2), ['chime', 'clear']);
    }
  });
}

test('audio is opt-in, including when Web Audio is unavailable', () => {
  const audio = new AtriumAudio();
  for (const cue of ['take', 'place', 'chime', 'clear']) audio.play(cue, 1);
  assert.equal(audio.context, undefined);
  audio.toggle();
  assert.equal(audio.enabled, false);
});

test('all floor targets stay distinct on desktop, touch and compact screens', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [400, 400], [320, 568]]) {
    for (const index of floors.keys()) {
      const game = new Evacuation(index);
      const view = layout(w, h, game);
      const hit = (x, y) => targetAt(game, view, x, y);
      for (const [id, sign] of game.floor.signs.entries()) {
        for (const offset of [-16, 0, 16]) assert.equal(hit(sign.x * w + offset, view.wall), id);
      }
      for (const y of view.levels) assert.equal(hit(view.shaft, y), 'ladder');
      assert.equal(hit(view.exit, view.exitY), 'door');
      assert.equal(hit(view.exit, view.base), 'door');
      assert.ok(view.exitY + view.exitWidth * .213 < view.base - h * .028 - view.hero * 1.095);
      assert.equal(hit(w * .65, view.lane), null);
      assert.ok(view.stop > 0 && view.levels.at(-1) > view.balcony);
      act(game, game.floor.signs.findIndex(s => s.steps === 1));
      for (const offset of [-24, 24]) assert.equal(hit(view.shaft + offset, view.levels[0]), 'ladder');
      assert.equal(hit(view.stop + 1, view.lane), 'ladder');
      act(game, 'ladder');
      assert.equal(hit(view.stop + 1, view.lane), 'ladder');
      assert.equal(game.nearest(), 'ladder');
    }
  }
});

test('the nearest-action control can solve every floor using only walking and action', () => {
  for (const [index, route] of routes.entries()) {
    const game = new Evacuation(index);
    for (const command of route) {
      if (typeof command === 'number') {
        const delta = game.floor.signs[command].x - game.x;
        game.step(Math.abs(delta) / .39, Math.sign(delta));
        assert.equal(game.nearest(), command);
        act(game);
        assert.equal(game.held, command);
      }
      assert.equal(game.nearest(), 'ladder');
      act(game);
    }
    assert.equal(game.nearest(), 'door');
    act(game);
    assert.equal(game.result, 'clear');
  }
});
