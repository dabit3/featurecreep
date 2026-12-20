import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, circuits, distance, tick } from '../public/src/features/outlet/circuit.js';
import { viewport } from '../public/src/features/outlet/scene.js';

function run(game, seconds, keys) {
  for (let i = 0; i < Math.round(seconds / tick); i++) game.step(keys);
}

function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
}

test('desktop and rotated touch maps round-trip each outlet and preserve arrow direction', () => {
  for (const [w, h] of [[1366, 640], [390, 640], [844, 286], [280, 390]]) {
    const view = viewport(w, h);
    for (const [i] of circuits.entries()) {
      const game = new Circuit(i);
      for (const p of [...game.worlds, ...game.moons, game.plug]) {
        const { x, y } = view.toField(p);
        assert.ok(Math.abs(x * view.scale) <= w / 2);
        assert.ok(Math.abs(y * view.scale) <= h / 2);
        close(distance(p, view.toWorld(x * view.scale + w / 2, y * view.scale + h / 2)), 0);
      }
      const a = view.toField(game.plug);
      game.step(view.direction(1, 0));
      const b = view.toField(game.plug);
      assert.ok(b.x > a.x);
      close(b.y, a.y);
      const earth = view.toField(game.home);
      game.tug(view.direction(22, -12));
      const source = view.toField(game.source);
      close(source.x - earth.x, 22);
      close(source.y - earth.y, -12);
    }
  }
});

test('all circuits can be wired with real orbits, without exhausting the spool', () => {
  const routes = [[1,2,3], [1,2,4,3], [1,2,3,4], [2,1,3,4,5], [2,1,3,5,4]];
  assert.equal(routes.length, circuits.length);
  for (const [index, route] of routes.entries()) {
    const game = new Circuit(index);
    run(game, 3);
    assert.equal(game.time, 0);
    for (const id of route) {
      game.aim(game.worlds[id]);
      for (let i = 0; i < 600 && !game.parked; i++) game.step();
      assert.equal(game.anchor, game.worlds[id]);
      run(game, .5);
      assert.ok(game.left >= 0);
    }
    assert.equal(game.phase, 'won');
    assert.equal(game.connected, game.worlds.length - 1);
    assert.equal(game.tension, 0);
    assert.equal(game.events.filter(event => event === 'won').length, 1);
    const time = game.time;
    run(game, 1);
    assert.equal(game.time, time);
  }
});

test('a tap on the ringed planet in Live wires skips the socket in its path', () => {
  const game = new Circuit(3);
  const ringed = game.worlds[4];
  game.aim({ x: ringed.x + 25, y: ringed.y });
  run(game, 2);
  assert.deepEqual(game.route, [game.home, ringed]);
});

test('keyboard steering can back out of a socket while a moon holds the lead', () => {
  const game = new Circuit(1);
  const socket = game.worlds[2];
  game.aim(socket);
  run(game, .75);
  assert.ok(game.snag);
  close(distance(game.plug, socket), 0);
  run(game, .2, { x: -1, y: 0 });
  assert.ok(game.plug.x < socket.x - socket.r * .55);
  assert.equal(game.connected, 0);
  assert.equal(game.phase, 'live');
});

test('the cord bends around a moon, blocks the socket and can be reeled clear', () => {
  const game = new Circuit();
  const moon = game.moons[0];
  moon.angle = Math.PI;
  moon.speed = 0;
  game.aim(game.worlds[2]);
  run(game, 1.5);
  assert.equal(game.snag, moon);
  assert.equal(game.connected, 0);
  assert.ok(game.lead.length > distance(game.anchor, game.plug) + 20);
  assert.ok(game.lead.nodes.every(p => distance(p, moon) > moon.r));
  assert.ok(game.tension > 0 && game.tension < 1);
  game.reel();
  run(game, 1);
  assert.equal(game.snag, null);
  assert.equal(game.tension, 0);
  assert.equal(game.left, game.limit);
  assert.equal(game.phase, 'live');
});

test('a moving moon drags the lead into a loop and disconnects Earth if ignored', () => {
  const game = new Circuit();
  for (const id of [1, 2]) {
    game.aim(game.worlds[id]);
    while (!game.parked && game.time < 2) game.step();
  }
  game.aim(game.worlds[3]);
  run(game, 4);
  assert.equal(game.reason, 'moon');
  assert.equal(game.phase, 'dark');
  assert.equal(game.connected, 2);
  assert.ok(game.events.indexOf('warning') > game.events.indexOf('snag'));
  assert.equal(game.events.at(-1), 'dark');
});

test('a bad route exhausts the cord; undo restores paid length before a retry', () => {
  const game = new Circuit();
  game.moons = [];
  game.aim(game.worlds[2]);
  run(game, 2);
  close(game.left, game.limit - distance(game.home, game.worlds[2]));
  game.reel();
  run(game, 1);
  assert.deepEqual(game.route, [game.home]);
  close(game.left, game.limit);
  for (const i of [2,1,3]) {
    game.aim(game.worlds[i]);
    run(game, 3);
  }
  assert.equal(game.reason, 'short');
  assert.equal(game.phase, 'dark');
  assert.equal(game.connected, 2);
});

test('a fast whip can yank out Earth even if the same gentle move is safe', () => {
  for (const fast of [true, false]) {
    const game = new Circuit();
    game.aim({ x: 995, y: 20 }, fast);
    run(game, 3);
    assert.ok(game.left > 0);
    assert.equal(game.phase, fast ? 'dark' : 'live');
    if (fast) assert.equal(game.reason, 'fast');
  }
});

test('accidentally pulling the live plug is distinct from touching it', () => {
  const game = new Circuit();
  game.tug({ x: 2, y: 4 });
  assert.equal(game.phase, 'live');
  game.tug({ x: 40, y: 60 });
  game.reel();
  game.aim(game.worlds[1]);
  run(game, 1);
  assert.equal(game.phase, 'dark');
  assert.equal(game.reason, 'pulled');
  assert.deepEqual(game.events, ['dark']);
});
