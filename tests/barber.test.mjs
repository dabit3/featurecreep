import test from 'node:test';
import assert from 'node:assert/strict';
import { animals, Shade } from '../public/src/features/barber/garden.js';
import { clockTime, morningLength, Morning, projection } from '../public/src/features/barber/morning.js';
import { activate, Steering, wireControls } from '../public/src/features/barber/controls.js';
import { Courtyard } from '../public/src/features/barber/paint.js';

function travel(game) {
  for (let i = 0; game.target && i < 400; i++) {
    game.tick(1 / 60);
    assert.ok(game.shade.contains(game.player), 'the barber always walks on supported shade');
  }
  assert.equal(game.target, null);
}

test('the morning starts with the first action, turns and contracts, then vanishes at noon', () => {
  const events = [];
  const game = new Morning(type => events.push(type));
  game.tick(60);
  assert.equal(clockTime(game.elapsed), '9:00');
  game.snip();
  game.tick(morningLength / 2);
  assert.equal(clockTime(game.elapsed), '10:30');
  assert.ok(projection(game.elapsed).length < projection(0).length);
  assert.ok(projection(game.elapsed).tilt < projection(0).tilt);
  game.tick(morningLength);
  assert.equal(clockTime(game.elapsed), '12:00');
  assert.deepEqual(projection(game.elapsed), { tilt: 0, length: 0 });
  game.undo();
  game.tick(1);
  assert.equal(game.phase, 'noon');
  assert.deepEqual(events, ['cut', 'bell']);
  game.restart();
  assert.equal(game.phase, 'ready');
  assert.equal(game.elapsed, 0);
  assert.equal(game.match, 0);
});

test('each hedge has a connected outline and removable branches outside it', () => {
  for (const animal of animals) {
    const intact = new Shade(animal, new Set());
    const final = new Shade(animal, new Set(animal.buds.map(b => b.id)));
    const start = animal.buds[0].stem;
    const walk = intact.routes(start);
    const trimmed = final.routes(start);
    for (const bud of animal.buds) {
      assert.ok(walk(bud));
      assert.ok(!final.contains(bud));
      if (bud.stem.id === undefined) assert.ok(trimmed(bud.stem));
    }
    assert.equal(intact.contains({ x: 9999, y: 99 }), false);
  }
});

test('cutting the bridge really separates the tip; undo restores the path but not the time', () => {
  for (let stage = 0; stage < animals.length; stage++) {
    const game = new Morning();
    game.load(stage);
    const [bridge, tip] = game.animal.buds;
    game.aim(bridge);
    travel(game);
    assert.equal(game.phase, 'stranded');
    assert.ok(game.shade.contains(tip));
    assert.equal(game.shade.contains(bridge), false);
    assert.equal(game.shade.routes(game.player)(tip), null);
    const elapsed = game.elapsed;
    assert.ok(elapsed > 0);
    game.undo();
    assert.equal(game.elapsed, elapsed);
    assert.equal(game.match, 0);
    assert.ok(game.shade.routes(game.player)(tip));
    assert.equal(game.phase, 'play');
  }
});

test('drag queue snips from the tip inward, ignoring repeated samples of the same bud', () => {
  const game = new Morning();
  const [bridge, tip] = game.animal.buds;
  for (const bud of [tip, tip, bridge, bridge]) game.aim(bud, true);
  travel(game);
  assert.deepEqual([...game.removed], [tip.id, bridge.id]);
  assert.equal(game.match, 25);
  game.undo();
  assert.equal(game.shade.contains(tip), false);
  assert.ok(game.shade.contains(bridge));
  assert.ok(game.tip(bridge));
  game.snip();
  travel(game);
  assert.equal(game.match, 25);
});

