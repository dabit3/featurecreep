import assert from 'node:assert/strict';
import test from 'node:test';
import { Cloth, flood, PERIOD, WASH, PEEL } from '../public/src/features/batik/cloth.js';
import { motifs, SIZE, nearestThread } from '../public/src/features/batik/motifs.js';
import { Cursor, coordinates, patch, physical, shortcut } from '../public/src/features/batik/input.js';

const cell = (x, y) => y * SIZE + x;
const first = () => new Cloth(motifs[0]);

function trace(cloth, { points }, gap = 0) {
  cloth.start(points[0]);
  for (let i = 4; i < points.length - gap; i += 4) cloth.move(points[i]);
  if (!gap) cloth.move(points[0]);
}

test('a single open cell is the only path into an otherwise closed loop', () => {
  const wax = new Uint8Array(SIZE ** 2);
  for (let i = 110; i <= 220; i++) {
    wax[cell(110, i)] = wax[cell(220, i)] = wax[cell(i, 110)] = wax[cell(i, 220)] = 1;
  }
  const center = cell(165, 165), hole = cell(153, 110);
  assert.equal(flood(wax).time[center], 0);
  wax[hole] = 0;
  const { time, parent } = flood(wax);
  let found = false;
  for (let i = center; i >= 0; i = parent[i]) {
    assert.ok(time[i]);
    if (i === hole) found = true;
    if (parent[i] >= 0) {
      assert.ok(time[parent[i]] < time[i]);
      assert.ok([1, SIZE].includes(Math.abs(i - parent[i])));
    }
  }
  assert.ok(found && time[center] > time[hole]);
  assert.equal(time[hole + 1], 0);
});

test('fast freehand segments resist dye anywhere, independent of the guide', () => {
  const c = first();
  c.start({ x: 20, y: 25 });
  for (const [x, y] of [[135, 45], [170, 155], [20, 25]]) c.move({ x, y });
  c.advance(PERIOD);
  assert.equal(c.colors[cell(110, 76)], 0);
  assert.equal(c.colors[cell(210, 97)], 1);
  assert.equal(c.colors[cell(20, 25)], 0);
  assert.equal(c.grades.filter(g => g.sealed).length, 0);
});

test('a missed join reports the real gap, and a patch can be undone until the flood', () => {
  const c = first();
  const loop = c.active[0];
  trace(c, loop, 14);
  const { crack, sealed } = c.check()[0];
  assert.ok(crack && !sealed);
  const p = loop.points.at(-7);
  assert.ok(Math.hypot(crack.x - p.x, crack.y - p.y) < 6);
  const { points } = loop;
  c.start(points.at(-18));
  c.move(points[0]);
  assert.ok(c.check()[0].sealed);
  c.undo();
  assert.ok(c.preview[0].crack);
  c.advance(PERIOD);
  assert.equal(c.colors[cell(Math.floor(loop.x), Math.floor(loop.y))], 1);
  c.advance(WASH);
  assert.equal(c.canUndo, false);
  c.undo();
  assert.equal(c.strokes.length, 1);
});

test('the first pour starts the clock and washes begin exactly ten seconds apart', () => {
  const c = first();
  c.advance(90000);
  assert.equal(c.remaining, PERIOD);
  c.start({ x: 180, y: 180 });
  for (let stage = 0; stage < 3; stage++) {
    c.advance(c.remaining - 1);
    assert.equal(c.phase, 'drawing');
    c.advance(1);
    assert.equal(c.elapsed, PERIOD * (stage + 1));
    assert.equal(c.phase, 'washing');
    assert.equal(c.colors[cell(50, 60)], stage + 1);
    c.start({ x: 25, y: 25 });
    assert.equal(c.strokes.length, 1);
    c.advance(WASH);
  }
  assert.equal(c.phase, 'peeling');
  c.advance(PEEL);
  assert.equal(c.phase, 'finished');
  assert.equal(c.result().win, false);
  assert.equal(c.colors[cell(180, 180)], 0);
});

test('a long frame cannot skip a flood or give credit for untouched cloth', () => {
  const c = first();
  c.start({ x: 0, y: 0 });
  c.advance(50000);
  assert.equal(c.phase, 'finished');
  assert.equal(c.stage, 2);
  assert.equal(c.grades.length, 8);
  assert.equal(c.result().score, 0);
});

