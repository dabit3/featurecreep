import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Catch, biteAt, castTime, danger, flipAt, splashAt, throwTime, tides } from '../public/src/features/reel/catch.js';
import { frame, perspective } from '../public/src/features/reel/camera.js';
import { artUrl, plates, shared, subjects } from '../public/src/features/reel/art.js';
import { Water } from '../public/src/features/reel/water.js';
import { Hud } from '../public/src/features/reel/hud.js';

function cast(tide) {
  const game = new Catch(tide);
  game.cast();
  game.step(castTime + .02);
  assert.equal(game.phase, 'reel');
  return game;
}

function land(tide, fps = 60) {
  const game = cast(tide);
  for (let i = 0; i < fps * 55 && game.phase === 'reel'; i++) {
    game.pull(!game.warning && game.tension < (game.pulling ? danger : .26));
    game.step(1 / fps);
    assert.ok(game.line <= tide.length && game.line >= 0);
  }
  assert.equal(game.phase, 'focus');
  return game;
}

test('loading another tide keeps the pier controls focusable but unavailable', () => {
  const button = () => ({ disabled: true, setAttribute(name, value) { this[name] = value; } });
  const hud = { cast: button(), arrows: [button(), button()], offline: {}, next: {}, retry: {}, home: {} };
  for (const busy of [false, true, false]) {
    Hud.prototype.load.call(hud, busy);
    for (const control of [hud.cast, ...hud.arrows]) {
      assert.equal(control.disabled, false);
      assert.equal(control['aria-disabled'], String(busy));
    }
  }
});

test('cast travels up, gets a bite and rolls the view before the fish can pull', () => {
  const game = new Catch();
  game.shoot();
  game.release();
  game.pull(true);
  assert.equal(game.phase, 'shore');
  game.cast();
  game.step(splashAt + .02);
  assert.deepEqual(game.events, ['cast', 'splash']);
  game.cast();
  game.step(biteAt - splashAt);
  assert.equal(game.events.at(-1), 'bite');
  assert.equal(perspective(game), 0);
  game.step((flipAt + castTime) / 2 - biteAt);
  assert.equal(game.events.at(-1), 'flip');
  assert.ok(Math.abs(perspective(game) - .5) < .025);
  game.pull(true);
  game.step(25);
  assert.equal(perspective(game), 1);
  assert.equal(game.elapsed, 0);
  assert.equal(game.line, game.tide.length);
});

test('a continuous pull snaps the line and no later action advances the failed cast', () => {
  for (const tide of tides) {
    const game = cast(tide);
    game.pull(true);
    game.step(8);
    assert.equal(game.phase, 'broken');
    assert.equal(game.tension, 1);
    assert.ok(game.events.indexOf('danger') < game.events.indexOf('broken'));
    assert.ok(game.events.includes('danger'));
    game.shoot();
    game.release();
    game.pull(true);
    game.step(8);
    assert.equal(game.phase, 'broken');
    assert.equal(game.pulling, false);
  }
});

test('let go to shed load, then watch the line run out if left slack', () => {
  const game = cast(tides[1]);
  game.pull(true);
  game.step(1.1);
  const { tension, power } = game;
  game.pull(false);
  game.step(.4);
  assert.ok(tension > game.tension && power > game.power);
  const line = game.line;
  game.step(1);
  assert.ok(line < game.line);
  game.step(20);
  assert.equal(game.line, game.tide.length);
});

test('a near snap stays hot until the needle returns to green', () => {
  const game = cast(tides[2]);
  game.pull(true);
  game.step(1.43);
  assert.ok(game.hot && game.tension >= danger);
  game.pull(false);
  game.step(.18);
  assert.ok(game.hot && game.tension < danger);
  game.step(.35);
  assert.ok(!game.hot && game.tension < .56);
  assert.equal(game.events.filter(event => event === 'danger').length, 1);
});

test('a kicked line pays out if held and gives a bonus if released', () => {
  function kick(pulling) {
    const game = cast();
    game.pull(true);
    while (!game.warning && game.phase === 'reel') game.step(.01);
    assert.ok(game.warning);
    game.pull(false);
    game.step(game.windup - .04);
    game.pull(pulling);
    game.step(.08);
    assert.equal(game.kicks, 1);
    assert.equal(game.phase, 'reel');
    return game;
  }
  const miss = kick(true);
  const dodge = kick(false);
  assert.equal(miss.dodged, 0);
  assert.equal(dodge.dodged, 1);
  assert.ok(miss.tension > dodge.tension + .4);
  assert.ok(miss.line > dodge.line + 2.9);
  assert.ok(miss.events.includes('yank') && dodge.events.includes('dodge'));
});

test('each tide is winnable on desktop and at low frame rates; a release needs a photo', () => {
  for (const tide of tides) {
    for (const fps of [20, 30, 60, 120]) {
      const game = land(tide, fps);
      assert.equal(game.dodged, tide.kicks.length);
      game.release();
      game.shoot();
      assert.equal(game.phase, 'focus');
      game.step(.61);
      assert.ok(game.centered);
      game.shoot();
      assert.equal(game.stars, 3);
      assert.ok(game.cm < 30);
      game.release();
      assert.equal(game.phase, 'photo');
      game.step(.55);
      game.release();
      assert.equal(game.phase, 'throw');
      game.step(throwTime + .02);
      assert.equal(perspective(game), 0);
      assert.equal(game.phase, 'released');
    }
  }
});

test('shutter timing affects the frozen photo score', () => {
  for (const [delay, stars] of [[.92, 2], [1.3, 1]]) {
    const game = land(tides[0]);
    game.step(delay);
    game.shoot();
    game.step(1);
    game.shoot();
    assert.equal(game.stars, stars);
  }
});

test('camera keeps both ends of the cast and the catch photo in frame', () => {
  for (const [w, h] of [[320, 568], [430, 935], [768, 1024], [1024, 768], [844, 390], [1920, 1080]]) {
    const { target, x, y, height, surface, lens } = frame(w, h);
    assert.ok(0 < target && target < x && x < w);
    assert.ok(0 < surface && surface < y - height);
    assert.ok(lens < w && lens / 2 < .458 * h);
  }
});

test('tide lighting and shared sprites resolve inside the same versioned module graph', async () => {
  for (const name of [...tides.flatMap(t => plates.map(p => p + t.sky)), ...shared, ...subjects,
    'brand', 'lettering', 'lure']) {
    const file = new URL(artUrl(name));
    assert.equal(file.pathname, new URL('../public/src/features/reel/art/' + name + '.webp', import.meta.url).pathname);
    const data = await readFile(file);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});

test('absent or software WebGL keeps the ocean on a separate 2D layer for prints', () => {
  for (const context of [null, {
    getExtension: () => null,
    getParameter: () => 'ANGLE (Google, Vulkan SwiftShader Device)',
  }]) {
    let draws = 0;
    const canvas = {
      cloneNode: () => ({ getContext: () => context }),
      getContext(type) {
        assert.equal(type, '2d');
        return { setTransform() {}, drawImage() { draws++; } };
      },
    };
    const water = new Water(canvas);
    water.draw({ getTransform: () => ({}) }, { width: 800, height: 600 }, 0, false, false);
    assert.equal(water.canvas, canvas);
    assert.ok(draws > 1);
  }
});
