import test from 'node:test';
import assert from 'node:assert/strict';
import { Broadsheet, editions, fallbackTypeScale, narrow, wide } from '../public/src/features/mayor/press.js';

const ruler = Array.from({ length: Math.round((wide - narrow) / 0.2) + 1 }, (_, i) => narrow + i * 0.2);

// A proportional test face in em, independent of the browser's font loader.
function measure(word) {
  if (word === ' ') return 0.23;
  return [...word].reduce((n, c) => n + ('iftjl.,r'.includes(c) ? 0.29 : 'mwW'.includes(c) ? 0.8 : 0.51), 0);
}

function checkCopy(sheet) {
  const text = [...sheet.locked, ...sheet.loose]
    .map(({ lead, last }) => [lead, last].filter(Boolean).join(' ')).join(' ');
  assert.equal(text, sheet.edition.copy);
}

test('the rule wraps at a whole word, even on an exact fit', () => {
  const sheet = new Broadsheet({ copy: 'one two three four', width: 7.5, decree: 'TWO FOUR' }, s => s.length);
  sheet.setWidth(8.99);
  assert.deepEqual(sheet.loose.map(l => l.last), ['two', 'three', 'four']);
  sheet.setWidth(10);
  assert.deepEqual(sheet.loose.map(l => l.last), ['two', 'four']);
  sheet.setWidth(13);
  assert.deepEqual(sheet.loose.map(l => l.last), ['three', 'four']);
  sheet.setWidth(-1);
  assert.equal(sheet.width, narrow);
  sheet.setWidth(99);
  assert.equal(sheet.width, wide);
  checkCopy(sheet);
});

test('one setting delivers the entire first proclamation; later editions need live shifts', () => {
  for (const [i, edition] of editions.entries()) {
    const sheet = new Broadsheet(edition, measure);
    const settings = [];
    for (const width of ruler) {
      sheet.setWidth(width);
      checkCopy(sheet);
      if (sheet.loose.map(l => l.call).join(' ') === edition.decree) settings.push(sheet.width);
    }
    if (i) {
      assert.equal(settings.length, 0);
      continue;
    }
    assert.ok(settings.length >= 3);
    sheet.setWidth(settings[1]);
    assert.deepEqual(sheet.goal.map(() => sheet.read()), ['THE', 'GOAT', 'IS', 'MAYOR']);
    assert.equal(sheet.phase, 'won');
  }
});

test('each breath freezes just one line; keyboard-sized steps can set every word', () => {
  for (const edition of editions) {
    const sheet = new Broadsheet(edition, measure);
    for (const target of sheet.goal) {
      const locked = structuredClone(sheet.locked);
      for (const width of ruler) {
        sheet.setWidth(width);
        checkCopy(sheet);
        if (sheet.loose[0].call === target) break;
      }
      assert.deepEqual(sheet.locked, locked);
      assert.equal(sheet.read(), target);
      assert.equal(sheet.locked.length, locked.length + 1);
      checkCopy(sheet);
    }
    assert.equal(sheet.phase, 'won');
    assert.equal(sheet.read(), undefined);
    assert.deepEqual(sheet.loose, []);
    sheet.undo();
    assert.equal(sheet.phase, 'ready');
    assert.equal(sheet.read(), sheet.goal.at(-1));
    assert.equal(sheet.phase, 'won');
  }
});

test('narrow and wide fallback faces leave every call reachable, including FOR before frost', () => {
  for (const advance of [0.38, 0.52]) {
    const fallback = text => text.length * advance;
    const scale = fallbackTypeScale(fallback);
    for (const edition of editions) {
      const sheet = new Broadsheet(edition, word => fallback(word) * scale);
      for (const target of sheet.goal) {
        for (const width of ruler) {
          sheet.setWidth(width);
          if (sheet.loose[0].call === target) break;
        }
        assert.equal(sheet.read(), target);
        checkCopy(sheet);
      }
      assert.equal(sheet.phase, 'won');
    }
  }
});

test('a misprint stops reading; undo restores that breath without moving earlier type', () => {
  const sheet = new Broadsheet(editions[0], measure);
  sheet.setWidth(10.6);
  assert.equal(sheet.read(), 'THE');
  sheet.setWidth(wide);
  const lines = structuredClone(sheet.loose);
  assert.notEqual(sheet.read(), 'GOAT');
  assert.equal(sheet.phase, 'wrong');
  sheet.setWidth(narrow);
  assert.equal(sheet.width, wide);
  assert.equal(sheet.read(), undefined);
  sheet.undo();
  assert.equal(sheet.phase, 'ready');
  assert.deepEqual(sheet.loose, lines);
  assert.equal(sheet.locked[0].call, 'THE');
  sheet.undo();
  sheet.undo();
  assert.equal(sheet.width, 10.6);
  assert.equal(sheet.locked.length, 0);
  checkCopy(sheet);
});
