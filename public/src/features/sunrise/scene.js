import { clamp, planet, sun } from './flight.js';
import { bloom, disk, glint, gradient, mirror, mix, ray, silver, smooth, tau } from './light.js';
import { cityLights, skyline, space } from './world.js';

export async function loadArt() {
  const files = {
    stars: 'stars', limb: 'limb', satellite: 'satellite', reflection: 'reflection',
    rim: 'rim', tug: 'tug', dawn: 'skyline-dawn', night: 'skyline-night',
  };
  const art = { silver: silver() };
  await Promise.all(Object.entries(files).map(async ([key, name]) => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[key] = image;
  }));
  art.lights = cityLights(art.dawn);
  return art;
}

// All aims and contacts stay in the same units across rotations. Only the
// camera framing and the apparent size of the models change with the screen.
export function project(w, h, game, cover, time) {
  const portrait = w <= h * 1.04;
  const short = portrait ? 0 : clamp((600 - h) / 245);
  const ux = Math.max(w, h * .86);
  const uy = Math.min(ux, h * 1.85);
  const cx = w * (.5 + cover * (portrait ? .04 : .17));
  const top = h * mix(.632 - .112 * short, portrait ? .611 : .655, cover);
  const cy = top + uy * planet.radius;
  const ground = (x, r = planet.coast) => cy - uy * Math.sqrt(r * r - ((x - cx) / ux) ** 2);
  const cityX = w * mix(game.city.x, portrait ? .65 : .765, cover);
  const longitude = Math.asin((cityX - cx) / (ux * planet.coast));
  const city = {
    x: cityX, y: ground(cityX), longitude, angle: Math.atan(Math.tan(longitude) * uy / ux),
    width: mix(Math.min(w * .455, h * .39), Math.min(w * .495, h * .515), cover),
  };
  const sunX = w * mix(sun.x, portrait ? .055 : .455, cover);
  const sunY = ground(sunX, planet.radius) - h * mix(.026, portrait ? .052 : .074, cover);
  const moon = {
    x: mix(.153, portrait ? .838 : .913, cover) * w,
    y: mix(.29, portrait ? .487 : .433, cover) * h,
    r: Math.min(w * .057, h * .058),
  };
  const rig = game.mirror;
  const float = Math.sin(time * 1.24) * .007;
  const orbitY = y => y / .6 + (portrait ? .054 * game.load.lift.position : short * mix(-.11, .027, game.load.lift.position));
  const x = mix(rig.x, portrait ? .437 : .661, cover) * w;
  const y = (mix(orbitY(rig.y), portrait ? .418 : .353, cover) + float) * h;
  const r = mix(Math.min(.139 * w, .124 * h), Math.min(.201 * w, (portrait ? .157 : .218) * h), cover);
  const tilt = mix(game.normal - Math.PI / 2, .74 + .06 * Math.sin(time * .62), cover);
  const facing = mix(.49 + .18 * Math.cos(tilt), .658 + .042 * Math.cos(time * .8), cover);
  const tx = mix(.62 * (game.ship.x.position - game.load.x.position) * w + r * 1.53,
    r * (portrait ? 1.62 : 1.4), cover);
  const ty = mix(-.28 * (game.ship.lift.position - game.load.lift.position) * h - r * 1.06,
    -r * .78, cover) + float * h * .41;
  const ship = {
    x: Math.min(.975 * w - r * .71, x + tx), y: y + ty,
    angle: mix(-.08 - game.ship.lift.speed * .4 + game.ship.x.speed * .23, -.055, cover) + float * 2.2,
    width: r * mix(1.42, 1.23, cover),
    thrust: clamp(.22 + .46 * cover + .68 * (Math.abs(game.ship.x.speed) + game.ship.lift.speed)),
  };
  const beamX = mix(game.beam.x * w, cityX, cover);
  return {
    w, h, cx, cy, ux, uy, cover, portrait, city, moon, ship,
    mirror: { x, y, tilt, r, facing },
    sun: { x: sunX, y: sunY },
    beam: { x: beamX, y: ground(beamX) },
    orbitY: orbitY(.172 + .15 * (game.aim - .5) ** 2) * h,
  };
}

