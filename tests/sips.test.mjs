import assert from 'node:assert/strict';
import test from 'node:test';
import { Run, duration, keyAction, keyId } from '../public/src/features/sips/run.js';
import { at, base, rim, bends, gaps, nearestGap } from '../public/src/features/sips/straw.js';

function game() {
  const events = [];
  const run = new Run(name => events.push(name));
  function until(check, melt = false, dt = 1 / 60) {
    const deadline = run.time + 15;
    while (!check() && !run.result && run.time < deadline) run.advance(dt, melt);
    assert.ok(check(), 'Unexpected stop after ' + events.join(', '));
  }
  const meltTo = size => until(() => run.ice <= size, true);
  return { run, events, until, meltTo };
}

test('one sip pulls both ice and air uphill but cannot push oversized ice around a bend', () => {
  const { run, events, meltTo } = game();
  run.advance(1);
  assert.equal(run.s, base);
  run.sip();
  run.sip();
  assert.equal(run.sips, 2);
  run.advance(2);
  assert.ok(run.s > base && run.bubble.s > run.s);
  assert.ok(run.s < bends[0].s && run.stuck > 0);
  assert.equal(run.velocity, 0);
  assert.deepEqual(events, ['sip', 'stuck']);
  meltTo(81);
  run.advance(1);
  assert.equal(run.turn, 1);
  assert.equal(run.stuck, 0);
  assert.ok(run.s > bends[0].s);
});

test('the last sip running dry ends a wedged run; an extra sip cannot revive it', () => {
  const { run, events } = game();
  for (let i = 0; i < 3; i++) {
    run.sip();
    assert.equal(run.pressure, duration);
    run.advance(duration + 2);
    assert.equal(run.pressure, 0);
    assert.equal(run.result, i === 2 ? 'empty' : '');
  }
  run.sip();
  run.advance(10, true);
  assert.equal(events.at(-1), 'empty');
  assert.equal(run.ice, 100);
  assert.equal(run.sips, 0);
});

test('a narrow margin melts away in warm liquid; an open gap drops the ice', () => {
  const { run, meltTo, events } = game();
  meltTo(73);
  assert.ok(run.ice > gaps[0].size);
  run.sip();
  run.advance(6);
  assert.equal(run.result, 'drop');
  assert.equal(run.gap, gaps[0]);
  assert.ok(run.ice < gaps[0].size);
  assert.equal(events.at(-1), 'drop');
});

test('the gap warning takes priority once small ice fits the bend', () => {
  const { run, meltTo } = game();
  assert.equal(run.obstacle, bends[0]);
  meltTo(67);
  assert.ok(run.fits && run.danger);
  assert.equal(run.obstacle, gaps[0]);
});

test('the displayed percentage decides both bend clearance and gap safety', () => {
  const { run, meltTo } = game();
  meltTo(84.4);
  assert.equal(run.percent, bends[0].size);
  assert.ok(run.fits);
  meltTo(71.9);
  assert.equal(run.percent, gaps[0].size);
  assert.ok(!run.danger);
  meltTo(71.4);
  assert.ok(run.danger);
});

test('send a bubble ahead: it travels, seals only the chosen slot and pops there', () => {
  const { run, meltTo, events, until } = game();
  meltTo(65);
  run.sip();
  run.plug();
  run.shelter();
  run.advance(.12);
  assert.equal(run.sheltering, false);
  assert.equal(run.bubble, null);
  assert.ok(run.flying[0].s > run.s);
  assert.ok(!run.covered);
  until(() => run.covered);
  assert.equal(run.plugs.size, 1);
  until(() => run.passed === 1);
  assert.ok(events.includes('seal') && events.includes('pop'));
  assert.equal(run.plugs.size, 0);
  assert.equal(run.clean, 0);
  assert.ok(!run.covered);
});

test('an insulating wrap protects one open gap, not the next', () => {
  const { run, meltTo, until } = game();
  meltTo(50);
  const before = run.ice;
  run.sip();
  run.shelter();
  run.plug();
  assert.equal(run.bubble, null);
  assert.equal(run.flying.length, 0);
  until(() => run.passed === 1);
  assert.equal(run.ice, before);
  assert.ok(!run.sheltering);
  until(() => !run.pressure);
  run.sip();
  run.advance(1);
  assert.equal(run.result, 'drop');
  assert.equal(run.gap, gaps[1]);
});

test('overlapping touch targets send the bubble to the closest gap', () => {
  const [a, b] = gaps.map(g => at(g.s));
  const scale = .21;
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2 + 29;
  assert.equal(nearestGap(x, y - 2 / scale, 19 / scale), gaps[1]);
  assert.equal(nearestGap(x, y + 2 / scale, 19 / scale), gaps[0]);
  assert.equal(nearestGap(x, y, 42), undefined);
});

test('a bubble parked two slots ahead waits while the cube skims the first', () => {
  const { run, meltTo, until } = game();
  run.sip();
  run.plug(gaps[1]);
  meltTo(81);
  until(() => run.passed === 1);
  assert.equal(run.clean, 1);
  assert.equal(run.covered, true);
  meltTo(54);
  until(() => !run.pressure);
  run.sip();
  run.shelter();
  until(() => run.passed === 2);
  assert.ok(run.sheltering);
  assert.equal(run.plugs.size, 0);
  until(() => run.passed === 3);
  assert.equal(run.sheltering, false);
});

test('four bends and four gaps are escapable in three sips using both tactics', () => {
  for (const step of [1 / 144, 1 / 30, .1]) {
    const { run, events } = game();
    while (!run.result && run.time < 35) {
      if (!run.pressure) run.sip();
      if (run.passed === 2 && run.danger) run.plug();
      if (run.passed === 3 && run.danger) run.shelter();
      run.advance(step, run.bend && run.bend.s < run.gap.s && run.ice > run.bend.size - 2);
    }
    assert.equal(run.s, rim);
    assert.equal(run.result, 'win');
    assert.equal(run.sips, 0);
    assert.equal(run.clean, 2);
    assert.equal(run.turn, bends.length);
    assert.equal(run.passed, gaps.length);
    assert.equal(events.filter(name => name === 'pop').length, 2);
    assert.ok(events.includes('wrap') && events.includes('seal'));
    assert.equal(events.at(-1), 'win');
  }
});

test('actions follow the typed character; releases track the physical key across modifier changes', () => {
  assert.equal(keyAction({ key: 'o', code: 'KeyS' }), undefined);
  assert.equal(keyAction({ key: 's', code: 'Semicolon' }), 'sip');
  assert.equal(keyAction({ key: 'R', code: 'KeyS' }), 'reset');
  const down = { key: '1', code: 'Digit1', shiftKey: true };
  assert.equal(keyAction(down), 'melt');
  assert.equal(keyId(down), keyId({ key: '&', code: 'Digit1', ctrlKey: true }));
  for (const flag of ['ctrlKey', 'altKey', 'metaKey', 'isComposing']) {
    assert.equal(keyAction({ key: 's', [flag]: true }), undefined);
  }
});
