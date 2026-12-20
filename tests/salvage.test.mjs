import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  Flight, sites, laws, parts, inventions, trace, boostWindows, advanceFrame, step, floor, launchX, ringY, drumY,
} from '../public/src/features/salvage/flight.js';
import { Logbook, countPlans } from '../public/src/features/salvage/logbook.js';
import { Scene, artUrl, layout } from '../public/src/features/salvage/scene.js';

function run(flight, fireAt = Infinity) {
  while (!flight.result) {
    if (flight.fired === null && flight.time >= fireAt) assert.ok(flight.fire());
    flight.tick();
  }
  return flight;
}

test('all nine combinations produce distinct machines with one use per flight', () => {
  assert.equal(new Set(inventions.flat()).size, parts.length * laws.length);
  for (const part of parts) for (const law of laws) {
    const f = new Flight(sites[0], part.id, law.id, 30);
    const { vx, vy } = f;
    assert.equal(f.fire(), true);
    assert.equal(f.fire(), false);
    if (part.id === 'fan') {
      const y = f.y;
      for (let i = 0; i < 119; i++) f.tick();
      assert.equal(f.y, y);
      for (let i = 0; i < 3; i++) f.tick();
      assert.ok(f.y > y);
    }
    if (part.id === 'toaster') assert.ok(f.vy < vy);
    if (part.id === 'kettle') assert.ok(f.vx > vx);
  }
});

test('iron changes gravity, rubber rebounds, and light pulls only near the ring', () => {
  const [iron, rubber, light] = laws.map(law => new Flight(sites[0], 'fan', law.id, 0));
  for (const f of [iron, rubber, light]) f.tick();
  assert.ok(iron.y < rubber.y);
  assert.equal(light.vx, rubber.vx);
  for (const f of [light, rubber]) {
    f.x = sites[0].ring[0] - 100;
    f.tick();
  }
  assert.ok(light.vx > rubber.vx && light.vy < rubber.vy);
  for (const f of [iron, rubber]) {
    f.y = floor;
    f.tick();
  }
  assert.equal(iron.result, 'down');
  assert.equal(rubber.bounces, 1);
  assert.ok(rubber.vy < 0 && rubber.y < floor);
});

test('the receiver needs a plan; a terminal flight cannot mutate or fire', () => {
  const f = run(new Flight({ ...sites[0], plans: [] }, 'toaster', 'float', 43));
  assert.equal(f.result, 'empty');
  const { x, y, time } = f;
  assert.equal(f.fire(), false);
  f.tick();
  assert.deepEqual([f.x, f.y, f.time], [x, y, time]);
});

test('moving drums and rings use the shot clock; waiting to launch is safe', () => {
  const s = sites.at(-1), drum = s.drums.at(-1);
  assert.equal(drumY(drum, 0), drum[1]);
  assert.equal(ringY(s, 0), s.ring[1]);
  assert.notEqual(ringY(s, 1), s.ring[1]);
  assert.notEqual(drumY(drum, 1), drum[1]);
  assert.equal(run(new Flight(sites[1], 'fan', 'rubber', 40)).result, 'drum');
});

test('every site has a reachable three-plan solution using already unlocked scrap', () => {
  const log = new Logbook();
  for (const [i, site] of sites.entries()) {
    const [p, l, angle] = site.hint;
    assert.ok((parts[p].unlock ?? 0) <= log.cleared);
    assert.ok((laws[l].unlock ?? 0) <= log.cleared);
    const args = [site, parts[p].id, laws[l].id, angle];
    const { samples, coast } = trace(...args);
    assert.equal(run(new Flight(...args)).result === 'lit', coast);
    let perfect = 0;
    for (const { fire, time } of samples) {
      if (time < .15) continue;
      const f = run(new Flight(...args), time);
      assert.equal(f.result === 'lit', fire, site.title + ' at ' + time);
      if (fire && f.plans === 7) perfect++;
    }
    assert.ok(perfect * 6 * step >= .25, site.title + ' has a usable timing window');
    log.deliver(i, inventions[p][l], 7);
    assert.equal(log.cleared, i + 1);
  }
  assert.equal(log.total, 18);
});

test('every green meter interval matches the live action tick for tick, including moving gears', () => {
  for (const site of sites) {
    const [p, l, angle] = site.hint;
    const f = new Flight(site, parts[p].id, laws[l].id, angle);
    const windows = boostWindows(f);
    assert.equal(f.time, 0);
    while (!f.result) {
      const green = windows.some(({ start, end }) => start <= f.time && f.time < end);
      assert.equal(green, f.canDeliverNow(), site.title + ' at ' + f.time);
      f.tick();
    }
  }
});

