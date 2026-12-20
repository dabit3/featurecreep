import { clamp, sounds } from './crossing.js';
import { dust, glow, landscape, oval, sparkle } from './landscape.js';
import { roads, treble } from './roads.js';
import { flight, source } from './echoes.js';

export async function loadArt() {
  const art = {};
  const names = ['gorge', 'narrows', 'mesa', 'orchid', 'haze', 'cliff', 'summit', 'mast',
    'juniper', 'agave', 'cactus', 'sage', 'slab', 'flask', 'cork', 'collector', ...Object.keys(sounds)];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    art[name] = img;
  }));
  const shade = document.createElement('canvas');
  shade.width = art.collector.width;
  shade.height = art.collector.height;
  const c = shade.getContext('2d');
  c.drawImage(art.collector, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#230b1b';
  c.fillRect(0, 0, shade.width, shade.height);
  art.shade = shade;
  return art;
}

function pose(p, time, pixelsPerMetre, scale) {
  if (!p.grounded) return 35 + Math.round(clamp(.5 - p.vy / 17) * 8);
  if (p.impact > 0) return 44 + Math.floor((.15 - p.impact) * 25);
  if (Math.abs(p.vx) > .4) return 16 + Math.floor(p.stride * pixelsPerMetre / (25.2 * scale)) % 16;
  if (p.casting > 0) return 48 + Math.floor(Math.min(15, (.64 - p.casting) * 40, p.casting * 70));
  return Math.floor(time * 8) % 16;
}

function collector(c, art, f, game, time) {
  const p = game.player;
  const scale = f.size / 218;
  const n = pose(p, time, f.sx, scale);
  const sx = (n % 8) * 256;
  const sy = Math.floor(n / 8) * 256;
  const size = f.size;
  const x = f.lip + p.x * f.sx;
  const y = f.floor - p.y * f.sy;
  const surface = game.groundAt(p.x);
  if (surface && p.y >= surface.height - .1) {
    const d = p.y - surface.height;
    const floor = f.floor - surface.height * f.sy;
    c.save();
    c.globalAlpha = .54 / (1 + d);
    oval(c, x, floor, size * .21, size * .034, '#1f0d12');
    c.translate(x, floor);
    c.transform(scale * p.face, 0, scale * .66, scale * -.12, 0, 0);
    c.drawImage(art.shade, sx, sy, 256, 256, -128, -252, 256, 256);
    c.restore();
    if (sounds[surface.kind]) {
      glow(c, x, floor - .16 * size, size * .5, sounds[surface.kind].color, .5 / (1 + d));
    }
  }
  c.save();
  c.translate(x, y);
  c.scale(p.face * scale, scale);
  c.drawImage(art.collector, sx, sy, 256, 256, -128, -252, 256, 256);
  if (p.casting > 0 && n >= 48) {
    const { sound } = game.roads.at(-1);
    glow(c, 96, -122, 86, sound.color, .6);
    sparkle(c, 96, -122, 13, '#fff1bd');
  }
  c.restore();
}

function motes(c, f, burst, time) {
  const age = time - burst.at;
  const note = burst.name === 'note';
  const color = note ? '#ffdb69' : sounds[burst.kind]?.color ?? '#ffbc78';
  const x = f.lip + f.sx * burst.x;
  const y = f.floor - f.sy * burst.y - (note ? f.size * .85 : 0);
  const r = f.size * (burst.name === 'step' ? .54 : 1);
  c.save();
  c.globalAlpha = clamp(1 - age * 1.81);
  for (let i = 0; i < (note ? 28 : 12); i++) {
    const dx = r * (age + .04) * Math.cos(i * 5) * 1.48;
    const dy = r * (age * (note ? -2.1 : -.8) * Math.abs(Math.sin(i * 9)) + age * age);
    const size = r * .018 * (1 + i % 3);
    if (note || sounds[burst.kind]) sparkle(c, x + dx, y + dy, size * 1.5, color);
    else oval(c, x + dx, y + dy, size, size * .7, color + '90');
  }
  c.restore();
}

export function render(c, art, f, game, time, delta, fx, rack) {
  const ambient = fx.reduced ? 0 : time;
  const { player, pass } = game;
  const shift = fx.reduced ? 0 : -f.w * .018 * clamp(player.x / pass.gap);
  fx.camera += (shift - fx.camera) * (1 - Math.exp(-delta * 5));
  landscape(c, art, f, game, ambient, fx.camera);
  for (const [i, point] of f.sources.entries()) {
    source(c, art, point, ambient, game.slots[i], game.intro);
  }
  c.save();
  c.translate(fx.camera, 0);
  roads(c, art, f, game, ambient);
  if (!game.gotNote && !game.intro) {
    treble(c, f.lip + pass.note[0] * f.sx, f.floor - pass.note[1] * f.sy,
      clamp(f.size * .46, 18, 54), ambient);
  }
  if (game.phase !== 'fall') collector(c, art, f, game, ambient);
  fx.bursts = fx.bursts.filter(burst => time - burst.at <= .56);
  if (!fx.reduced) for (const burst of fx.bursts) motes(c, f, burst, time);
  c.restore();
  while (fx.pulses.length && time - fx.pulses[0].at > .56) fx.pulses.shift();
  if (!fx.reduced) {
    for (const { from, kind, road, at, i } of fx.pulses) {
      const dest = road ? { x: f.lip + road.x * f.sx + fx.camera, y: f.floor - road.y * f.sy } : rack[i].center;
      flight(c, from, dest, kind, time - at, f.size);
    }
    dust(c, f, time);
  }
  if (!fx.reduced && (game.phase === 'across' || game.phase === 'fall')) {
    const next = game.phase === 'across';
    c.fillStyle = next ? '#fff1cf' : '#231419';
    c.globalAlpha = clamp(next ? (game.timer - .65) * 2.86 : game.timer * 1.8);
    c.fillRect(0, 0, f.w, f.h);
    c.globalAlpha = 1;
  }
}
