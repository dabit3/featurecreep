import test from 'node:test';
import assert from 'node:assert/strict';
import { chambers, Reading, advise, deal, pointer } from '../public/src/features/oracle/reading.js';
import { shortcut } from '../public/src/features/oracle/keys.js';

const urns = [1, 2, 3, 4, 5];
const pairs = urns.flatMap(a => urns.filter(b => b > a).map(b => [a, b]));
const secret = { crown: 2, masks: ['black', 'white', 'black'] };

function ask(game, a, b) {
  game.select(a);
  game.select(b);
  game.confirm();
}

test('each chamber is a distinct ruler, with ten unique gaps and no midpoint ties', () => {
  const pots = new Set();
  const layouts = new Set();
  for (const { spans, prize } of chambers) {
    assert.equal(spans.length, 5);
    const distances = pairs.map(([a, b]) => spans[b - 1] - spans[a - 1]);
    assert.equal(new Set(distances).size, 10);
    assert.ok(Math.min(...distances) > 0);
    assert.ok(prize > Math.max(0, ...pots) && prize % 2 === 0);
    pots.add(prize);
    layouts.add(spans.join());
    for (const [a, b] of pairs) for (const crown of urns) {
      const left = Math.abs(spans[a - 1] - spans[crown - 1]);
      const right = Math.abs(spans[b - 1] - spans[crown - 1]);
      assert.notEqual(left, right);
      for (const order of [[a, b], [b, a]]) {
        assert.equal(pointer(spans, order, crown, 'white'), left < right ? a : b);
        assert.equal(pointer(spans, order, crown, 'black'), left > right ? a : b);
      }
    }
  }
  assert.ok(layouts.size >= 3);
});

test('the seeded daily deal repeats, varies by chamber and can deal every crown and mask order', () => {
  for (const chamber of chambers) {
    const deals = new Set();
    for (let n = 0; n < 500; n++) {
      const seed = new Date(Date.UTC(2026, 11, 23 + n)).toISOString().slice(0, 10);
      const hand = deal(chamber, seed);
      assert.deepEqual(hand, deal(chamber, seed));
      assert.ok(urns.includes(hand.crown) && hand.masks.every(mask => ['white', 'black'].includes(mask)));
      deals.add(JSON.stringify(hand));
    }
    assert.equal(deals.size, 40);
  }
  assert.ok(new Set(chambers.map(c => JSON.stringify(deal(c, 'solstice')))).size > 1);
});

test('selection, hints and claim mode do not commit a pair or lift the veil', () => {
  const game = new Reading(chambers[0], secret);
  game.select(0);
  game.select(2);
  game.select(2);
  game.select(8);
  game.confirm();
  assert.deepEqual(game.rows, []);
  ask(game, 3, 2);
  assert.deepEqual(game.rows, [{ pair: [2, 3], point: 3, mask: null }]);
  assert.deepEqual(game.possible, urns);
  game.select(5);
  game.select(1);
  game.select(4);
  assert.deepEqual(game.selected, [1, 4]);
  game.toggleClaim();
  assert.deepEqual(game.selected, []);
  game.toggleClaim();
  advise(game.chamber.spans, game.rows);
  game.unveil();
  assert.equal(game.rows[0].mask, null);
  ask(game, 4, 5);
  assert.deepEqual(game.rows.map(r => r.mask), ['black', null]);
  assert.deepEqual(game.possible, [1, 2]);
  ask(game, 2, 1);
  assert.deepEqual(game.rows.map(r => r.mask), ['black', 'white', null]);
  assert.equal(game.rows[2].point, 1);
  assert.equal(game.prize, 1000);
  assert.ok(game.canUnveil && game.claiming);
  game.toggleClaim();
  assert.ok(game.claiming);
  game.select(1);
  game.unveil();
  game.unveil();
  assert.equal(game.ready, false);
  assert.ok(game.paid && !game.canUnveil);
  assert.equal(game.rows[2].mask, 'black');
  assert.deepEqual(game.possible, [2]);
  game.select(2);
  game.confirm();
  assert.deepEqual(game.result, { choice: 2, crown: 2, won: true, prize: 500 });
});

