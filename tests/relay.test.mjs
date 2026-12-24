import test from 'node:test';
import assert from 'node:assert/strict';
import { activate, controls } from '../public/src/features/relay/controls.js';
import { Flight, earth, insertion, missions, polar, radii, speed, trace, wrap } from '../public/src/features/relay/flight.js';
import { camera } from '../public/src/features/relay/scope.js';

function aim(flight, phase, track = 1) {
  const { x, y } = polar(phase, radii[track]);
  flight.aim(x, y);
}

test('all landers stay behind the lunar limb throughout their oxygen window', () => {
  for (const [index, mission] of missions.entries()) {
    const flight = new Flight(index);
    flight.advance(100);
    assert.equal(flight.time, 0, 'the first launch starts the clock');
    const start = flight.lander;
    flight.launch();
    for (let i = 0; i < mission.seconds; i++) {
      const ray = trace(earth, flight.lander, Infinity);
      assert.equal(ray.reason, 'Horizon');
      const contact = key => earth[key] + (flight.lander[key] - earth[key]) * ray.fraction;
      assert.ok(Math.abs(Math.hypot(contact('x'), contact('y')) - 1) < 1e-8);
      flight.advance(1);
    }
    assert.notDeepEqual(flight.lander, start);
    assert.equal(flight.state, 'lost');
    assert.equal(flight.remaining, 0);
    assert.equal(flight.launch(), false);
    assert.equal(flight.undo(), false);
  }
});

test('the scope distinguishes an occultation, a tangent and a finite range cutoff', () => {
  const from = { x: -2, y: 1 };
  const to = { x: 2, y: 1 };
  assert.equal(trace(from, to, 4).reason, null);
  assert.equal(trace(from, { x: 2, y: .99 }, 5).reason, 'Horizon');
  assert.deepEqual(trace(from, to, 3), { from, to, reason: 'Range', fraction: .75 });
  assert.equal(trace(from, from, 1).reason, null);
  assert.equal(trace(earth, polar(0, radii[0]), 3).reason, null);
});

test('a near-limb shot stops at whichever comes first: range or Moon', () => {
  const to = polar(102, radii[1]);
  const length = Math.hypot(earth.x - to.x, earth.y - to.y);
  const limited = trace(earth, to, missions[1].uplink);
  const longer = trace(earth, to, missions[0].uplink);
  assert.equal(limited.reason, 'Range');
  assert.equal(limited.fraction, missions[1].uplink / length);
  assert.equal(longer.reason, 'Horizon');
  assert.ok(longer.fraction > limited.fraction);
  assert.ok(longer.fraction * length < missions[0].uplink);
});

test('desktop and rotated touch camera round-trip each altitude and phase', () => {
  const flight = new Flight();
  for (const [width, height] of [[900, 580], [368, 410], [585, 232], [378, 200]]) {
    const view = camera(width, height);
    for (const [track, radius] of radii.entries()) {
      for (let phase = 0; phase < 360; phase += 15) {
        const { x, y } = view.screen(polar(phase, radius));
        assert.ok(x > 0 && x < width && y > 0 && y < height);
        const world = view.world(x, y);
        flight.aim(world.x, world.y);
        assert.equal(flight.track, track);
        assert.equal(wrap(Math.round(flight.phase)), phase);
      }
    }
  }
});

test('the fourth mint arc predicts both adjacent hops after the burn, on every ring', () => {
  for (const index of missions.keys()) {
    const flight = new Flight(index);
    for (let i = 0; i < 3; i++) {
      flight.hint();
      flight.launch();
      flight.advance(.5);
    }
    for (const track of radii.keys()) {
      for (let phase = 0; phase < 360; phase++) {
        aim(flight, phase, track);
        const { arc, reason, downlink } = flight.preview();
        const inside = !!arc && Math.abs(wrap(phase - arc.phase + 180) - 180) <= arc.half;
        assert.equal(inside, !reason && !downlink.reason);
      }
    }
  }
});

