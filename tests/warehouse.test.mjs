import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, bays, deck, height, travel } from '../public/src/features/warehouse/shift.js';
import { createCopilot, createRobotServer } from '../public/src/features/warehouse/copilot.js';
import { createArm } from '../public/src/features/warehouse/arm.js';
import { createPartner } from '../public/src/features/warehouse/partner.js';
import { gameForUrl } from '../public/src/features/games.js';

test('the new default keeps the warehouse, older games and shared scans routable', () => {
  const game = path => gameForUrl(new URL(path, 'https://www.featurecreep.fun/'));
  assert.equal(game('/'), 'ketchup-physics');
  assert.equal(game('/?game=unknown'), 'ketchup-physics');
  assert.equal(game('/?game=ketchup-physics'), 'ketchup-physics');
  assert.equal(game('/?game=wonky-cart'), 'wonky-cart');
  assert.equal(game('/?game=static-cling'), 'static-cling');
  assert.equal(game('/?game=homework-transfer'), 'homework-transfer');
  assert.equal(game('/?game=snow-globe-mayor'), 'snow-globe-mayor');
  assert.equal(game('/?game=batik-flood'), 'batik-flood');
  assert.equal(game('/?game=shifting-shards'), 'shifting-shards');
  assert.equal(game('/?game=counting-sheep'), 'counting-sheep');
  assert.equal(game('/?game=geometry-affinity'), 'geometry-affinity');
  assert.equal(game('/?game=fridge-magnet-shuffle'), 'fridge-magnet-shuffle');
  assert.equal(game('/?game=mist-mirror-lake'), 'mist-mirror-lake');
  assert.equal(game('/?game=highlighter-maze'), 'highlighter-maze');
  assert.equal(game('/?game=ramen-rescue'), 'ramen-rescue');
  assert.equal(game('/?game=spiral-stairlift'), 'spiral-stairlift');
  assert.equal(game('/?game=windshield-ferry'), 'windshield-ferry');
  assert.equal(game('/?game=sound-thief'), 'sound-thief');
  assert.equal(game('/?game=wayang-be-the-shadow'), 'wayang-be-the-shadow');
  assert.equal(game('/?game=last-coin-teddy'), 'last-coin-teddy');
  assert.equal(game('/?game=panorama-dachshund'), 'panorama-dachshund');
  assert.equal(game('/?game=orbital-relay'), 'orbital-relay');
  assert.equal(game('/?game=shadow-barber'), 'shadow-barber');
  assert.equal(game('/?game=growing-cursor'), 'growing-cursor');
  assert.equal(game('/?game=silver-sponsor'), 'silver-sponsor');
  assert.equal(game('/?game=terrible-glue'), 'terrible-glue');
  assert.equal(game('/?game=slice'), 'slice');
  assert.equal(game('/?game=butter-eight'), 'butter-eight');
  assert.equal(game('/?game=teaspoon-regatta'), 'teaspoon-regatta');
  assert.equal(game('/?game=one-stamp'), 'one-stamp');
  assert.equal(game('/?game=the-masked-oracle'), 'the-masked-oracle');
  assert.equal(game('/?game=three-minutes-to-noon'), 'three-minutes-to-noon');
  assert.equal(game('/?game=four-lanterns'), 'four-lanterns');
  assert.equal(game('/?game=five-fries'), 'five-fries');
  assert.equal(game('/?game=shade-courier'), 'shade-courier');
  assert.equal(game('/?game=recoil-rescue'), 'recoil-rescue');
  assert.equal(game('/?game=music-box-moon'), 'music-box-moon');
  assert.equal(game('/?game=left-hand-line-manager'), 'left-hand-line-manager');
  assert.equal(game('/?game=orange-on-tiptoe'), 'orange-on-tiptoe');
  assert.equal(game('/?game=woodpecker-pinball'), 'woodpecker-pinball');
  assert.equal(game('/?game=ice-cream-atlas'), 'ice-cream-atlas');
  assert.equal(game('/?game=crow-shift'), 'crow-shift');
  assert.equal(game('/?game=the-last-elevator-button'), 'the-last-elevator-button');
  assert.equal(game('/?game=north-is-a-teaspoon'), 'north-is-a-teaspoon');
  assert.equal(game('/?game=the-pin-that-holds-tuesday'), 'the-pin-that-holds-tuesday');
  assert.equal(game('/?game=ghost-for-sale'), 'ghost-for-sale');
  assert.equal(game('/?game=one-musical-rest'), 'one-musical-rest');
  assert.equal(game('/?game=birthday-candle-escape'), 'birthday-candle-escape');
  assert.equal(game('/?game=hiccup-museum'), 'hiccup-museum');
  assert.equal(game('/?game=knitted-road'), 'knitted-road');
  assert.equal(game('/?game=museum-of-borrowed-colors'), 'museum-of-borrowed-colors');
  assert.equal(game('/?game=table-seven'), 'table-seven');
  assert.equal(game('/?game=the-goat-is-mayor'), 'the-goat-is-mayor');
  assert.equal(game('/?game=snow-globe-school-buses'), 'snow-globe-school-buses');
  assert.equal(game('/?game=exit-signs'), 'exit-signs');
  assert.equal(game('/?game=dewdrop-navigation'), 'dewdrop-navigation');
  assert.equal(game('/?game=pelican-lost-and-found'), 'pelican-lost-and-found');
  assert.equal(game('/?game=signature-river'), 'signature-river');
  assert.equal(game('/?game=shared-tuesday'), 'shared-tuesday');
  assert.equal(game('/?game=moon-counterweight'), 'moon-counterweight');
  assert.equal(game('/?game=two-cuts-one-tilt'), 'two-cuts-one-tilt');
  assert.equal(game('/?game=dead-heat'), 'dead-heat');
  assert.equal(game('/?game=typo-crane'), 'typo-crane');
  assert.equal(game('/?game=postage-planet'), 'postage-planet');
  assert.equal(game('/?game=sandcastle-forecast'), 'sandcastle-forecast');
  assert.equal(game('/?game=elevator-treaty'), 'elevator-treaty');
  assert.equal(game('/?game=three-sips'), 'three-sips');
  assert.equal(game('/?game=octopus-mail'), 'octopus-mail');
  assert.equal(game('/?game=accordion-penalties'), 'accordion-penalties');
  assert.equal(game('/?game=fox-on-the-keys'), 'fox-on-the-keys');
  assert.equal(game('/?game=punctured-moon'), 'punctured-moon');
  assert.equal(game('/?game=one-battery'), 'one-battery');
  assert.equal(game('/?game=teapot-lighthouse'), 'teapot-lighthouse');
  assert.equal(game('/?game=one-spool'), 'one-spool');
  assert.equal(game('/?game=eclipse-smuggler'), 'eclipse-smuggler');
  assert.equal(game('/?game=strawberry-clock'), 'strawberry-clock');
  assert.equal(game('/?game=three-shushes'), 'three-shushes');
  assert.equal(game('/?game=record-skater'), 'record-skater');
  assert.equal(game('/?game=two-splashes'), 'two-splashes');
  assert.equal(game('/?game=unzip-the-moon'), 'unzip-the-moon');
  assert.equal(game('/?game=car-window-parkour'), 'car-window-parkour');
  assert.equal(game('/?game=last-second-swap'), 'last-second-swap');
  assert.equal(game('/?game=piano-lily-pads'), 'piano-lily-pads');
  assert.equal(game('/?game=antipode-rescue'), 'antipode-rescue');
  assert.equal(game('/?game=re-entry-burrito'), 're-entry-burrito');
  assert.equal(game('/?game=orbital-railway'), 'orbital-railway');
  assert.equal(game('/?game=dual-window-wormhole'), 'dual-window-wormhole');
  assert.equal(game('/?game=peekaboo-planet'), 'peekaboo-planet');
  assert.equal(game('/?game=breadcrumb-trail'), 'breadcrumb-trail');
  assert.equal(game('/?game=last-pixel'), 'last-pixel');
  assert.equal(game('/?game=the-604'), 'the-604');
  assert.equal(game('/?game=moon-reflection'), 'moon-reflection');
  assert.equal(game('/?game=physics-market'), 'physics-market');
  assert.equal(game('/?game=tow-a-sunrise'), 'tow-a-sunrise');
  assert.equal(game('/?game=stitch-the-planet'), 'stitch-the-planet');
  assert.equal(game('/?game=the-cat-outside-the-universe'), 'the-cat-outside-the-universe');
  assert.equal(game('/?game=the-universe-has-one-outlet'), 'the-universe-has-one-outlet');
  assert.equal(game('/?game=sinking-stash'), 'sinking-stash');
  assert.equal(game('/?game=bottled-sounds'), 'bottled-sounds');
  assert.equal(game('/?game=bureaucracy-boss'), 'bureaucracy-boss');
  assert.equal(game('/?game=ocean-moon-rescue'), 'ocean-moon-rescue');
  assert.equal(game('/?game=ufo-driving-test'), 'ufo-driving-test');
  assert.equal(game('/?game=the-floor-has-a-return-policy'), 'the-floor-has-a-return-policy');
  assert.equal(game('/?game=reel-in-devin'), 'reel-in-devin');
  assert.equal(game('/?game=asteroid-fetch'), 'asteroid-fetch');
  assert.equal(game('/?game=time-loop-junkyard'), 'time-loop-junkyard');
  assert.equal(game('/?game=99-percent-runway'), '99-percent-runway');
  assert.equal(game('/?game=intergalactic-movers'), 'intergalactic-movers');
  assert.equal(game('/?game=five-seconds-behind'), 'five-seconds-behind');
  assert.equal(game('/?game=outrun-the-light'), 'outrun-the-light');
  assert.equal(game('/?game=dont-wake-the-moon'), 'dont-wake-the-moon');
  assert.equal(game('/?game=salvage-planet'), 'salvage-planet');
  assert.equal(game('/?game=vampire-beach-wedding'), 'vampire-beach-wedding');
  assert.equal(game('/?game=fragile-mars-delivery'), 'fragile-mars-delivery');
  assert.equal(game('/?game=rewind-the-room'), 'rewind-the-room');
  assert.equal(game('/?game=gravity-day-job'), 'gravity-day-job');
  assert.equal(game('/?game=night-shift'), 'night-shift');
  assert.equal(game('/?game=gravity-day-job#space=X_b-9'), 'irl-spaces');
  assert.equal(game('/?game=marsbound'), 'marsbound');
  assert.equal(game('/?game=irl-spaces'), 'irl-spaces');
  assert.equal(game('/#space=X_b-9'), 'irl-spaces');
  assert.equal(game('/?game=marsbound#space=X_b-9'), 'irl-spaces');
});