function cables(c, scene, game) {
  const { ship, mirror: p } = scene;
  const { x, y, r, tilt, facing } = p;
  const slack = r * clamp(.095 - .08 * ship.thrust + .12 * game.load.lift.speed * -1, .012, .15);
  const hookX = ship.x + ship.width * (.035 * Math.cos(ship.angle) - .16 * Math.sin(ship.angle));
  const hookY = ship.y + ship.width * (.16 * Math.cos(ship.angle) + .035 * Math.sin(ship.angle));
  c.save();
  for (const a of [-tau / 8, -tau * 3 / 8]) {
    const mx = x + r * (Math.cos(a) * Math.cos(tilt) - Math.sin(a) * Math.sin(tilt) * facing) * .92;
    const my = y + r * (Math.cos(a) * Math.sin(tilt) + Math.sin(a) * Math.cos(tilt) * facing) * .92;
    c.beginPath();
    c.moveTo(mx, my);
    c.quadraticCurveTo((mx + hookX) / 2, (my + hookY) / 2 + slack, hookX, hookY);
    c.strokeStyle = '#180f0b';
    c.lineWidth = 2.2 + r * .014;
    c.stroke();
    c.strokeStyle = '#ffd193';
    c.lineWidth = 1 + r * .008;
    c.stroke();
    c.setLineDash([2, 7]);
    c.strokeStyle = '#fff8dc';
    c.stroke();
    c.setLineDash([]);
    disk(c, mx, my, r * .032, '#211e1a');
    disk(c, mx, my, r * .019, '#ef9327');
  }
  c.restore();
}

function tug(c, art, ship, time) {
  const { x, y, width: w, angle, thrust } = ship;
  const h = w * art.tug.height / art.tug.width;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  for (const nozzle of [-.196, .219]) {
    const nx = -.488 * w;
    const ny = nozzle * h;
    const length = w * (.16 + thrust * (.57 + Math.sin(time * 32) * .047));
    bloom(c, nx - length * .32, ny, length * .91, h * .18, '#3cbaff', .84);
    c.beginPath();
    c.moveTo(nx, ny - .054 * h);
    c.lineTo(nx - length, ny - length * .19);
    c.lineTo(nx, ny + .054 * h);
    c.fillStyle = gradient(c.createLinearGradient(nx, 0, nx - length, 0),
      [[0, '#fffbf4'], [.28, '#8cefff'], [.55, '#43aaff99'], [1, '#239dff00']]);
    c.fill();
  }
  c.drawImage(art.tug, -w / 2, -h / 2, w, h);
  for (const nozzle of [-.196, .219]) {
    bloom(c, -.488 * w, nozzle * h, w * .17, w * .104, '#66ebff', .94);
  }
  bloom(c, .25 * w, -.11 * h, w * .22, w * .17, '#ff9752', .27);
  c.restore();
}