test('one fast swipe down the swan cuts the middle bud before the bridge', t => {
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  const listeners = {};
  const field = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    classList: { add() {}, remove() {} },
    focus() {}, setPointerCapture() {},
  };
  const game = new Morning();
  const court = Object.assign(Object.create(Courtyard.prototype), {
    base: { x: 500, y: 320 }, sun: projection(20), sx: 1, sy: .8, size: 27,
  });
  wireControls(field, game, court, { blocked: () => false });
  for (const pointerType of ['mouse', 'touch']) {
    game.load(1);
    function send(type, id) {
      const { x, y } = court.cast(game.animal.buds[id]);
      listeners[type]({ pointerType, pointerId: 1, isPrimary: true, button: 0,
        clientX: x, clientY: y, preventDefault() {} });
    }
    send('pointerdown', 2);
    if (pointerType === 'mouse') send('pointermove', 0);
    send('pointerup', 0);
    travel(game);
    assert.deepEqual([...game.removed], [2, 1, 0]);
    assert.equal(game.phase, 'play');
  }
});

test('neighboring shoots cannot silently replace a severed bridge', () => {
  for (const animal of animals) {
    for (const bud of animal.buds) {
      const child = animal.buds.find(b => b.stem === bud);
      if (!child) continue;
      const shade = new Shade(animal, new Set([bud.id]));
      assert.equal(shade.routes(animal.buds[0].stem)(child), null,
        animal.name + ' bridge ' + bud.id);
    }
  }
});

test('one continuous morning and one snip per bud suffice to shape all three animals', () => {
  const events = [];
  const game = new Morning(type => events.push(type));
  for (const animal of animals) {
    const entryTime = game.elapsed;
    assert.equal(game.animal, animal);
    assert.equal(game.match, 0);
    assert.equal(game.history.length, 0);
    for (let n = 0; n < animal.buds.length; n++) {
      const bud = game.hint();
      assert.ok(game.tip(bud));
      game.aim(bud);
      travel(game);
      assert.equal(game.shade.contains(bud), false);
      assert.equal(game.removed.size, n + 1);
    }
    assert.ok(game.elapsed > entryTime);
    assert.equal(game.match, 100);
    const endTime = game.elapsed;
    game.tick(2);
    assert.ok(game.elapsed >= endTime);
  }
  assert.equal(events.filter(e => e === 'cut').length, 32);
  assert.equal(events.filter(e => e === 'complete').length, 3);
  assert.equal(game.phase, 'won');
  assert.ok(game.elapsed < morningLength);
  game.tick(morningLength);
  assert.equal(game.phase, 'won');
});

test('walking off the edge warns first, then burns; retry preserves the morning and stage', () => {
  const events = [];
  const game = new Morning(type => events.push(type));
  game.load(1);
  game.tick(.24, -1, 0);
  assert.equal(events.at(-1), 'edge');
  assert.ok(game.shade.contains(game.player));
  game.tick(.4, -1, 0);
  assert.equal(game.phase, 'burned');
  assert.equal(events.at(-1), 'burn');
  const elapsed = game.elapsed;
  game.load(game.stage);
  assert.equal(game.stage, 1);
  assert.equal(game.elapsed, elapsed);
  game.walk({ x: -440, y: 2 });
  assert.equal(game.phase, 'burned');
});

test('movement follows the typed letter and releases on physical code after a layout change', () => {
  const steering = new Steering();
  assert.equal(steering.press({ code: 'KeyW', key: 'z' }), false);
  assert.ok(steering.press({ code: 'KeyQ', key: 'A' }));
  assert.ok(steering.press({ code: 'KeyZ', key: 'w' }));
  assert.deepEqual(steering.vector, [-1, -1]);
  steering.release({ code: 'KeyQ', key: 'q' });
  assert.deepEqual(steering.vector, [0, -1]);
  steering.clear();
  assert.deepEqual(steering.vector, [0, 0]);
});

test('the toolbar accepts only in-bounds touch releases and ignores their compatibility clicks', () => {
  const listeners = {};
  const button = {
    getBoundingClientRect: () => ({ left: 12, right: 52, top: 3, bottom: 31 }),
    addEventListener: (name, fn) => { listeners[name] = fn; },
  };
  const activations = [];
  activate(button, pointer => activations.push(pointer));
  const end = x => listeners.touchend({ preventDefault() {}, changedTouches: [{ clientX: x, clientY: 15 }] });
  end(52);
  end(30);
  listeners.click({ detail: 1 });
  listeners.click({ detail: 0 });
  button.disabled = true;
  end(30);
  assert.deepEqual(activations, [true, false]);
});