function run(shift, seconds, fps = 60) {
  const partner = createCopilot(shift);
  for (let i = 0; i < seconds * fps; i++) {
    shift.step(1 / fps);
    partner();
  }
}

test('the clock starts on a valid pickup; tool, load and route interlocks hold', () => {
  const shift = new Shift();
  shift.step(12);
  assert.equal(shift.seconds, 90);
  assert.ok(shift.command('move', 1));
  assert.ok(shift.command('move', -1));
  assert.ok(shift.command('tool', 'laser'));
  assert.equal(shift.command('tool', 'vacuum'), null);
  assert.match(shift.command('move', 0), /clamp/);
  assert.equal(shift.started, false);
  shift.command('tool', 'clamp');
  assert.equal(shift.command('move', 0), null);
  assert.ok(shift.command('tool', 'vacuum'));
  assert.ok(shift.command('release'));
  run(shift, 2);
  assert.equal(shift.phase, 'carry');
  assert.equal(shift.lastTool, 'inspect_cargo');
  assert.equal(shift.telemetry().payload_kg, 84);
  assert.equal(shift.grip, 1);
  assert.equal(shift.y, travel);
  assert.match(shift.command('move', 1), /Wrong route/);
  assert.equal(shift.command('move', 2), null);
  run(shift, 1.85);
  assert.equal(shift.locked, true);
  assert.equal(shift.command('release'), null);
  assert.ok(shift.command('release'));
  run(shift, 3);
  assert.equal(shift.tasks, 3);
  assert.equal(shift.shipped, 1);
  assert.equal(shift.mass, 84);
  assert.equal(shift.job.tool, 'vacuum');
  assert.equal(shift.idle, true);
});

