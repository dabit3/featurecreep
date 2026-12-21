import test from 'node:test';
import assert from 'node:assert/strict';
import { Showing, direction, seal } from '../public/src/features/shush/game.js';
import { CinemaSound } from '../public/src/features/shush/sound.js';

test('starting a show without opting in does not start Web Audio', () => {
  const sound = new CinemaSound();
  sound.start();
  sound.mix(new Showing(), ['cut']);
  assert.equal(sound.enabled, false);
  assert.equal(sound.ctx, undefined);
});

test('opening the bag cuts scheduled score notes but leaves the rip and shush audible', t => {
  const original = globalThis.OscillatorNode;
  globalThis.OscillatorNode = class {
    stop() { this.stopped = true; }
  };
  t.after(() => {
    if (original) globalThis.OscillatorNode = original;
    else delete globalThis.OscillatorNode;
  });
  const sound = new CinemaSound();
  sound.ctx = { currentTime: 1 };
  const film = { stop() { this.stopped = true; } };
  const shush = { stop() { this.stopped = true; } };
  sound.sources.add(shush);
  sound.sample = name => name === 'boom' ? { source: film } : undefined;
  sound.tone = () => sound.sources.add(new OscillatorNode());
  const game = new Showing();
  game.shotIndex = game.reel.indexOf('blast');
  sound.cut(game);
  const score = [...sound.sources].slice(1);
  assert.ok(score.length > 0);
  sound.mix(game, ['open']);
  assert.ok(film.stopped && score.every(note => note.stopped));
  assert.ok(!shush.stopped);
  assert.ok([...sound.sources].some(note => note instanceof OscillatorNode && !note.stopped));
});

function followCues(game, until, fps = 60) {
  const events = [];
  for (let i = 0; i < 60 * fps && !until(game); i++) {
    const [title, , tone] = direction(game);
    game.hold(['go', 'bait', 'cover'].includes(tone) && !title.startsWith('Release'));
    events.push(...game.advance(1 / fps));
  }
  assert.ok(until(game), 'stuck at ' + game.phase + ' after ' + game.time + 's');
  return events;
}

test('quiet foil builds annoyance; waiting dissipates it and a chase masks it', () => {
  const game = new Showing();
  game.hold(true);
  game.advance(0.6);
  const first = game.progress;
  assert.ok(first > 0 && game.anger > 0);
  game.hold(false);
  game.advance(1.8);
  assert.equal(game.progress, first);
  assert.equal(game.shot, 'chase');
  game.hold(true);
  game.advance(0.6);
  assert.ok(game.progress > 2 * first);
  assert.equal(game.anger, 0);
  assert.equal(game.shushes, 0);
});

test('the final seal requires a fresh grip inside the second shush', () => {
  const game = new Showing();
  const events = followCues(game, g => g.phase === 'seal');
  assert.equal(events.includes('shush'), false);
  assert.equal(game.progress, seal);
  game.hold(true);
  game.advance(1.3);
  assert.equal(game.shushes, 1);
  assert.equal(game.progress, seal);
  game.advance(2.6);
  assert.equal(game.covered, true);
  assert.equal(game.regrip, true);
  assert.equal(game.progress, seal);
  game.hold(false);
  game.hold(true);
  game.advance(0.85);
  assert.equal(game.phase, 'open');
  assert.equal(game.level, 2);
  assert.equal(game.percent, 0);
  game.advance(4.4);
  assert.equal(game.phase, 'reach');
  assert.equal(game.progress, 1);
});

test('missing the second shush reseals a partial rip; three shushes end the show', () => {
  const game = new Showing();
  followCues(game, g => g.covered);
  game.hold(false);
  game.advance(game.hiss - 0.35);
  game.hold(true);
  game.advance(0.25);
  assert.ok(game.progress > seal);
  assert.ok(game.advance(0.15).includes('miss'));
  assert.equal(game.progress, seal);
  assert.equal(game.missed, true);
  assert.deepEqual(game.advance(3).slice(-2), ['shush', 'out']);
  const time = game.time;
  game.advance(9);
  assert.equal(game.time, time);
  assert.equal(game.shushes, 3);
});

test('constant tugging gets you ejected; a new ticket starts clean', () => {
  const game = new Showing();
  game.hold(true);
  const events = game.advance(45);
  assert.equal(events.filter(event => event === 'shush').length, 3);
  assert.equal(game.phase, 'out');
  assert.equal(game.level, 1);
  const next = new Showing();
  assert.equal(next.shushes, 0);
  assert.equal(next.progress, 0);
  assert.equal(next.held, false);
});

test('quiet chewing can cost the last strike even after a clean extraction', () => {
  const game = new Showing();
  followCues(game, g => g.phase === 'bite');
  game.hold(false);
  game.advance(game.remaining + 0.05);
  assert.equal(game.safe, false);
  game.hold(true);
  assert.ok(game.advance(1.7).includes('crunch'));
  assert.equal(game.phase, 'out');
  assert.equal(game.shushes, 3);
});

for (const late of [false, true]) {
  test((late ? 'late' : 'regular') + ' show can be won using only the visible cues at low or high FPS', () => {
    for (const fps of [12, 60, 120]) {
      const game = new Showing(late);
      const events = followCues(game, g => g.done, fps);
      assert.equal(game.phase, 'won');
      assert.equal(game.percent, 100);
      assert.deepEqual(events.filter(event => event !== 'cut'), [
        'seal', 'shush', 'shush', 'open', 'reach', 'lift', 'bite',
        'crunch', 'crunch', 'crunch', 'swallow', 'won',
      ]);
    }
  });
}