function guide(c, scene, game, time) {
  const { w, city, mirror: p, orbitY } = scene;
  c.save();
  c.lineCap = 'round';
  c.lineWidth = 1.5;
  if (game.phase === 'lift') {
    const d = Math.min(w * .38, p.r * 2.34);
    c.strokeStyle = '#ffdb95df';
    c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(p.x - d, orbitY - p.r * .03);
    c.quadraticCurveTo(p.x, orbitY - p.r * .18, p.x + d, orbitY + p.r * .42);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1 - smooth(game.load.lift.position * 1.36);
    c.strokeStyle = '#fff1cf';
    c.lineWidth = 2.5;
    const arrow = Math.min(11, p.r * .16);
    for (let i = 0; i < 2; i++) {
      const ay = orbitY + i * arrow + 3 * Math.sin(4 * time);
      c.beginPath();
      c.moveTo(p.x - arrow, ay);
      c.lineTo(p.x, ay - arrow * .66);
      c.lineTo(p.x + arrow, ay);
      c.stroke();
    }
  } else {
    // A small flight director shows the requested bearing while the
    // tow catches up. The bright spot on the ground is the actual hit.
    const dx = game.aim - game.beam.x;
    if (Math.abs(dx) > .02) {
      c.globalAlpha = clamp(Math.abs(dx) * 8);
      c.fillStyle = '#ffe7bc';
      c.beginPath();
      const x = game.aim * w;
      const y = scene.h * .465;
      c.moveTo(x - 5, y);
      c.lineTo(x + 5, y);
      c.lineTo(x, y + 6);
      c.fill();
    }
  }
  c.restore();
  c.save();
  c.translate(city.x, city.y - city.width * .15);
  const radius = game.orbit.tolerance * w;
  const size = clamp(radius * .36, 9, 17);
  const height = city.width * .13;
  c.lineWidth = 2.2;
  c.lineJoin = 'round';
  c.shadowBlur = 3;
  c.shadowColor = '#001428';
  c.strokeStyle = game.locked ? '#fff3aa' : '#b6f9ff';
  c.beginPath();
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      c.moveTo(side * (radius - size), height * dir);
      c.lineTo(side * radius, height * dir);
      c.lineTo(side * radius, (height - size) * dir);
    }
  }
  c.stroke();
  c.restore();
}

export function draw(c, art, game, scene, time, end, reduced) {
  const { w, h, city, mirror: p, beam, cover } = scene;
  const victory = game.phase === 'dawn';
  const sunrise = victory ? (reduced ? 1 : smooth(end / 1.68)) : 0;
  const sunset = game.phase === 'miss' ? (reduced ? 1 : smooth(end / .6)) : 0;
  const rigOpacity = 1 - sunrise - sunset;
  const approach = 1 - smooth((Math.abs(beam.x - city.x) / (game.orbit.tolerance * w) - .53) * 1.28);
  const energy = mix(game.sunlight * smooth((game.load.lift.position - .74) / .18), 1, cover) * rigOpacity;
  scene.contact = energy * approach;
  scene.sunrise = sunrise;
  scene.lit = mix(game.progress, .63, cover);
  c.save();
  if (victory && !reduced) {
    const zoom = smooth(Math.max(0, end - .3) / 2.15);
    const scale = 1 + zoom * (Math.min(.86 * w, .95 * h) / city.width - 1);
    const dx = mix(city.x, w * .5, zoom) - city.x * scale;
    const dy = mix(city.y, h * .665, zoom) - city.y * scale;
    c.translate(clamp(dx, w * (1 - scale), 0), clamp(dy, h * (1 - scale), 0));
    c.scale(scale, scale);
  }
  space(c, art, scene, time);
  ray(c, scene.sun, p, p.r, energy, true, time);
  ray(c, p, beam, p.r, energy, false, time);
  if (energy > .01) {
    c.save();
    c.globalAlpha = energy;
    bloom(c, beam.x, beam.y, p.r * 1.8, p.r * .58, '#ff7d25', .9);
    bloom(c, beam.x, beam.y, p.r * 1.26, p.r * .23, '#ffc355');
    glint(c, beam.x, beam.y, p.r * .62);
    c.restore();
  }
  skyline(c, art, scene, time);
  if (!cover && !game.finished) guide(c, scene, game, time);
  if (rigOpacity > 0) {
    c.save();
    c.globalAlpha = rigOpacity;
    mirror(c, art, p, time, mix(game.sunlight, 1, cover) * rigOpacity);
    cables(c, scene, game);
    tug(c, art, scene.ship, time);
    c.restore();
  }
  if (victory && !reduced) {
    const pulse = clamp(end / 1.2);
    bloom(c, city.x, city.y - city.width * .17, city.width * 2, h, '#ffd29a', Math.sin(pulse * Math.PI) * .48);
  }
  c.restore();
}