test('manual inspection is required solo; an early release leaves alignment to the crew', () => {
  const s = new Shift();
  s.command('partner', 'off');
  s.command('move', 0);
  run(s, 2);
  assert.equal(s.scanned, false);
  assert.ok(s.command('move', 2));
  assert.equal(s.command('inspect'), null);
  s.command('move', 2);
  s.step(1.2);
  assert.equal(s.locked, false);
  assert.equal(s.command('release'), null);
  s.step(3);
  assert.equal(s.tasks, 2);
  assert.equal(s.perfect, 0);
});

test('telemetry is a snapshot; in-process MCP rejects unavailable or unsafe tools', () => {
  const s = new Shift();
  const server = createRobotServer(s);
  const send = (method, params) => server({ jsonrpc: '2.0', id: 7, method, params });
  assert.ok(send('tools/list').error);
  assert.equal(send('initialize').result.serverInfo.name, 'orbital-freight-sim');
  send('notifications/initialized');
  assert.equal(send('tools/list').result.tools.length, 3);
  const state = send('tools/call', { name: 'read_telemetry' }).result.structuredContent;
  assert.equal(state.mode, 'ready');
  state.tcp_m[0] = 999;
  assert.notEqual(state.tcp_m[0], s.x);
  assert.equal(send('tools/call', { name: 'release_load' }).result.isError, true);
  assert.ok(send('tools/call', { name: 'unknown' }).error);
  assert.ok(send('tools/call', { name: 'inspect_cargo', arguments: { speed: 25 } }).error);
  assert.ok(send('invalid').error);
});