test('a one-tick boost window is playable even between slow frames', () => {
  for (const fps of [17, 30, 60, 120]) {
    const f = new Flight(sites[0], 'toaster', 'float', 25);
    let bank = 0;
    for (let n = 1; !f.result; n++) {
      const frame = advanceFrame(f, false, bank + .8 / fps, () => f.tick());
      bank = frame.bank;
      assert.ok(Math.abs(f.time + bank - n * .8 / fps) < 1e-10);
      if (frame.hot) {
        assert.equal(Math.round(f.time / step), 139);
        assert.ok(f.fire());
      }
    }
    assert.equal(f.result, 'lit', fps + ' fps');
  }
});

test('the live green signal predicts from the exact tick without moving the pod', () => {
  const f = new Flight(sites[0], 'kettle', 'rubber', 57);
  assert.equal(f.canDeliverNow(), false);
  for (let i = 0; i < 127; i++) f.tick();
  const before = { ...f };
  assert.equal(f.canDeliverNow(), true);
  assert.deepEqual({ ...f }, before);
  assert.ok(f.fire());
  assert.equal(f.canDeliverNow(), false);
  assert.equal(run(f).result, 'lit');
});

test('the logbook unions distinct plans, not repeated deliveries, between visits', () => {
  const log = new Logbook({ plans: [3], built: ['junk', inventions[0][0]] });
  assert.equal(log.total, 2);
  log.deliver(0, inventions[0][0], 1);
  assert.equal(log.total, 2);
  assert.equal(log.built.size, 1);
  log.deliver(0, inventions[1][1], 4);
  assert.equal(countPlans(log.plans[0]), 3);
  assert.equal(log.built.size, 2);
  assert.equal(log.cleared, 1);
});

test('a delivery from a stale tab keeps newer sites, plans and machines', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  try {
    const newer = Logbook.load(), older = Logbook.load();
    newer.deliver(0, inventions[0][0], 3);
    newer.deliver(1, inventions[1][0], 7);
    newer.save();
    older.deliver(0, inventions[1][1], 4);
    older.save();
    const saved = Logbook.load();
    assert.equal(saved.cleared, 2);
    assert.equal(saved.total, 6);
    assert.equal(saved.built.size, 3);
    assert.deepEqual(older, saved);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('the usable field fits between touch controls on narrow and wide screens', () => {
  for (const [w, h, top, bottom] of [[320, 568, 60, 336], [390, 844, 60, 610],
    [667, 240, 44, 138], [844, 390, 48, 270], [1600, 900, 90, 680]]) {
    const f = layout(w, h, top, bottom);
    const x = u => f.x + u * f.sx * f.scale;
    const y = v => f.y + v * f.sy * f.scale;
    assert.ok(x(launchX) > 100 * f.scale);
    assert.ok(f.y >= top - 1e-6 && y(floor) <= bottom);
    for (const s of sites) {
      assert.ok(x(s.ring[0]) + 87 * f.scale < w);
      assert.ok(y(s.start) + 208 * f.scale < bottom, 'launcher clears the instructions');
      assert.equal(Scene.prototype.aim.call({ frame: f }, x(launchX + 100), y(s.start - 100), s), 45);
    }
  }
});

test('Games lists only Astra builds and preserves legacy direct-only routes', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const games = [...html.matchAll(/data-game="([^"]+)"/g)].map(match => match[1]);
  assert.ok(games.includes('bureaucracy-boss'));
  assert.ok(games.includes('ocean-moon-rescue'));
  assert.ok(games.includes('ufo-driving-test'));
  assert.ok(games.includes('the-floor-has-a-return-policy'));
  for (const id of ['reel-in-devin', 'asteroid-fetch', 'time-loop-junkyard', '99-percent-runway', 'intergalactic-movers', 'five-seconds-behind', 'outrun-the-light', 'dont-wake-the-moon', 'salvage-planet', 'vampire-beach-wedding', 'fragile-mars-delivery',
    'rewind-the-room', 'gravity-day-job', 'night-shift']) assert.ok(games.includes(id));
  assert.ok(!games.includes('marsbound') && !games.includes('irl-spaces'));
});

test('the runtime sprite names resolve next to the versioned game module', async () => {
  const sprites = [
    'workshop', 'pod', 'plane', 'launcher', 'receiver', 'drum',
    ...sites.map(site => site.art), ...parts.map(part => part.id),
    ...[...parts, ...laws].map(item => 'scrap-' + item.id),
  ];
  for (const sprite of sprites) {
    const file = new URL(artUrl(sprite));
    assert.equal(file.pathname, new URL('../public/src/features/salvage/art/' + sprite + '.webp', import.meta.url).pathname);
    const data = await readFile(file);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});
