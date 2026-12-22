import test from 'node:test';
import assert from 'node:assert/strict';
import { Crossing, districts } from '../public/src/features/crane/crossing.js';
import { Town } from '../public/src/features/crane/town.js';

function take(game, letter) {
  const tile = game.source.indexOf(letter);
  assert.notEqual(tile, -1);
  game.press(tile);
  game.advance(1.5);
  assert.equal(game.held, letter);
}

function drop(game) {
  game.steer(1);
  game.press();
  game.advance(1.6);
}

function reachPier(game) {
  assert.ok(game.canCross);
  game.cross();
  game.advance(2);
  assert.equal(game.hero, 1);
  assert.ok(!game.canCross);
}

test('the sign and the town change together when the jaws close, not on keydown', () => {
  const cues = [];
  const game = new Crossing(0, name => cues.push(name));
  assert.equal(game.right, 'OAT');
  game.advance(30);
  assert.equal(game.time, 0);
  reachPier(game);
  game.press();
  game.press(2);
  game.advance(0.39);
  assert.equal(game.extension, 1);
  assert.equal(game.missing, -1);
  assert.equal(game.grabs, 3);
  game.advance(0.02);
  assert.equal(game.held, 'B');
  assert.equal(game.missing, 0);
  assert.equal(game.grabs, 2);
  game.advance(0.5);
  game.steer(1);
  game.press();
  game.advance(game.duration + 0.35);
  assert.equal(game.right, 'OAT');
  game.advance(0.1);
  assert.equal(game.held, '');
  assert.equal(game.right, 'BOAT');
  assert.equal(game.grabs, 2);
  assert.ok(game.canCross);
  assert.equal(cues.filter(name => name === 'clack').length, 2);
  assert.ok(cues.includes('launch'));
});

test('stealing too soon is reversible, but committing the tile leaves the traveler stranded', () => {
  const game = new Crossing();
  take(game, 'B');
  game.cross();
  assert.equal(game.moving, false);
  assert.match(game.instruction, /Put the letter back/);
  game.press();
  game.advance(1);
  assert.equal(game.missing, -1);
  assert.ok(game.canCross);
  assert.equal(game.grabs, 2);
  take(game, 'B');
  drop(game);
  assert.equal(game.result, 'lost');
  assert.match(game.reason, /vanished before you crossed/);
});

test('it is safe to start lowering early only if the traveler reaches the pier before the latch', () => {
  for (const [delay, stranded] of [[1.3, true], [1.4, false]]) {
    const game = new Crossing();
    game.cross();
    game.advance(delay);
    game.press();
    game.advance(2);
    assert.equal(game.result, stranded ? 'lost' : '');
    if (stranded) assert.match(game.reason, /underfoot/);
    else assert.equal(game.hero, 1);
  }
});

test('a spent grab never returns, even after an invalid word ejects the tile', () => {
  const game = new Crossing();
  reachPier(game);
  for (let left = 2; left >= 0; left--) {
    take(game, 'G');
    drop(game);
    assert.equal(game.right, 'GOAT');
    assert.match(game.instruction, /goat won’t float/);
    assert.equal(game.grabs, left);
    assert.ok(!game.free && !game.canCross);
    game.advance(2);
    if (left) {
      assert.equal(game.missing, -1);
      assert.equal(game.right, 'OAT');
      assert.ok(game.free);
    }
  }
  assert.equal(game.result, 'lost');
  assert.match(game.reason, /GOAT.*No grabs left/);
  game.press();
  game.advance(2);
  assert.equal(game.grabs, 0);
});

test('putting back the last tile or reaching another canal with no grabs fails cleanly', () => {
  for (const makeRide of [false, true]) {
    const game = new Crossing(1);
    reachPier(game);
    for (let i = 0; i < 3; i++) {
      take(game, 'R');
      if (makeRide && i === 2) {
        drop(game);
        game.cross();
        game.advance(2);
      } else {
        game.press();
        game.advance(1);
      }
    }
    assert.equal(game.grabs, 0);
    assert.equal(game.result, 'lost');
    assert.match(game.reason, makeRide ? /Another canal/ : /put the letter back/);
  }
});

test('retargeting a moving claw cancels a queued grab without charging for it', () => {
  const game = new Crossing();
  game.press(4);
  game.advance(0.1);
  assert.ok(game.position > 0 && game.position < 4);
  game.steer(-1);
  game.advance(2);
  assert.equal(game.position, 3);
  assert.equal(game.grabs, 3);
  assert.equal(game.held, '');
});

test('all three districts chain rides across the canal and the last token can win', () => {
  const solutions = ['B', 'RP', 'BTR'];
  for (const [index, route] of districts.entries()) {
    const game = new Crossing(index);
    reachPier(game);
    for (const [leg, letter] of [...solutions[index]].entries()) {
      assert.equal(game.leg, leg);
      assert.equal(game.source, route.words[leg]);
      take(game, letter);
      drop(game);
      assert.equal(game.right, route.words[leg + 1]);
      assert.equal(game.result, '');
      game.cross();
      game.advance(3.2);
    }
    assert.equal(game.result, 'won');
    assert.equal(game.grabs, 2 - index);
    assert.equal(game.hero, 2);
    const elapsed = game.time;
    game.cross();
    game.advance(7);
    assert.equal(game.time, elapsed);
  }
});

const views = [[390, 500], [844, 248], [1440, 632]];

function layout(clientWidth, clientHeight) {
  const town = Object.assign(Object.create(Town.prototype), {
    canvas: { clientWidth, clientHeight }, sky: {}, ctx: { setTransform() {} },
  });
  town.layout();
  return town;
}

test('both signs use the rendered centers as tap targets on narrow and wide screens', () => {
  for (const [w, h] of views) {
    const town = layout(w, h);
    const game = new Crossing();
    for (let i = 0; i < 6; i++) assert.equal(town.hit(game, town.tileX(game, i), town.signY), i);
    assert.equal(town.hit(game, w * 0.085, h * 0.75), 'cross');
    reachPier(game);
    take(game, 'B');
    assert.equal(town.hit(game, town.tileX(game, 0), town.signY), 0);
    assert.equal(town.hit(game, town.tileX(game, game.slot), town.signY), game.slot);
    assert.equal(town.hit(game, town.signX(1), town.signY), game.slot);
  }
});

test('the traveler clears the lower marquee lip throughout each crossing', () => {
  for (const [w, h] of views) {
    const town = layout(w, h);
    const walker = {};
    town.art = { walker, bridge: { width: 1240 }, ramp: { width: 510, height: 290 } };
    let foot, hat;
    town.ctx = {
      save() {}, restore() {}, rotate() {}, beginPath() {}, ellipse() {}, fill() {}, fillRect() {},
      createLinearGradient() { return { addColorStop() {} }; },
      translate(x, y) { foot = y; },
      drawImage(image, sx, sy, sw, sh, x, y) { if (image === walker) hat = foot + y; },
    };
    for (const word of new Set(districts.flatMap(route => route.words))) {
      town.art[word.toLowerCase()] ??= { width: 1, height: 1 };
      for (let i = 1; i < 100; i++) {
        hat = undefined;
        town.crossing(word, 0, i / 100, true, i / 60, 0);
        assert.ok(hat > town.signY + 1.09 * town.size, word + ' at ' + i + '%');
      }
    }
  }
});