test('repeating the destination before relay alignment cannot lose the bonus', () => {
  const s = new Shift();
  s.command('partner', 'relay');
  s.command('move', 0);
  run(s, 2);
  s.command('move', 2);
  s.step(1.2);
  assert.equal(s.phase, 'align');
  assert.ok(s.command('release'));
  assert.equal(s.phase, 'align');
  run(s, 3);
  assert.equal(s.tasks, 3);
});

test('relay inspects and releases autonomously, even with slow updates', () => {
  for (const fps of [6, 30, 60]) {
    const s = new Shift();
    s.command('partner', 'relay');
    for (let i = 0; i < 7; i++) {
      assert.notEqual(s.job.from, s.job.to);
      assert.equal(s.command('tool', s.job.tool), null);
      s.command('move', s.job.from);
      run(s, 2.2, fps);
      assert.equal(s.scanned, true);
      s.command('move', s.job.to);
      run(s, 4.4, fps);
      assert.equal(s.tasks, (i + 1) * 3);
      assert.equal(s.lastTool, 'release_load');
      assert.equal(s.idle, true);
    }
  }
});

test('stopping holds the TCP and countdown; expiry cannot add tasks or leak into replay', () => {
  const s = new Shift();
  s.command('move', 0);
  s.step(.2);
  s.command('stop');
  const before = s.telemetry();
  assert.equal(before.velocity_m_s, 0);
  assert.equal(before.mode, 'stopped');
  s.step(100);
  assert.deepEqual(s.telemetry(), before);
  assert.ok(s.command('move', 0));
  s.command('stop');
  s.step(100);
  assert.equal(s.complete, true);
  assert.equal(s.tasks, 0);
  assert.ok(s.command('release'));
  s.reset();
  assert.equal(s.phase, 'ready');
  assert.equal(s.seconds, 90);
  assert.equal(s.started, false);
});

test('both attachments reach all bays without drifting from the case or producing invalid poses', () => {
  const arm = createArm(), partner = createPartner();
  for (const x of bays) for (const y of [deck + height, travel]) for (const tool of ['vacuum', 'clamp']) {
    const angles = arm.pose(x + 1.45, y, 1.85, 1, tool);
    assert.ok(Object.values(angles).every(Number.isFinite));
    const point = arm.root.getObjectByName('Tool center').position;
    assert.ok(Math.hypot(point.x - x - 1.45, point.y - y, point.z - 1.85) < 1e-6);
    assert.equal(arm.root.getObjectByName('Clamp').visible, tool === 'clamp');
    partner.pose(x - 1.55, y, 1.85, 1, 1, 'relay');
    partner.root.updateMatrixWorld();
    partner.root.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)));
  }
});
