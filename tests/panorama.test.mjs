import test from 'node:test';
import assert from 'node:assert/strict';
import { controls, taps } from '../public/src/features/panorama/controls.js';
import { Panorama, columns, cue, dash, shoots, silhouette, verdict } from '../public/src/features/panorama/scan.js';

// A two-row test cel: continuous body above four separate paws. Changing the
// lower row changes what the camera sees without changing the controls.
function dog(paws = [168, 232, 455, 528]) {
  const width = 704;
  const data = new Uint8ClampedArray(width * 2 * 4);
  for (let x = 16; x < 688; x++) data[x * 4 + 3] = 255;
  for (const start of paws) {
    for (let x = start; x < start + 36; x++) data[(width + x) * 4 + 3] = 255;
  }
  return silhouette({ data, width, height: 2 }, 1);
}

function take(shoot, actions, poses = [dog()], hz = 60) {
  const shot = new Panorama(shoot, poses);
  const strip = [];
  function capture(x, frame, u) {
    assert.equal(x, strip.length);
    strip.push([frame, u]);
  }
  for (const [duration, input] of actions) {
    let time = 0;
    while (time < duration && !shot.done) {
      const dt = Math.min(1 / hz, duration - time);
      shot.advance(dt, input, capture);
      time += dt;
    }
  }
  shot.advance(12, 0, capture);
  assert.equal(strip.length, columns);
  return { shot, strip };
}

test('an unhurried camera reproduces the dog at true size and counts the projected paws', () => {
  const { shot, strip } = take(shoots[0], []);
  assert.equal(shot.length, 80);
  assert.equal(shot.nose, true);
  assert.equal(shot.legs.length, 4);
  assert.equal(shot.won, false);
  assert.deepEqual(strip.slice(shot.first, shot.last + 1).map(c => c[1]),
    Array.from({ length: 672 }, (_, i) => 16 + i));
  assert.equal(take(shoots[0], [], [dog([30, 70, 195])]).shot.legs.length, 3);
});

const runs = [
  [[2.18, 0], [4.91, 1]],
  [[1.54, 0], [3.44, 1]],
  [[1.9, 0], [.8, 1], [.9, dash], [.64, 1], [.70, dash], [.40, 1]],
];

for (const [i, shoot] of shoots.entries()) {
  test(shoot.name + ': matching on the belly wins at different frame rates', () => {
    const { shot, strip } = take(shoot, runs[i]);
    assert.equal(shot.nose, true);
    assert.equal(shot.legs.length, 4);
    assert.ok(shot.won, shot.length + ' cm');
    assert.deepEqual(strip, take(shoot, runs[i], [dog()], 7).strip);
    assert.ok(strip.slice(520, 620).every(c => c[1] === strip[520][1]));
  });
}

test('overtaking the slit actually reprints legs; running off the edge clips the snout', () => {
  const repeats = take(shoots[0], [[2.1, 0], [.95, dash]]).shot;
  assert.ok(repeats.legs.length > 4);
  assert.equal(repeats.nose, true);
  assert.equal(repeats.won, false);
  assert.match(verdict(repeats)[0], /many paws/);
  const cropped = take(shoots[0], [[2.1, 0], [5.8, 1]]).shot;
  assert.equal(cropped.legs.length, 4);
  assert.equal(cropped.nose, false);
  assert.equal(cropped.won, false);
  assert.match(verdict(cropped)[0], /frame/);
  const early = take(shoots[0], [[1.6, 0], [10, 1]]).shot;
  assert.ok(early.legs.length < 4);
  assert.equal(early.won, false);
  assert.equal(take(shoots[0], [[10, dash]]).shot.length, 0);
});

test('motion under the same slit is recorded from each pose, not a stretch multiplier', () => {
  const { shot, strip } = take(shoots[0], [[1.65, 0], [3, 1]], [dog(), dog(), dog([168, 286, 455, 528])]);
  assert.equal(strip[410][1], strip[466][1]);
  assert.notEqual(strip[410][0], strip[466][0]);
  assert.ok(shot.legs.length > 4);
  assert.equal(shot.won, false);
});

test('the guide waits, calls the belly and tells the player to release with room left', () => {
  const shot = new Panorama(shoots[0], [dog()]);
  const advance = (dt, speed) => shot.advance(dt, speed, () => {});
  assert.match(cue(shot, 0), /Wait/);
  advance(2.1, 0);
  assert.match(cue(shot, 0), /Trot/);
  advance(4.6, 1);
  assert.match(cue(shot, 1), /Release/);
  advance(4, 0);
  assert.equal(shot.won, true);
});

test('alternate layouts release by physical key; braking and sprinting preserve the held trot', t => {
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  const buttons = {};
  const get = name => buttons[name] ??= Object.assign(new EventTarget(), {
    focus() {}, classList: { toggle() {} },
  });
  let speed;
  const commands = [];
  const input = controls(get, {
    external: () => false, running: () => true,
    change: value => { speed = value; }, run: action => commands.push(action),
  });
  function send(type, key, code, repeat = false) {
    const event = new Event(type, { cancelable: true });
    window.dispatchEvent(Object.assign(event, { key, code, repeat }));
    return event.defaultPrevented;
  }
  send('keydown', 'D', 'KeyE');
  assert.equal(speed, 1);
  send('keydown', 'Shift', 'ShiftLeft');
  assert.equal(speed, dash);
  send('keydown', 'a', 'KeyQ');
  assert.equal(speed, 0);
  send('keyup', 'q', 'KeyQ');
  assert.equal(speed, dash);
  send('keyup', 'Shift', 'ShiftLeft');
  assert.equal(speed, 1);
  send('keyup', 'e', 'KeyE');
  assert.equal(speed, 0);
  send('keydown', ' ', 'Space');
  input.clear();
  assert.ok(send('keydown', ' ', 'Space', true));
  assert.ok(send('keydown', 'Enter', 'Enter', true));
  assert.equal(speed, 0);
  send('keydown', 'R', 'KeyV');
  assert.deepEqual(commands, ['retry']);
});

test('touch release follows the shared click path once and preserves keyboard activation', () => {
  const button = new EventTarget();
  const click = detail => button.dispatchEvent(Object.assign(new Event('click'), { detail }));
  button.click = () => click(0);
  button.getBoundingClientRect = () => ({ left: 0, top: 0, right: 48, bottom: 48 });
  const events = [];
  taps(button, pointer => events.push(pointer));
  const release = clientX => button.dispatchEvent(Object.assign(new Event('touchend'), {
    changedTouches: [{ clientX, clientY: 20 }],
  }));
  release(50);
  assert.deepEqual(events, []);
  release(20);
  click(1);
  click(0);
  assert.deepEqual(events, [true, false]);
});
