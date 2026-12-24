import test from 'node:test';
import assert from 'node:assert/strict';
import { budget, contract, finals, forecast, hint, initialPlan, limits, newDraw, place,
  remaining, rivalJumps, score } from '../public/src/features/silver/rules.js';
import { pose, timings } from '../public/src/features/silver/motion.js';
import { keyId, shortcut } from '../public/src/features/silver/keys.js';

test('rivals set both marks in order; Knox copies every step and adds exactly one', () => {
  for (const meet of finals) {
    assert.deepEqual(rivalJumps(meet).map(x => x.mark), meet.rivals);
    for (let effort = 0; effort <= limits.effort; effort++) {
      for (const start of [limits.near, 975, 1175, limits.far]) {
        const [you, knox] = forecast(meet, { start, effort });
        assert.equal(you.steps[0], -start);
        assert.deepEqual(knox.steps.slice(0, -1), you.steps);
        assert.equal(knox.toe - you.toe, you.toe - you.steps.at(-2));
        for (const jump of [you, knox]) {
          assert.equal(jump.mark === null, jump.toe > 0);
          if (jump.mark !== null) assert.ok(jump.mark >= 70 && jump.mark < 980);
        }
        if (knox.mark !== null) assert.ok(knox.mark > you.mark);
      }
    }
  }
});

test('one centimetre at the plasticine flips a clean overtake into a firing', () => {
  const clean = score(finals[0], { start: 1195, effort: 34 });
  assert.equal(clean.jumps[1].toe, 0);
  assert.equal(clean.place, 2);
  const foul = score(finals[0], { start: 1194, effort: 34 });
  assert.equal(foul.jumps[1].toe, 1);
  assert.equal(foul.jumps[1].mark, null);
  assert.equal(contract([foul]).status, 'fired');
  assert.equal(contract([clean, clean, clean, foul]).status, 'fired');
});

test('splitting rivals, missing the board, earlier ties and fouls', () => {
  const meet = finals[0];
  const onLine = score(meet, { start: 951, effort: 17 });
  assert.equal(onLine.jumps[0].toe, 0);
  assert.equal(onLine.place, 2);
  assert.equal(score(meet, { start: 950, effort: 17 }).place, null);
  const against = mark => place(meet, [{ mark }, { mark: null }]);
  assert.equal(against(590), 3);
  assert.equal(against(642), 2);
  assert.equal(against(643), 1);
  assert.equal(place(meet, [{ mark: 588 }, { mark: 815 }]), 4);
  assert.equal(place(meet, [{ mark: 630 }, { mark: 815 }]), 3);
});

test('the four-final quota allows one miss, but never finishes early on three silvers', () => {
  const s = { place: 2 }, foul = { place: null }, bronze = { place: 3 };
  assert.deepEqual(contract([s, s, s]), { status: 'active', silvers: 3, left: 1 });
  assert.equal(contract([s, foul, s, s]).status, 'won');
  assert.equal(contract([bronze, s, s, s]).status, 'won');
  assert.equal(contract([s, bronze, s, foul]).status, 'missed');
  assert.equal(contract([s, s, s, s]).status, 'won');
});

test('shared stamina, exact refunds, complete hint route and viable rematch draws', () => {
  for (const meets of [finals, newDraw(() => 0), newDraw(() => .999)]) {
    const results = [];
    for (const [index, meet] of meets.entries()) {
      const energy = remaining(results);
      const plan = hint(meet, index, energy);
      const result = score(meet, plan);
      assert.equal(result.place, 2);
      assert.equal(plan.clean, index === 1);
      results.push(result);
      assert.equal(remaining(results), energy - plan.effort);
      assert.equal(remaining(results.slice(0, -1)), energy);
      assert.ok(remaining(results) >= 0);
      assert.equal(score(meet, initialPlan(index, 0)).effort, 0);
      assert.equal(hint(meet, index, 8), null);
      const [you, knox] = forecast(meet, { start: 1216, effort: 40 });
      assert.equal(place(meet, [you, knox]), 2);
      assert.notEqual(knox.mark, null);
    }
    assert.equal(remaining(results), 0);
    assert.equal(contract(results).status, 'won');
  }
});

