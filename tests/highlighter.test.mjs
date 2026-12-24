import test from 'node:test';
import assert from 'node:assert/strict';
import { Leaf, BLOTTING_TIME, FLIP_TIME, WIDTH, mirror } from '../public/src/features/highlighter/leaf.js';

// Each waypoint continues from the nib, not the moving head. No forced pickups.
const routes = [
  [
    [[151, 370, 'soft'], [151, 486], [430, 218], [689, 483]],
    [[154, 282], [423, 510], [684, 206]],
  ],
  [
    [[142, 504, 'soft'], [390, 373, 'soft'], [553, 380, 'soft'], [692, 508], [457, 187]],
    [[147, 194], [415, 220], [412, 388], [510, 599], [692, 535]],
  ],
  [
    [[250, 55], [680, 60], [679, 186], [439, 295, 'soft'], [285, 311], [148, 328, 'soft'],
      [290, 341, 'soft'], [455, 341], [530, 418], [622, 530, 'soft']],
    [[188, 493], [412, 426], [431, 189], [683, 189], [686, 350]],
  ],
];

for (const [index, pages] of routes.entries()) {
  test(`chapter ${index + 1}: both sides can be read before the page turns without a blot`, () => {
    const times = [];
    for (const dt of [1 / 120, 1 / 30, 1]) {
      const found = [];
      const leaf = new Leaf(index, (name, f) => {
        if (name === 'fact') found.push(f.id);
        if (name === 'clip' || name === 'soak') assert.fail(name);
      });
      for (const [side, strokes] of pages.entries()) {
        if (side) {
          assert.equal(leaf.count, 3);
          assert(leaf.clear);
          leaf.flip();
          leaf.tick(FLIP_TIME);
        }
        assert.equal(leaf.side, side);
        for (const [x, y, ink] of strokes) {
          leaf.bright = ink !== 'soft';
          leaf.draw({ x, y });
          assert.deepEqual(leaf.tip, { x, y });
        }
        while (leaf.route.length) leaf.tick(dt);
      }
      assert.deepEqual(found, [1, 2, 3, 4, 5, 6]);
      assert.equal(leaf.phase, 'won');
      assert(leaf.seconds > 0);
      times.push(leaf.seconds);
      leaf.tick(100);
      leaf.flip();
      assert.equal(leaf.phase, 'won');
      assert.equal(leaf.seconds, times.at(-1));
    }
    assert(Math.max(...times) - Math.min(...times) < 1);
  });
}

test('starting at Pip abandons a queued loop even when the tip is nearby', () => {
  const leaf = new Leaf();
  leaf.draw(leaf.facts[0]);
  leaf.draw({ x: 116, y: 115 });
  leaf.draw(leaf.worm, true);
  leaf.draw({ x: 280, y: 95 });
  assert.equal(leaf.ink[0].length, 3);
  assert.equal(leaf.route.length, 1);
  leaf.tick(5);
  assert.deepEqual(leaf.worm, { x: 280, y: 95 });
  assert.equal(leaf.count, 0);
});

test('a bright drag soaks the entire mirrored crossing, not just its endpoints', () => {
  const leaf = new Leaf();
  const fern = leaf.facts[0], mushroom = leaf.facts[5];
  leaf.bright = true;
  assert.equal(leaf.preview(fern).risk, mushroom);
  assert(!mushroom.soaked);
  leaf.draw(fern);
  assert(mushroom.soaked);
  assert(!fern.collected);
  leaf.tick(3);
  assert(fern.collected);
  leaf.flip();
  leaf.tick(FLIP_TIME);
  assert.deepEqual(leaf.worm, mirror(fern));
  leaf.draw(mushroom);
  leaf.tick(2);
  assert(!mushroom.collected);
  assert(!fern.soaked, 'a checked fact stays checked');
  const before = leaf.seconds;
  leaf.blot();
  assert.equal(leaf.seconds, before - BLOTTING_TIME);
  assert(!mushroom.soaked);
  assert(mushroom.collected, 'uncovering a fact under the worm lets it read');
  assert(leaf.ink.flat().every(s => !s.bright));
  leaf.blot();
  assert.equal(leaf.seconds, before - BLOTTING_TIME);
});

