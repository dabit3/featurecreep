import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, focus, services, step, track } from '../public/src/features/butter/skate.js';
import { binding, controls, keyId } from '../public/src/features/butter/controls.js';
import { launchPose } from '../public/src/features/butter/scene.js';

function play(run, input = s => [s.side]) {
  run.action();
  while (run.phase === 'skate') run.tick(...input(run));
  return run;
}

function finish(run, tuckAt) {
  while (!run.finished) {
    if (run.phase === 'flight' && run.flight >= tuckAt) run.action();
    run.tick();
  }
  return run;
}

function turns(points, pin) {
  let angle = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    angle += Math.atan2((a.x - pin) * b.y - (b.x - pin) * a.y,
      (a.x - pin) * (b.x - pin) + a.y * b.y);
  }
  return Math.round(angle / (2 * Math.PI)) || 0;
}

test('the path crosses at an angle and each exit points into the next lobe', () => {
  for (const side of [-1, 1]) {
    const a = track(side, 0), b = track(side, 1), c = track(-side, 0);
    assert.ok(Math.abs(a.dx * b.dy - a.dy * b.dx) > .95);
    assert.ok(Math.hypot(c.x - b.x, c.y - b.y, c.dx - b.dx, c.dy - b.dy) < 1e-8);
  }
});

for (const service of services) {
  test(service.name + ': two opposite loops, a cold intersection, a pop and a three-star landing', () => {
    const run = play(new Run(service), ({ progress, side }) => {
      const glide = (progress > .32 && progress < .38) || (progress > .65 && progress < .71);
      return [glide ? 0 : side];
    });
    assert.equal(run.phase, 'spring');
    assert.ok(run.remaining > 0 && run.cross > 0 && run.chill > 0);
    const first = run.trail.slice(0, run.cut + 1), second = run.trail.slice(run.cut);
    assert.deepEqual([turns(first, -focus), turns(first, focus)], [-1, 0]);
    assert.deepEqual([turns(second, -focus), turns(second, focus)], [0, 1]);
    assert.ok(Math.hypot(first.at(-1).x, first.at(-1).y) < 1e-6);
    assert.equal(finish(run, service.target).phase, 'landed');
    assert.equal(run.stars, 3);
  });
}

test('a simple held left then right works on rye with half a second to change sides', () => {
  let switchAt;
  const run = play(new Run(), s => {
    if (s.cross && !switchAt) switchAt = s.time + .5;
    return [s.time >= switchAt ? 1 : -1];
  });
  assert.equal(run.phase, 'spring');
  run.action();
  assert.equal(run.phase, 'flight');
  assert.equal(finish(run, .7).phase, 'landed');
});

test('tight cuts heat the actual crossing sooner; melted butter loses on contact, not before', () => {
  const tight = new Run(services[2]), wide = new Run(services[2]);
  tight.action();
  wide.action();
  while (tight.chill > 0) {
    tight.tick(-1);
    wide.tick(-1, wide.progress > .28 && wide.progress < .55 ? 1 : 0);
  }
  assert.ok(wide.chill > .2);
  assert.ok(tight.phase === 'skate' && tight.progress < 1);
  assert.equal(tight.temperature(tight.trail[0]), 1);
  assert.ok(tight.temperature(tight.trail.at(-1)) < 1);
  while (tight.phase === 'skate') tight.tick(-1);
  assert.equal(tight.reason, 'melt');
  assert.equal(tight.cross, null);
});

test('coasting, countersteering and digging in too hard cannot clear the rink', () => {
  assert.equal(play(new Run(), () => [0]).reason, 'wide');
  assert.equal(play(new Run(), () => [1]).reason, 'wide');
  assert.equal(play(new Run(), () => [-1, -1]).reason, 'tight');
  assert.equal(play(new Run(), () => [-1]).reason, 'wide');
});

test('speed changes both pace and radius; a slow, wide glide can miss the pop', () => {
  const fast = play(new Run(), s => [s.side, 1]);
  assert.ok(fast.cross > play(new Run()).cross);
  const slow = play(new Run(), s => [s.inward >= -23 ? 0 : s.side, -1]);
  assert.equal(slow.reason, 'toast');
  assert.ok(Math.abs(slow.time - slow.service.seconds) <= step);
});