test('hints preserve a three-silver comeback after missing the City Open', () => {
  for (const meets of [finals, newDraw(() => 0), newDraw(() => .999)]) {
    for (const opener of [initialPlan(0, limits.stamina), { start: limits.near, effort: 34 }]) {
      const results = [score(meets[0], opener)];
      assert.equal(contract(results).silvers, 0);
      for (const [index, meet] of meets.entries()) {
        if (!index) continue;
        const plan = hint(meet, index, remaining(results));
        assert.ok(plan, meet.name);
        results.push(score(meet, plan));
      }
      assert.equal(contract(results).status, 'won');
      assert.ok(remaining(results) >= 0);
    }
  }
});

test('speed, takeoff and distance react to both controls and the wind', () => {
  const launch = (start, effort, i = 0) => forecast(finals[i], { start, effort })[0];
  const a = launch(1060, 18), b = launch(1060, 19), c = launch(1080, 18);
  assert.ok(b.speed > a.speed && b.toe > a.toe && b.mark > a.mark);
  assert.ok(c.speed > a.speed && c.toe < a.toe && c.mark < a.mark);
  assert.equal(a.mark - launch(1060, 18, 2).mark, 28);
});

test('the desk and pause card spend once on launch and refund on undo', () => {
  const results = [{ effort: 40 }, { effort: 35 }];
  const plan = { effort: 18, start: 1091 };
  const read = mode => budget({ results, plan, mode });
  const preview = { stamina: 25, reserve: 7, cap: 25 };
  assert.deepEqual(read('plan'), preview);
  assert.deepEqual(read('run'), { ...preview, stamina: 7 });
  results.push(plan);
  assert.deepEqual(read('result'), { ...preview, stamina: 7 });
  results.pop();
  assert.deepEqual(read('plan'), preview);
});

test('visible footfalls, landing and reduced motion use the same measurements', () => {
  const jumps = forecast(finals[1], { start: 1200, effort: 33 });
  for (const [i, jump] of jumps.entries()) {
    const t = timings(jump, i + 3, false);
    for (const [n, mark] of jump.steps.entries()) {
      const p = pose(jump, n * t.lift / (jump.steps.length - 1), t);
      assert.ok(Math.abs(p.x - mark) < .01);
    }
    assert.equal(pose(jump, t.lift, t).offset, 60);
    assert.equal(pose(jump, (t.lift + t.drive + t.touch) / 2, t).air, 1);
    assert.equal(pose(jump, t.touch, t).x, jump.mark);
    assert.equal(pose(jump, 0, timings(jump, i + 3, true)).x, jump.mark);
    const foul = forecast(finals[1], { start: 820, effort: 33 })[i];
    assert.equal(pose(foul, 5000, timings(foul, i + 3, false)).x, foul.toe);
  }
});

test('only a focused effort slider keeps native arrow keys', () => {
  const target = { type: 'range' };
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp']) {
    assert.equal(shortcut({ key, target }), undefined);
    assert.ok(shortcut({ key }));
  }
  assert.equal(shortcut({ key: 'a', target }), 'back');
  assert.equal(shortcut({ key: 'Enter', target }), 'run');
});

test('bind by key and release the same physical key even if Shift changes', () => {
  const press = { key: 'A', code: 'KeyQ' };
  assert.equal(shortcut(press), 'back');
  assert.equal(keyId(press), keyId({ key: 'q', code: 'KeyQ' }));
  assert.equal(shortcut({ key: 'q', code: 'KeyA' }), undefined);
  assert.equal(keyId({ key: 'D' }), keyId({ key: 'd', code: '' }));
  assert.equal(shortcut({ key: 'Enter', ctrlKey: true }), undefined);
});
