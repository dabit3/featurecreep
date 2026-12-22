import test from 'node:test';
import assert from 'node:assert/strict';
import { Voyage, at, charts, course, distance, signatureTrack } from '../public/src/features/river/voyage.js';
import { writeName } from '../public/src/features/river/lettering.js';
import { Chart } from '../public/src/features/river/chart.js';

const advance = (game, seconds, steady = false) => {
  for (let frame = 0; frame < seconds * 60; frame++) game.step(1 / 60, steady);
};
const stroke = coords => coords.map(([x, y]) => ({ x, y }));

function horizontalChart() {
  return Object.assign(Object.create(Chart.prototype), {
    w: 1000, h: 480, unit: 1,
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 480 }) },
    project: point => point,
  });
}

test('off-center nib grabs preserve the drag offset but snap directly to the pier', () => {
  const game = new Voyage();
  const chart = horizontalChart();
  const grab = (clientX, clientY, offset) => chart.coords({ clientX, clientY }, game, offset);
  assert.deepEqual(grab(208, 273, { x: 30, y: 0 }), { x: 238, y: 273 });
  game.draw(436, 273);
  game.sign();
  game.launch(signatureTrack([stroke([[50, 220], [200, 220]])]));
  advance(game, 2);
  const pier = grab(836, 273, { x: 0, y: 30 });
  assert.deepEqual(pier, { x: 836, y: 273 });
  game.draw(pier.x, pier.y);
  advance(game, 5);
  assert.equal(game.phase, 'home');
  assert.equal(game.signatures.length, 1);
});

test('snapping from the lower edge of the landing does not count as a drawn hairpin', () => {
  const game = new Voyage(1);
  for (const goal of [...game.chart.drops, [743, 172], [810, 229], [813, 253]]) {
    game.draw(...goal);
    if (!game.ink) {
      game.sign();
      game.launch(signatureTrack([stroke([[50, 220], [200, 220]])]));
      advance(game, 2);
      game.draw(...goal);
    }
  }
  const pier = horizontalChart().coords({ clientX: 819, clientY: 236 }, game, { x: -5, y: 25 });
  assert.deepEqual(pier, { x: 841, y: 193 });
  game.draw(pier.x, pier.y);
  advance(game, 8);
  assert.equal(game.phase, 'home');
});

test('a straight stroke skimming the cottage roof is not redirected back to the pier', () => {
  const game = new Voyage();
  const chart = horizontalChart();
  for (const point of [[550, 273], [776, 266]]) {
    game.draw(...point);
    game.sign();
    game.launch(signatureTrack([stroke([[50, 220], [200, 220]])]));
    advance(game, 2);
  }
  game.draw(810, 130);
  const target = chart.coords({ type: 'pointermove', clientX: 814, clientY: 114 }, game);
  game.draw(target.x, target.y);
  assert.equal(game.impact, undefined);
  assert.ok(distance(game.nib, { x: 814, y: 114 }) < .01);
});

test('tapping the cottage roof aims at the pier while a nib grab stays put', () => {
  const game = new Voyage();
  const chart = horizontalChart();
  for (const point of [[550, 273], [748, 118]]) {
    game.draw(...point);
    game.sign();
    game.launch(signatureTrack([stroke([[50, 220], [200, 220]])]));
    advance(game, 2);
  }
  for (const clientY of [135, 170]) {
    const point = chart.coords({ type: 'pointermove', clientX: 825, clientY }, game);
    game.draw(point.x, point.y);
  }
  const press = clientY => chart.coords({ type: 'pointerdown', clientX: 825, clientY }, game);
  assert.ok(distance(press(170), game.nib) < .01);
  const target = press(115);
  game.draw(target.x, target.y);
  advance(game, 8);
  assert.equal(game.phase, 'home');
});

test('tapping a distant pier cannot bypass a hairpin', () => {
  const game = new Voyage();
  game.draw(584, 273);
  game.sign();
  game.launch(signatureTrack([stroke([[50, 220], [200, 220]])]));
  advance(game, 2);
  for (const point of [[617, 219], [637, 198], [674, 204], [674, 273], [639, 273]]) {
    game.draw(...point);
  }
  assert.equal(game.impact, undefined);
  const target = horizontalChart().coords({ type: 'pointerdown', clientX: 895, clientY: 206 }, game);
  assert.deepEqual(target, { x: 836, y: 273 });
  game.draw(target.x, target.y);
  advance(game, 8);
  assert.equal(game.impact, 'turn');
  assert.equal(game.phase, 'wet');
});

test('only drawn distance consumes ink, and the last pool dries under a stopped boat', () => {
  const game = new Voyage();
  const initial = game.map.boat;
  advance(game, 20);
  assert.equal(game.phase, 'ready');
  assert.equal(game.map.boat, initial);
  game.draw(game.nib.x + 120, game.nib.y);
  assert.equal(game.ink, game.chart.capacity - 120);
  advance(game, .8);
  assert.ok(game.map.boat > initial);
  assert.ok(game.map.dry > 0 && game.map.dry < game.map.boat);
  advance(game, 12);
  assert.equal(game.stalled, true);
  assert.equal(game.map.boat, game.map.dry);
  const nib = game.nib;
  game.draw(...game.chart.pier);
  assert.equal(game.nib, nib);
  game.sign();
  game.launch(signatureTrack(writeName('Pip')));
  advance(game, 10, true);
  assert.equal(game.phase, 'draw');
  assert.ok(game.map.dry < game.map.boat);
  assert.equal(game.canDraw, true);
});