test('one tuck per launch: early, late and absent tucks miss, late-window hit scores less', () => {
  for (const [time, reason] of [[.2, 'early'], [.95, 'late'], [Infinity, 'miss']]) {
    const run = finish(play(new Run()), time);
    assert.equal(run.reason, reason);
    assert.equal(run.stars, 0);
  }
  assert.equal(finish(play(new Run()), .89).stars, 2);
});

test('ready and finished states never advance on held inputs', () => {
  const run = new Run();
  run.tick(-1, 1);
  assert.equal(run.time, 0);
  assert.equal(run.trail.length, 0);
  finish(play(run), .77);
  const snapshot = JSON.stringify(run);
  run.action();
  run.tick(-1);
  assert.equal(JSON.stringify(run), snapshot);
});

test('read the key label, pair releases by physical key, leave modified shortcuts alone', () => {
  for (const [key, code, action] of [['A', 'KeyQ', 'left'], ['d', 'KeyH', 'right'],
    ['W', 'KeyZ', 'fast'], ['s', 'Semicolon', 'slow']]) {
    assert.equal(binding({ key, code }), action);
    assert.equal(keyId({ key, code }), keyId({ key: '?', code }));
    assert.equal(keyId({ key, code: '' }), key.toLowerCase());
    assert.equal(binding({ key, code, metaKey: true }), undefined);
  }
  assert.equal(binding({ key: 'q', code: 'KeyA' }), undefined);
  assert.equal(binding({ key: ' ' }), 'action');
  assert.equal(binding({ key: 'Enter' }), 'action');
});

test('steering after keyboard service selection hands Space and Enter back to the rink', t => {
  const page = new EventTarget();
  const menu = { hasAttribute: () => false };
  let focused = menu;
  const canvas = Object.assign(new EventTarget(), { focus() { focused = null; } });
  page.querySelector = selector => selector === '#be-ice' ? canvas : new EventTarget();
  page.querySelectorAll = () => [];
  page.closest = () => focused;
  globalThis.document = globalThis.window = page;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const actions = [];
  controls(page, () => false, () => 0, action => actions.push(action));
  const press = key => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    page.dispatchEvent(event);
    page.dispatchEvent(Object.assign(new Event('keyup'), { key }));
    return event.defaultPrevented;
  };
  for (const [turn, tuck] of [['a', ' '], ['ArrowLeft', 'Enter']]) {
    press('Tab');
    focused = menu;
    assert.equal(press(tuck), false);
    assert.equal(press(turn), true);
    assert.equal(press(tuck), true);
  }
  assert.deepEqual(actions, ['steer', 'action', 'steer', 'action']);
});

test('tucking redirects the remaining arc without teleporting; the center lands on porcelain', () => {
  for (const [w, h, chrome, plate] of [
    [1280, 610, [1088, 159, 299, 280], [1093, 454, 329, 275]],
    [390, 735, [98, 279, 168, 157], [291, 279, 176, 147]],
    [400, 318, [286, 43, 72, 67], [356, 80, 84, 70]],
  ]) {
    const bounds = ([x, y, w, h]) => ({ x, y, w, h });
    const run = play(new Run());
    const draw = () => launchPose(run, { x: w / 2, y: h / 2, size: w / 7 },
      bounds(chrome), bounds(plate), w, h, false);
    while (!run.finished) {
      const pose = draw();
      assert.ok(pose.y - pose.size * .91 > 0);
      if (run.flight >= run.service.target && run.tuck === null) {
        run.action();
        assert.equal(draw().x, pose.x);
        assert.equal(draw().y, pose.y);
      }
      run.tick();
    }
    const { x, y, pose } = draw();
    assert.ok(Math.abs(x - plate[0]) < 2);
    assert.ok(Math.abs(y - plate[1]) < .01);
    assert.equal(pose, 5);
  }
});