test('a free claim after zero through three questions never reveals a hidden mask, win or lose', () => {
  for (let n = 0; n <= 3; n++) for (const choice of urns) {
    const game = new Reading(chambers[1], secret);
    for (let i = 0; i < n; i++) ask(game, 1, 2);
    if (!game.claiming) game.toggleClaim();
    game.select(choice);
    game.confirm();
    game.unveil();
    game.toggleClaim();
    ask(game, 1, 2);
    assert.equal(game.rows.length, n);
    assert.equal(game.result.choice, choice);
    assert.equal(game.result.prize, choice === 2 ? 2400 : 0);
    assert.equal(game.prize, 2400);
    if (n) assert.equal(game.rows.at(-1).mask, null);
  }
});

test('the recommended path identifies every crown in every chamber for all eight mask sequences', () => {
  for (const chamber of chambers) for (const crown of urns) for (let mask = 0; mask < 8; mask++) {
    const masks = [1, 2, 4].map(bit => bit & mask ? 'white' : 'black');
    const game = new Reading(chamber, { crown, masks });
    for (let i = 0; i < 3; i++) {
      const { pair } = advise(chamber.spans, game.rows);
      assert.ok(pair);
      ask(game, ...pair);
      assert.equal(game.rows[i].mask, null);
      assert.ok(game.possible.includes(crown));
    }
    const { sizes } = advise(chamber.spans, game.rows);
    if (game.possible.length > 1) {
      assert.deepEqual(sizes, [1, 1]);
      game.unveil();
    }
    assert.deepEqual(game.possible, [crown]);
    game.select(game.possible[0]);
    game.confirm();
    assert.ok(game.result.won);
  }
});

test('advice never uses the hidden pointer or assumes an unhelpful final comparison will solve it', () => {
  const { spans } = chambers[0];
  const row = { pair: [1, 2], point: 1, mask: null };
  assert.deepEqual(advise(spans, [row]), advise(spans, [{ ...row, point: 2 }]));
  const prior = { ...row, mask: 'black' };
  assert.deepEqual(advise(spans, [prior, prior, row]), { possible: [2, 3, 4, 5], sizes: [4] });
});

test('even after an arbitrary start, hints minimize the worst case across all hidden outcomes', () => {
  for (const { spans } of chambers) {
    const histories = [[]];
    for (const first of pairs) {
      histories.push([{ pair: first, point: first[0], mask: null }]);
      for (const point of first) for (const pending of pairs) {
        histories.push([
          { pair: first, point, mask: 'white' },
          { pair: pending, point: pending[0], mask: null },
        ]);
      }
    }
    for (const history of histories) {
      const { pair, possible, sizes } = advise(spans, history);
      if (possible.length === 1) {
        assert.equal(pair, undefined);
        continue;
      }
      // Compare independent binary splits at the geometric midpoints.
      function worst(next) {
        const cuts = history.filter(row => !row.mask).map(row => row.pair).concat([next]);
        const buckets = new Map();
        for (const n of possible) {
          const key = cuts.map(([a, b]) => 2 * spans[n - 1] < spans[a - 1] + spans[b - 1]).join();
          buckets.set(key, 1 + (buckets.get(key) ?? 0));
        }
        return Math.max(...buckets.values());
      }
      assert.equal(Math.max(...sizes), worst(pair));
      assert.equal(worst(pair), Math.min(...pairs.map(worst)));
    }
  }
});

test('keyboard uses typed characters on AZERTY, QWERTZ and Dvorak, not US letter positions', () => {
  for (const [key, code, action] of [
    ['&', 'Digit1', 1], ['é', 'Digit2', 2], ['3', 'Digit3', 3], ['4', 'Numpad4', 4],
    ['5', 'Digit1', 5], ['M', 'Semicolon', 'unveil'], ['c', 'KeyI', 'claim'],
    ['r', 'KeyO', 'retry'], ['P', 'KeyR', 'pause'], ['H', 'KeyJ', 'hint'],
    ['z', 'KeyY', undefined], ['y', 'KeyZ', undefined], ['j', 'KeyC', undefined],
    ['Enter', 'NumpadEnter', 'confirm'], [' ', 'Space', 'confirm'], ['?', 'Slash', 'help'],
  ]) {
    assert.equal(shortcut({ key, code }), action);
    for (const flag of ['ctrlKey', 'altKey', 'metaKey', 'isComposing']) {
      assert.equal(shortcut({ key, code, [flag]: true }), undefined);
    }
  }
});
