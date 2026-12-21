import assert from 'node:assert/strict';
import test from 'node:test';
import { command, firstRoute, MailRun, shuffleRoute, signingTime, voyage } from '../public/src/features/mail/run.js';
import { hitTest, layout, targets } from '../public/src/features/mail/layout.js';

function play(route = firstRoute) {
  const events = [];
  const run = new MailRun(route, e => events.push(e));
  const note = () => run.step(run.nextBeat - run.time);
  const deliver = () => route.forEach((box, id) => run.post(id, box));
  return { run, events, note, deliver };
}

test('each active arm repeats only its latest move, including a wrong address', () => {
  const { run, events, note } = play();
  run.post(0, 1);
  run.post(1, 4);
  assert.equal(run.posted, 0);
  run.post(0, 2);
  note();
  assert.equal(run.posted, 1);
  assert.deepEqual(events.filter(e => e.type === 'echo').map(e => [e.id, e.box]), [[0, 2], [1, 4]]);
  run.hook(0, 1);
  run.post(1, 0);
  note();
  assert.equal(events.filter(e => e.type === 'echo').length, 2);
  assert.equal(run.posted, 1);
  note();
  assert.equal(events.filter(e => e.type === 'echo').length, 4);
  assert.equal(run.turn, null);
});

test('any pair, including opposite sides, locks once; no self-hook or double claim', () => {
  const { run, events, deliver, note } = play();
  deliver();
  note();
  assert.equal(run.turn, run.time);
  run.hook(7, 7);
  run.hook(7, 0);
  run.hook(0, 1);
  assert.equal(run.arms[0].partner, 7);
  assert.equal(run.arms[1].partner, null);
  run.unhook(0);
  assert.equal(run.arms[7].partner, null);
  run.hook(7, 0);
  note();
  assert.equal(run.safe, 2);
  assert.equal(run.posted, 2);
  assert.equal(run.letter(6), firstRoute[6]);
  assert.ok(run.arms.every(a => a.partner === null));
  assert.deepEqual(events.filter(e => e.type === 'release'), [{ type: 'release', id: 0, other: 7 }]);
  run.post(6, firstRoute[6]);
  note();
  assert.equal(run.posted, 2);
  assert.equal(run.safe, 2);
});

test('stamp odd stragglers with a free arm, then hand off the actual ninth envelope', () => {
  const { run, events, deliver, note } = play();
  run.step(18);
  assert.equal(run.turn, 17.5);
  run.post(0, firstRoute[0]);
  run.hook(0, 5);
  note();
  assert.equal(run.safe, 1);
  deliver();
  for (let i = 0; i < 8; i += 2) run.hook(i, i + 1);
  note();
  assert.equal(run.safe, 8);
  assert.equal(run.signing, true);
  run.post(7, 8);
  assert.equal(run.result, null);
  run.step(signingTime);
  assert.equal(run.letter(7), 8);
  run.post(5, 8);
  run.post(7, 4);
  assert.equal(run.posted, 8);
  note();
  assert.equal(run.letter(7), 8);
  run.post(7, 8);
  assert.equal(run.posted, 9);
  assert.equal(run.result, 'won');
  assert.equal(events.filter(e => e.type === 'sign').length, 1);
  run.step(voyage);
  assert.equal(run.result, 'won');
});

test('large time steps retain each note; a late resignation cannot catch the ferry', () => {
  const { run, events, deliver, note } = play(shuffleRoute());
  deliver();
  note();
  for (let i = 0; i < 4; i++) run.hook(i, i + 4);
  run.step(100);
  run.post(7, 8);
  assert.equal(run.time, voyage);
  assert.equal(run.result, 'lost');
  assert.equal(run.posted, 8);
  assert.equal(events.filter(e => e.type === 'note').length, run.note);
  assert.equal(events.at(-1).type, 'lost');
  assert.deepEqual([...run.route].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('keyboard commands follow the printed legend without physical or modifier latches', () => {
  assert.deepEqual(command({ key: 'e', code: 'KeyD' }), { box: 4 }); // Dvorak
  assert.deepEqual(command({ key: 'e', code: 'KeyK' }), { box: 4 }); // Colemak
  assert.deepEqual(command({ key: '1', code: 'Digit1', shiftKey: true }), { arm: 0 });
  assert.deepEqual(command({ key: '&', code: 'Digit1' }), { key: '&' });
  assert.deepEqual(command({ key: 'P', code: 'KeyR' }), { key: 'p' });
  for (const key of ['repeat', 'altKey', 'ctrlKey', 'metaKey', 'isComposing']) {
    assert.equal(command({ key: 'r', [key]: true }), undefined);
  }
});

test('all targets remain distinct and inside the viewport when rotated', () => {
  for (const [w, h] of [[280, 568], [320, 568], [360, 800], [390, 844], [768, 1024], [900, 930], [1280, 720], [1920, 1080]]) {
    for (const [width, height] of [[w, h], [h, w]]) {
      for (const final of [false, true]) {
        const slots = targets(layout(width, height), final);
        assert.equal(slots.length, final ? 9 : 16);
        for (const s of slots) {
          assert.ok(s.x - s.size / 2 > 0 && s.x + s.size / 2 < width);
          assert.ok(s.y - s.size / 2 > 0 && s.y + s.size / 2 < height);
          assert.equal(hitTest(slots, s.x, s.y), s);
        }
      }
    }
  }
});