test('all three missions have deterministic hand-flown and hinted launch windows', () => {
  const schedules = [[23, 67, 111, 155], [337, 291, 245, 199], [16, 62, 108, 154]];
  for (const [index, phases] of schedules.entries()) {
    for (const interval of [0, .9, 1.5]) {
      const flight = new Flight(index);
      for (const [i, phase] of phases.entries()) {
        if (i) flight.advance(interval);
        if (interval === .9) flight.hint();
        else aim(flight, phase, index === 2 ? 0 : 1);
        assert.equal(flight.launch(), true);
      }
      assert.equal(flight.launch(), false);
      flight.advance(insertion - .01);
      assert.ok(flight.links().length < 4);
      assert.equal(flight.hold, 0);
      flight.advance(flight.mission.hold);
      assert.equal(flight.state, 'active');
      assert.equal(flight.links().length, 5);
      flight.advance(.02);
      assert.equal(flight.state, 'won');
      assert.equal(flight.hold, flight.mission.hold);
      assert.equal(flight.undo(), false);
    }
  }
});

test('altitude affects drift, and a missed downlink can swing into a rescue', () => {
  const flight = new Flight();
  assert.ok(speed(flight.mission, 0) > speed(flight.mission, 1));
  assert.ok(speed(flight.mission, 1) > speed(flight.mission, 2));
  for (const phase of [23, 67, 111, 135]) {
    aim(flight, phase);
    flight.launch();
    flight.advance(.9);
  }
  assert.equal(flight.links()[4].reason, 'Range');
  assert.ok(flight.nextLock > flight.time);
  flight.advance(flight.nextLock - flight.time);
  assert.ok(flight.links().every(link => !link.reason));
  flight.advance(flight.mission.hold);
  assert.equal(flight.state, 'won');
});

test('an interrupted handshake resets; recall restores phase but never oxygen', () => {
  const flight = new Flight();
  for (const phase of [57, 90, 120, 155]) {
    aim(flight, phase);
    flight.launch();
  }
  flight.advance(.85);
  assert.ok(flight.hold > 0);
  flight.advance(2);
  assert.equal(flight.links()[0].reason, 'Range');
  assert.equal(flight.hold, 0);
  const remaining = flight.remaining;
  const last = flight.beacons[3];
  assert.ok(flight.undo());
  assert.equal(flight.phase, wrap(flight.angle(last, flight.time)));
  assert.equal(flight.remaining, remaining);
  assert.equal(flight.beacons.length, 3);
  assert.equal(flight.nextLock, null);
  flight.advance(100);
  assert.equal(flight.state, 'lost');
});

test('alternate layouts steer by key, release by code and never repeat launch', t => {
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  const flight = new Flight();
  const canvas = Object.assign(new EventTarget(), { focus() {}, removeAttribute() {} });
  const input = controls(canvas, {
    external: () => false, panel: () => false,
    adjust: (angle, altitude) => flight.adjust(angle, altitude),
    run: action => { if (action === 'launch') flight.launch(); },
  });
  function send(type, key, code, repeat = false) {
    const event = new Event(type, { cancelable: true });
    window.dispatchEvent(Object.assign(event, { key, code, repeat }));
    return event.defaultPrevented;
  }
  const phase = flight.phase;
  send('keydown', 'A', 'KeyQ');
  input.update(.3);
  send('keyup', 'q', 'KeyQ');
  input.update(.5);
  assert.equal(flight.phase, phase - 4);
  send('keydown', 'Enter', 'Enter');
  assert.ok(send('keydown', 'Enter', 'Enter', true));
  assert.equal(flight.beacons.length, 1);
});

test('an in-bounds touch release fires once and leaves keyboard activation intact', () => {
  const button = new EventTarget();
  button.getBoundingClientRect = () => ({ left: 0, top: 0, right: 40, bottom: 42 });
  const fired = [];
  activate(button, pointer => fired.push(pointer));
  const release = clientX => button.dispatchEvent(Object.assign(new Event('touchend'), {
    changedTouches: [{ clientX, clientY: 20 }],
  }));
  release(40);
  assert.equal(fired.length, 0);
  release(20);
  button.dispatchEvent(Object.assign(new Event('click'), { detail: 1 }));
  button.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  assert.deepEqual(fired, [true, false]);
});