test('sealing everything in the first round cannot win a multicolour pattern', () => {
  const c = first();
  for (const loop of c.loops) trace(c, loop);
  c.advance(50000);
  assert.equal(c.result().sealed, 2);
  assert.equal(c.result().win, false);
});

for (const motif of motifs) {
  test(motif.name + ': every thread is on the cloth and the coloured target is attainable', () => {
    const c = new Cloth(motif);
    for (let stage = 0; stage < 3; stage++) {
      for (const loop of c.active) {
        assert.ok(loop.points.every(p => p.x > 6 && p.x < SIZE - 6 && p.y > 6 && p.y < SIZE - 6));
        trace(c, loop);
      }
      c.advance(c.remaining + WASH);
    }
    c.advance(PEEL);
    for (const { pixels, stage } of c.loops) assert.ok(pixels.every(i => c.colors[i] === stage));
    assert.deepEqual(c.result(), { score: 100, sealed: c.loops.length, win: true, master: true, leaks: 0 });
    assert.equal(c.phase, 'finished');
  });
}

test('the guide attracts nearby strokes only on the active pattern', () => {
  const c = first();
  const p = c.active[0].points[1];
  assert.ok(c.active[0].points.includes(nearestThread(c.active, { x: p.x + 1, y: p.y }, 6)));
  const other = c.loops.find(loop => loop.stage === 1).points[3];
  assert.equal(nearestThread(c.active, other, 6), other);
});

test('a dab at the breach is a real, undoable short wax stroke', () => {
  const c = first();
  trace(c, c.active[0], 20);
  const { crack } = c.check()[0];
  assert.ok(crack);
  assert.equal(patch(c, [{ x: 0, y: 0 }]), undefined);
  c.start(crack);
  const bridge = patch(c, c.strokes.at(-1).points);
  bridge.forEach(p => c.move(p));
  assert.ok(c.check()[0].sealed);
  c.undo();
  assert.deepEqual(c.preview[0].crack, crack);
});

test('a repair drag from the red mark stays a single freehand stroke, not a tap', () => {
  const c = first();
  const loop = c.active[0];
  trace(c, loop, 35);
  const { crack } = c.check()[0];
  assert.ok(patch(c, [crack]));
  c.start(crack);
  for (const p of loop.points.slice(-39)) c.move(p);
  c.move(loop.points[0]);
  c.move(crack);
  assert.equal(patch(c, c.strokes.at(-1).points), undefined);
  assert.ok(c.check()[0].sealed);
  c.undo();
  assert.deepEqual(c.preview[0].crack, crack);
});

test('keyboard layouts prefer the label then physical fallback and release by stable code', () => {
  assert.equal(shortcut({ key: 'Z', code: 'KeyW' }), 'undo');
  assert.equal(shortcut({ key: 'ц', code: 'KeyW' }), 'up');
  assert.equal(shortcut({ key: 'Unidentified', code: 'Space' }), 'pour');
  assert.equal(shortcut({ key: 'Enter' }), 'pour');
  assert.equal(physical({ key: 'g', code: 'KeyG' }), physical({ key: 'Γ', code: 'KeyG' }));
  assert.equal(physical({ key: 'W' }), physical({ key: 'w' }));
});

test('two keys can hold wax together and guide steering can seal each loop on time', () => {
  const c = first();
  const cursor = new Cursor(c);
  cursor.held.set('Space', 'pour');
  cursor.held.set('Enter', 'pour');
  cursor.held.delete('Space');
  assert.ok(cursor.pouring);
  cursor.held.set('ArrowLeft', 'left');
  for (let stage = 0; stage < 3; stage++) {
    for (const loop of c.active) {
      cursor.guide();
      assert.equal(cursor.loop, loop);
      c.start(cursor.point);
      for (let ms = 0; ms < 1500; ms += 16) {
        c.move(cursor.step(16));
        c.advance(16);
      }
      c.check();
    }
    assert.equal(c.preview.filter(g => g.sealed).length, c.active.length);
    c.advance(c.remaining + WASH);
  }
  cursor.held.delete('Enter');
  assert.ok(!cursor.pouring);
  assert.ok(c.result().master);
});

test('touch coordinates scale from the real fabric and clamp at captured edges', () => {
  const rect = { left: 30, top: 20, width: 300, height: 300 };
  assert.deepEqual(coordinates({ clientX: 180, clientY: 170 }, rect), { x: 180, y: 180 });
  assert.deepEqual(coordinates({ clientX: 0, clientY: 600 }, rect), { x: 0, y: 359.99 });
});
