import test from 'node:test';
import assert from 'node:assert/strict';
import { days, items, Pouch, quiver, tip } from '../public/src/features/pelican/pouch.js';
import { PierSounds } from '../public/src/features/pelican/sound.js';

function pick(game, id) {
  const item = game.lumps.find(l => l.id === id);
  game.move(item.x, item.y);
  game.press();
  assert.equal(game.held, item);
  return item;
}

test('the clue precedes the visible match; merely hovering cannot reveal or tickle', () => {
  const cues = [];
  const game = new Pouch(0, cue => cues.push(cue));
  game.advance(5);
  assert.equal(game.heat, 0);
  assert.equal(game.near.detail, 0);
  assert.deepEqual(cues, []);
  game.press();
  game.advance(.18);
  assert.deepEqual(cues, ['press', 'keys']);
  assert.equal(items.keys.clue, 'Jingle!');
  assert.ok(game.held.detail > 0 && !game.match);
  game.move(tip.x, tip.y);
  game.advance(.46);
  assert.equal(game.held.x, game.held.rest.x);
  game.advance(.14);
  assert.ok(game.match);
  assert.ok(game.held.x > game.held.rest.x);
  assert.deepEqual(cues, ['press', 'keys']);
  game.release();
  game.advance(1);
  assert.equal(game.heat, 0);
  assert.ok(game.near.known);
});

test('sweeping the empty pouch can pick up a decoy, but cannot return it', () => {
  const game = new Pouch();
  game.move(711, 370);
  game.press();
  assert.equal(game.held, null);
  const crab = game.lumps.find(l => l.id === 'crab');
  game.move(crab.x, crab.y);
  assert.equal(game.held, crab);
  game.move(tip.x, tip.y);
  game.advance(2);
  assert.ok(crab.known);
  assert.ok(!game.match);
  assert.equal(crab.x, crab.rest.x);
  assert.deepEqual(game.found, []);
  game.release();
  game.advance(1);
  assert.equal(game.lumps.length, 5);
});

test('a quivering bill suspends the nudge; release saves the partial push', () => {
  const cues = [];
  const game = new Pouch(0, cue => cues.push(cue));
  const lump = pick(game, 'shell');
  game.move(tip.x, tip.y);
  game.advance(2.4);
  assert.equal(game.warning, true);
  assert.ok(game.heat >= quiver && game.heat < 1);
  assert.ok(lump.x > lump.rest.x && lump.x < tip.x);
  const x = lump.x;
  game.advance(.35);
  assert.equal(lump.x, x);
  assert.equal(cues.filter(c => c === 'quiver').length, 1);
  game.release();
  game.advance(1.1);
  assert.equal(game.warning, false);
  assert.equal(lump.rest.x, x);
  assert.equal(game.heat, 0);
  game.press();
  game.move(tip.x, tip.y);
  game.advance(1.1);
  assert.deepEqual(game.found, ['shell']);
  assert.equal(game.ended, null);
  assert.equal(cues.at(-1), 'bell');
});

test('a long frame counts in full, spilling the tray as well as hidden objects', () => {
  const cues = [];
  const game = new Pouch(0, cue => cues.push(cue));
  pick(game, 'glasses');
  game.move(tip.x, tip.y);
  game.advance(2.4);
  assert.deepEqual(game.found, ['glasses']);
  pick(game, 'keys');
  game.advance(5);
  assert.deepEqual(cues.slice(-2), ['quiver', 'laugh']);
  assert.equal(game.ended, 'laugh');
  assert.equal(game.held, null);
  assert.deepEqual(game.found, []);
  assert.deepEqual(game.lumps, []);
  assert.deepEqual(game.spilled.sort(), days[0].contents.map(([id]) => id).sort());
  game.press();
  game.hop(-1);
  assert.equal(game.down, false);
});

test('Space resumes the same shell when it settles against another item', () => {
  const game = new Pouch();
  const shell = pick(game, 'shell');
  game.advance(.72);
  game.move(tip.x, shell.y);
  game.advance(1.57);
  assert.ok(game.warning);
  game.release();
  game.advance(1);
  assert.ok(Math.abs(shell.y - shell.rest.y) > 10);
  assert.deepEqual(game.aim, { x: shell.x, y: shell.y });
  game.press();
  assert.equal(game.held, shell);
  game.release();
  game.hop(1);
  assert.notEqual(game.near, shell);
});

test('the glove displaces nearby lumps, which spring back on retreat', () => {
  const game = new Pouch();
  const lump = game.near;
  game.move(lump.x + 42, lump.y);
  game.advance(.35);
  assert.ok(lump.x > lump.rest.x + 5);
  game.move(tip.x, tip.y);
  game.advance(2);
  assert.ok(Math.abs(lump.x - lump.rest.x) < .01);
});

test('each day adds a lump and a ticklish spot; freckles shorten the safe hold', () => {
  const all = new Set();
  for (let day = 0; day < days.length; day++) {
    const game = new Pouch(day);
    assert.equal(game.lumps.length, 5 + day);
    assert.equal(game.spots.length, day);
    game.photos.forEach(id => all.add(id));
  }
  assert.deepEqual(all, new Set(Object.keys(items)));
  const plain = new Pouch(1), freckled = new Pouch(1);
  pick(plain, 'shell');
  pick(freckled, 'duck');
  plain.advance(1.6);
  freckled.advance(1.6);
  assert.equal(plain.warning, false);
  assert.equal(freckled.warning, true);
});

test('all three boards can be cleared with short horizontal nudges, even shuffled', () => {
  for (let day = 0; day < days.length; day++) {
    for (const shuffle of [false, true]) {
      const game = new Pouch(day, undefined, shuffle);
      const visited = new Set();
      for (let i = 0; i < game.lumps.length; i++) {
        game.hop(1);
        visited.add(game.near.id);
      }
      assert.equal(visited.size, game.lumps.length);
      for (const id of game.photos) {
        for (let n = 0; n < 6 && !game.found.includes(id); n++) {
          const item = pick(game, id);
          game.move(tip.x, item.y);
          for (let i = 0; i < 90 && game.held && !game.warning; i++) game.advance(.05);
          game.release();
          game.advance(1);
          assert.notEqual(game.ended, 'laugh');
        }
        assert.ok(game.found.includes(id));
      }
      assert.equal(game.ended, 'won');
      assert.equal(game.lumps.length, 2 + day);
    }
  }
});

test('muted cue playback never initializes the audio graph', () => {
  const audio = new PierSounds();
  for (const cue of [...Object.keys(items), 'press', 'quiver', 'laugh', 'bell', 'won']) audio.play(cue);
  assert.equal(audio.enabled, false);
  assert.equal(audio.ctx, undefined);
});