test('no ink, canceled signatures and premature drawing cannot skip a refill', () => {
  const game = new Voyage();
  game.draw(...game.chart.pier);
  assert.equal(game.ink, 0);
  const nib = game.nib;
  game.draw(...game.chart.pier);
  assert.equal(game.nib, nib);
  game.sign();
  game.launch(signatureTrack([[{ x: 0, y: 0 }]]));
  assert.equal(game.phase, 'write');
  game.cancel();
  assert.equal(game.ink, 0);
  game.sign();
  const course = signatureTrack(writeName('Pip'));
  game.launch(course);
  advance(game, .35);
  assert.ok(game.level > 0 && game.level < 1);
  advance(game, 2, true);
  assert.equal(game.level, 1);
  assert.equal(game.phase, 'sail');
  game.cancel();
  game.draw(...game.chart.pier);
  game.sign();
  assert.equal(game.nib, nib);
  assert.equal(game.track, course);
  assert.equal(game.signatures.length, 0);
  advance(game, 7, true);
  assert.equal(course.boat, course.points.at(-1).s);
  assert.equal(game.signatures[0].points, course.points);
  assert.equal(game.phase, 'draw');
});

test('a looping autograph is sailed in stroke order; the second visit to the crossing needs a steady hand', () => {
  const autograph = [stroke([[200, 100], [650, 300], [640, 100], [200, 300]])];
  const track = signatureTrack(autograph);
  assert.ok(track.hazards[0].s > 700);
  const crossing = track.hazards[0];
  assert.ok(track.points.some(p => crossing.s - p.s > 400 && distance(crossing, p) < 5));
  const game = new Voyage();
  game.sign();
  game.launch(track);
  advance(game, 2.2);
  assert.ok(track.boat < crossing.s);
  assert.equal(game.phase, 'sail');
  advance(game, 4);
  assert.equal(game.phase, 'wet');
  assert.equal(track.boat, crossing.s);
  assert.equal(game.impact, 'splash');
  assert.equal(game.signatures.length, 0);
  assert.ok(distance(at(track.points, track.boat), crossing) < 1);
});

test('broad curves sail unaided, unlike a tight reversal or crossing', () => {
  const smooth = stroke([[100, 200], [335, 200], [450, 210], [600, 160], [800, 120]]);
  const reversal = stroke([[100, 250], [300, 250], [120, 260]]);
  for (const [line, expected] of [[smooth, 'draw'], [reversal, 'wet']]) {
    const game = new Voyage();
    game.sign();
    game.launch(signatureTrack([line]));
    advance(game, 6);
    assert.equal(game.phase, expected);
  }
  assert.equal(signatureTrack([[], stroke([[0, 0], [0, 2]])]), null);
  assert.equal(signatureTrack([stroke([[0, 0], [6700, 300]])]), null);
});

test('a keyboard nickname becomes a bounded, continuous and navigable stroke', () => {
  assert.deepEqual(writeName(' 42!'), []);
  assert.deepEqual(writeName('Éva'), writeName('eva'));
  assert.deepEqual(writeName('abcdefghijklmnop'), writeName('abcdefghijkl'));
  for (const text of ['Pip', 'abcdefghijkl', 'mnopqrstuvwx', 'yz', 'a', 'jjjjjjjjjjjj']) {
    const course = signatureTrack(writeName(text));
    assert.ok(course.points.length > 10);
    assert.ok(course.points.every(p => p.x > 50 && p.x < 950 && p.y > 70 && p.y < 430));
    const game = new Voyage();
    game.sign();
    game.launch(course);
    advance(game, 13, true);
    assert.equal(game.phase, 'draw');
    assert.equal(game.signatures.length, 1);
    assert.equal(game.nextHazard, course.hazards.length);
  }
});

test('jumping the nib over wax, rocks or a hairpin cannot bypass a wet landing', () => {
  for (const [index, target, impact] of [[0, [507, 435], 'wax'], [1, [700, 304], 'shoal'], [0, [55, 273], 'turn']]) {
    const game = new Voyage(index);
    game.draw(...target);
    assert.equal(game.impact, impact);
    game.sign();
    assert.equal(game.phase, 'draw');
    advance(game, 6);
    assert.equal(game.phase, 'wet');
  }
});

for (const [index, chart] of charts.entries()) {
  test(chart.name + ' has a dry three-drop route at the minimum refill count', () => {
    const game = new Voyage(index);
    const [x, y] = chart.start;
    const [px, py] = chart.pier;
    assert.ok(Math.hypot(px - x, py - y) - 44 > chart.capacity * (index + 1));
    for (const goal of course(chart).slice(1)) {
      game.draw(...goal);
      if (!game.ink) {
        game.sign();
        game.launch(signatureTrack(writeName('Pip')));
        advance(game, 9.5, true);
        game.draw(...goal);
      }
    }
    advance(game, 8);
    assert.equal(game.phase, 'home');
    assert.equal(game.gold.size, 3);
    assert.equal(game.signatures.length, index + 1);
    assert.equal(game.map.boat, game.nib.s);
  });

  test(chart.name + ' dotted curves stay clear of rocks and wax', () => {
    const waypoints = course(chart);
    for (let i = 1; i < waypoints.length; i++) {
      const [x, y] = waypoints[i - 1], [u, v] = waypoints[i];
      for (let j = 0; j <= 100; j++) {
        const t = j / 100, s = 1 - t;
        const px = s ** 3 * x + 3 * s * t * (x + u) / 2 + t ** 3 * u;
        const py = s * s * (1 + 2 * t) * y + t * t * (1 + 2 * s) * v;
        for (const [a, b, radius] of chart.shoals) {
          assert.ok(Math.hypot(px - a, py - b) > radius + 9);
        }
      }
    }
  });
}
