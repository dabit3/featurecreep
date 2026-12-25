import test from 'node:test';
import assert from 'node:assert/strict';
import { cycles, Dryer, radius, turn } from '../public/src/features/cling/dryer.js';
import { action, direction, physical } from '../public/src/features/cling/controls.js';

const dt = 1 / 120;
function machine(events = []) {
  const dryer = new Dryer(event => events.push(event), () => .5);
  dryer.start();
  return dryer;
}

function play(dryer, seconds, steer = 0) {
  for (let i = 0; i < Math.round(seconds / dt); i++) dryer.step(dt, steer);
}

test('the timer waits for input and each buzzer freezes play until retry', () => {
  const game = new Dryer();
  play(game, 1);
  assert.equal(game.remaining, 30);
  for (let i = 0; i < cycles.length; i++) {
    game.load(i);
    play(game, cycles[i].seconds, 1);
    assert.equal(game.phase, 'lost');
    assert.equal(game.remaining, 0);
    const before = structuredClone(game.sock);
    game.shake();
    play(game, .5);
    assert.deepEqual(game.sock, before);
  }
  game.reset();
  game.start();
  assert.equal(game.phase, 'playing');
  assert.equal(game.weight + game.pairs + game.time + game.score, 0);
});

test('a light sock rides the rotating wall, crosses the baffles and climbs faster', () => {
  const game = machine();
  game.pile = [];
  const angle = game.sock.angle;
  play(game, 1);
  assert.ok(Math.abs(turn(game.sock.angle - angle) - game.cycle.spin) < .05);
  let low = Infinity, high = 0;
  for (let i = 0; i < 150; i++) {
    game.step(dt, 1);
    const d = Math.hypot(game.sock.x, game.sock.y);
    low = Math.min(low, d);
    high = Math.max(high, d);
  }
  assert.ok(low < 225 && high > 252);
  const heavy = machine(), light = machine();
  light.pile = [];
  play(heavy, .75, 1);
  play(light, .75, 1);
  assert.ok(heavy.weight > 0);
  assert.ok(heavy.sock.speed < light.sock.speed);
});

test('load trails the player, slows ascent and pulls an overloaded sock off the wall', () => {
  const events = [], game = machine(events);
  play(game, 1.7, 1);
  assert.ok(game.attached.length >= 3);
  assert.equal(game.attached.reduce((n, p) => n + p.mass, 0), game.weight);
  assert.ok(game.attached.every(p => p.stuck && Math.hypot(p.x, p.y) < radius));
  for (let i = 0; i < 240 && game.sock.grip; i++) game.step(dt, 1);
  assert.ok(events.includes('slip'));
  assert.equal(game.sock.grip, false);
  assert.ok(game.weight >= 100);
});

test('shaking flings every piece off and breaks grip even with no load', () => {
  for (const time of [0, .55]) {
    const game = machine();
    play(game, time);
    const stuck = [...game.attached], { y } = game.sock;
    if (time) assert.ok(stuck.length);
    game.shake();
    assert.equal(game.weight, 0);
    assert.equal(game.sock.grip, false);
    assert.ok(stuck.every(p => !p.stuck && p.cool > 0 && Math.hypot(p.vx, p.vy) > 100));
    play(game, .3);
    assert.ok(game.sock.y > y + 60);
    assert.equal(game.attached.length, 0);
    play(game, .65);
    assert.ok(game.sock.grip);
  }
});

test('a real cover blocks a catch until a dive knocks it out of the way', () => {
  const events = [], game = machine(events);
  const cover = game.pile[0];
  game.pile = [cover];
  Object.assign(game.sock, { x: 0, y: 0 });
  Object.assign(game.mate, { x: 0, y: 60 });
  Object.assign(cover, { x: 0, y: 86 });
  game.contacts(dt);
  assert.ok(game.mate.buried);
  assert.equal(game.pairs, 0);
  game.shake();
  game.sock.y = 20;
  game.contacts(dt);
  assert.ok(events.includes('scatter'));
  assert.equal(game.pairs, 0);
  for (let i = 0; i < 24; i++) {
    cover.x += cover.vx * dt;
    if (game.phase === 'playing') game.contacts(dt);
  }
  assert.ok(events.includes('clear'));
  assert.equal(game.pairs, 1);
});

test('tapping the top then shaking has a forgiving opening and in-air steering still matters', () => {
  for (const timing of [.45, .75, 1, 1.15]) {
    const game = machine();
    game.aimAt(0, -250);
    play(game, timing);
    assert.ok(game.linedUp);
    game.shake();
    play(game, .9);
    assert.equal(game.pairs, 1);
  }
  const game = machine();
  game.aimAt(0, -250);
  play(game, .7);
  game.shake();
  game.aimAt(243, 0);
  play(game, .4);
  assert.ok(game.sock.x > 50);
});

test('only a midair catch earns the diving bonus, not a catch after landing', () => {
  const dive = machine(), landing = machine();
  dive.aimAt(0, -250);
  play(dive, .7);
  play(landing, 289 * dt, 1);
  for (const game of [dive, landing]) {
    game.shake();
    play(game, .8);
    assert.equal(game.pairs, 1);
    assert.ok(game.burst > 0);
    assert.equal(game.sock.grip, game === landing);
    const base = 1000 + Math.ceil(game.remaining * 50);
    assert.equal(game.score, base + (game === dive ? 250 : 0));
  }
});

test('rim taps and timed shakes can clear all three increasingly fast, heavy loads', () => {
  const events = [], game = machine(events);
  for (let i = 0; i < cycles.length; i++) {
    assert.equal(game.cycle, cycles[i]);
    assert.equal(game.pile.length, cycles[i].pieces);
    if (i) {
      assert.ok(Math.abs(game.cycle.spin) > Math.abs(cycles[i - 1].spin));
      assert.ok(game.pile.length > cycles[i - 1].pieces);
    }
    for (let step = 0; game.phase === 'playing' && step < 3600; step++) {
      const { sock, mate } = game;
      if (sock.grip && step % 72 === 0) game.aimAt(0, -radius);
      if (sock.grip && (game.weight >= 90 || (sock.y < -138 && Math.abs(sock.x - mate.x) < 40))) {
        game.shake();
      }
      game.step(dt);
    }
    assert.equal(game.phase, 'paired');
    assert.equal(game.pairs, i + 1);
    play(game, 1.21);
  }
  assert.ok(events.includes('buried') && events.includes('clear'));
  assert.equal(game.phase, 'won');
  assert.ok(game.score > 3000);
});

test('character bindings win over physical fallback and opposing keys release independently', () => {
  const held = new Map();
  const first = { key: 'A', code: 'KeyQ' };
  const second = { key: 'в', code: 'KeyD' };
  held.set(physical(first), action(first));
  held.set(physical(second), action(second));
  assert.equal(direction(held, {}), 0);
  held.delete(physical({ key: 'q', code: 'KeyQ' }));
  assert.equal(direction(held, {}), 1);
  assert.equal(action({ key: 's', code: 'KeyD' }), 'down');
  assert.equal(action({ key: 'Unidentified', code: 'Space' }), 'shake');
  assert.equal(action({ key: 'ArrowUp' }), 'up');
  assert.equal(action({ code: 'KeyW' }), 'up');
  assert.equal(action({ key: 'Spacebar' }), 'shake');
});