test('bright attracts from farther away, moves faster and can bleed in either direction', () => {
  const soft = new Leaf(), bright = new Leaf();
  bright.bright = true;
  for (const leaf of [soft, bright]) {
    leaf.draw({ x: 145, y: 426 });
    leaf.tick(2);
  }
  assert(bright.worm.y > soft.worm.y);
  soft.tick(5);
  assert.equal(soft.count, 0);
  assert.equal(bright.count, 1);
  assert(soft.facts.every(f => !f.soaked));
  soft.flip(true);
  soft.bright = true;
  soft.draw({ x: WIDTH - 151, y: 485 });
  assert(soft.facts[0].soaked);
  assert.equal(soft.count, 0);
});

test('the pen needs clearance outside the printed clips and mirrored facts', () => {
  const leaf = new Leaf();
  assert.equal(leaf.preview({ x: 385, y: 390 }).block, leaf.clips[0][0]);
  assert(!leaf.preview({ x: 385, y: 389 }).block);
  leaf.bright = true;
  assert.equal(leaf.preview({ x: 156, y: 137 }).risk, leaf.facts[5]);
  assert(!leaf.preview({ x: 156, y: 136 }).risk);
});

test('a clip truncates a long stroke but lets the pen leave the point of impact', () => {
  const leaf = new Leaf();
  leaf.draw(leaf.facts[0]);
  const clip = leaf.clips[0][0];
  const target = { x: 629, y: 342 };
  assert.equal(leaf.preview(target).block, clip);
  leaf.draw(target);
  assert(leaf.tip.x < clip.x);
  leaf.draw({ x: 300, y: 594 });
  assert.equal(leaf.tip.y, 594);
  leaf.tick(20);
  assert.equal(leaf.count, 1);
});

test('flipping cancels unfinished motion, not ink, and never strands the worm under metal', () => {
  const leaf = new Leaf();
  const spot = mirror(leaf.clips[1][0]);
  leaf.draw(spot);
  leaf.tick(10);
  assert.deepEqual(leaf.worm, spot);
  leaf.draw({ x: 500, y: 382 });
  leaf.flip();
  leaf.flip();
  leaf.draw({ x: 150, y: 152 });
  assert.equal(leaf.route.length, 0);
  assert.equal(leaf.ink[0].length, 2);
  leaf.tick(FLIP_TIME);
  assert.equal(leaf.side, 1);
  assert(!leaf.preview(leaf.worm).block);
  leaf.draw(leaf.facts[3]);
  leaf.tick(3);
  assert(leaf.facts[3].collected);
});

test('reduced motion skips animation but pays the same turn time, even at timeout', () => {
  for (const remaining of [3, .6, .2]) {
    const normal = new Leaf(), reduced = new Leaf();
    for (const leaf of [normal, reduced]) {
      leaf.draw({ x: 130, y: 150 });
      leaf.tick(leaf.seconds - remaining);
      leaf.flip(leaf === reduced);
    }
    normal.tick(FLIP_TIME);
    assert.equal(reduced.turn, null);
    assert.equal(reduced.phase, remaining > FLIP_TIME ? 'reading' : 'lost');
    assert.equal(reduced.seconds, normal.seconds);
    assert.equal(reduced.side, normal.side);
    assert.deepEqual(reduced.worm, normal.worm);
  }
});

test('scouting is free; pause freezes a turn; timeout stops the worm and retry is clean', () => {
  const leaf = new Leaf(2);
  leaf.flip();
  leaf.tick(95);
  leaf.flip(true);
  assert.equal(leaf.seconds, 30);
  leaf.draw({ x: 145, y: 310 });
  leaf.tick(0.1);
  leaf.flip();
  leaf.paused = true;
  const paused = JSON.stringify(leaf);
  leaf.tick(88);
  leaf.blot();
  leaf.draw({ x: 150, y: 330 });
  assert.equal(JSON.stringify(leaf), paused);
  leaf.paused = false;
  leaf.tick(29.85);
  const head = leaf.worm;
  leaf.draw(leaf.facts[5]);
  leaf.tick(2);
  assert.equal(leaf.phase, 'lost');
  assert.equal(leaf.seconds, 0);
  assert(Math.hypot(leaf.worm.x - head.x, leaf.worm.y - head.y) < 4);
  const retry = new Leaf(leaf.index);
  assert.equal(retry.count, 0);
  assert.equal(retry.seconds, 30);
  assert.equal(retry.side, 0);
  assert.equal(retry.phase, 'ready');
});
