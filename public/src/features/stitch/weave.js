import { along, clamp, mix, orbit, polar, seam, sight, smooth, tau, turn, windEnd, windStart } from './flight.js';
import { glint, glow, ice, shade, silk, stroke, sun } from './materials.js';
import { planets } from './planets.js';

function diamond(c, p, r, fill) {
  c.beginPath();
  c.moveTo(p.x - r, p.y);
  c.lineTo(p.x, p.y - r);
  c.lineTo(p.x + r, p.y);
  c.lineTo(p.x, p.y + r);
  c.closePath();
  stroke(c, .019, '#3c1b0d');
  c.fillStyle = fill;
  c.fill();
}

function wind(c, center, sense, time) {
  c.save();
  c.rotate(center);
  c.scale(1, sense);
  c.beginPath();
  c.arc(0, 0, orbit - .09, -windStart, -windEnd);
  stroke(c, .076, '#0acdf222');
  stroke(c, .013, '#60ccff73');
  for (let i = 0; i < 8; i++) {
    const t = (i / 8 + time * .55) % 1;
    c.save();
    c.rotate(mix(-windStart, -windEnd, t));
    c.globalAlpha *= Math.sin(t * Math.PI);
    c.beginPath();
    c.moveTo(orbit - .123, -.034);
    c.lineTo(orbit - .09, .015);
    c.lineTo(orbit - .057, -.034);
    stroke(c, .016, '#a5f5ff');
    c.restore();
  }
  c.restore();
}

function thorns(c, start, end) {
  if (end <= start) return;
  c.beginPath();
  c.arc(0, 0, orbit, start, end);
  stroke(c, .13, '#fd20403b');
  stroke(c, .065, '#d92a44');
  stroke(c, .022, '#ffac98');
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = mix(start, end, i / 3);
    const b = mix(start, end, (i + 1) / 3);
    const tip = polar((a + b) / 2, orbit + .09);
    const base = polar(a, orbit);
    const back = polar(b, orbit);
    c.moveTo(base.x, base.y);
    c.lineTo(tip.x, tip.y);
    c.lineTo(back.x, back.y);
  }
  c.fillStyle = '#ff405f';
  c.fill();
  stroke(c, .008, '#ffaba2');
}

export function track(c, flight, time, px) {
  const { target, angle, holding, locked, phase, sense } = flight;
  const { center } = target;
  c.save();
  c.beginPath();
  c.arc(0, 0, orbit, 0, tau);
  stroke(c, Math.max(.004, px), '#afdef18a');
  c.beginPath();
  for (let i = 0; i < 90; i++) {
    const a = i * tau / 90;
    const p = polar(a, orbit + .021);
    const q = polar(a, orbit + (i % 5 ? .031 : .049));
    c.moveTo(p.x, p.y);
    c.lineTo(q.x, q.y);
  }
  stroke(c, Math.max(.004, px), '#b4d2df82');
  if (phase === 'orbit') {
    const { start, end } = flight.arc;
    if (flight.planet.wind) wind(c, center, sense, time);
    thorns(c, target.start, start);
    thorns(c, end, target.end);
    const pulse = locked ? 1 : .55 + Math.sin(3.7 * time) * .2;
    c.beginPath();
    c.arc(0, 0, orbit, start, end);
    stroke(c, .134, '#fc88361c');
    stroke(c, .075, '#fa9b2c73');
    stroke(c, .043, locked ? '#ffeb93' : '#ffb029');
    stroke(c, .014, '#fff0b3');
    for (const a of [start, end]) {
      const p = polar(a, orbit);
      glow(c, sun, p.x, p.y, .16, pulse);
      const inner = polar(a, orbit - .061);
      const outer = polar(a, orbit + .061);
      c.beginPath();
      c.moveTo(inner.x, inner.y);
      c.lineTo(outer.x, outer.y);
      stroke(c, .015, '#fff1c9');
    }
    const mid = polar(center, orbit);
    glint(c, mid.x, mid.y, flight.centered ? .28 : .12, sun);
    diamond(c, mid, flight.centered ? .084 : .061, '#fff8db');
    const next = turn(center - angle);
    if (next > .57 || next < -.6) {
      const ahead = angle + sense * .34;
      const arrow = polar(ahead, orbit);
      c.save();
      c.translate(arrow.x, arrow.y);
      c.rotate(ahead);
      c.scale(1, sense);
      c.beginPath();
      c.moveTo(-.033, -.023);
      c.lineTo(0, .012);
      c.lineTo(.033, -.023);
      stroke(c, .016, '#d9feff');
      c.restore();
    }
    c.beginPath();
    c.moveTo(mid.x, mid.y);
    const tip = along(target.eyes.at(-1), target.forward, .18);
    c.lineTo(tip.x, tip.y);
    c.setLineDash([.028, .038]);
    c.lineDashOffset = -time * .08;
    stroke(c, .02, '#27180f80');
    stroke(c, .009, '#ffebb6cc');
    c.setLineDash([]);
    const nearness = smooth((.94 - Math.abs(next)) / .42);
    if (nearness > 0) {
      const aim = sight(target, angle);
      const projected = along(target.focus, polar(aim.bearing, 1), .35);
      c.globalAlpha *= nearness * (holding || locked ? 1 : .62);
      c.beginPath();
      c.moveTo(aim.start.x, aim.start.y);
      c.lineTo(projected.x, projected.y);
      stroke(c, .03, '#04192d66');
      stroke(c, .011, locked ? '#fff8b6' : flight.blocked ? '#ff5965' : '#a2f9ff');
    }
  }
  c.restore();
}

function stud(c, p, radius) {
  c.save();
  c.translate(p.x, p.y);
  c.scale(radius, radius);
  glow(c, shade, .33, .53, 2.25);
  c.beginPath();
  c.arc(0, 0, .96, 0, tau);
  c.fillStyle = '#081625';
  c.fill();
  stroke(c, .18, '#da935a');
  c.beginPath();
  c.arc(0, 0, .68, 0, tau);
  const metal = c.createLinearGradient(-.74, -.74, .74, .74);
  metal.addColorStop(0, '#a16934');
  metal.addColorStop(.18, '#fff3cf');
  metal.addColorStop(.5, '#af753c');
  metal.addColorStop(.76, '#62381a');
  metal.addColorStop(1, '#ffebba');
  stroke(c, .39, metal);
  c.beginPath();
  c.arc(0, 0, .8, -3.12, -.53);
  stroke(c, .12, '#fff1d2');
  c.restore();
}

export function weave(c, gap, count, planet = planets[0], tension = 1) {
  for (let i = 0; i < planet.rows.length; i++) {
    const [a, b] = seam(i, gap, planet);
    const done = i < count;
    for (const p of [a, b]) stud(c, p, done ? (planet.rows.length > 6 ? .045 : .054) : .026);
    if (!done) continue;
    const sag = (i % 2 ? -1 : 1) * (i === count - 1 ? mix(.29, .066, tension) : .066);
    const mx = (a.x + b.x) * .5;
    const my = (a.y + b.y) * .5;
    c.beginPath();
    c.moveTo(a.x, a.y + .012);
    c.quadraticCurveTo(mx + .043, my + sag + .136, b.x, b.y + .01);
    stroke(c, .033, '#07132427');
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.bezierCurveTo(mix(a.x, b.x, .25), mix(a.y, b.y, .25) + sag + side * .06,
        mix(a.x, b.x, .75), mix(a.y, b.y, .75) + sag - side * .06, b.x, b.y);
      silk(c, side === 1 ? .016 : .008);
    }
    for (const p of [a, b]) glow(c, ice, p.x, p.y, .145, .6);
    glint(c, mx, my + sag * .75, .073, ice);
  }
}

// The back half of each raised eye is behind the hull; the front occludes it.
export function gates(c, flight, front, time) {
  const { phase, target, locked, shot } = flight;
  if (phase !== 'orbit' && phase !== 'dive' && phase !== 'pull') return;
  if (phase === 'dive' && shot.settled) return;
  const { axis, eyes, aperture, final } = target;
  if (final && !front) {
    const a = seam(flight.stitches - 1, flight.gap, flight.planet)[0];
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(a.x - .036, .2, eyes[0].x + .1, .14);
    silk(c, .014, true);
  }
  eyes.forEach((p, i) => {
    const passed = phase !== 'orbit' && shot.hit && shot.passed > i;
    const r = aperture * (1 + (phase === 'pull' ? Math.sin(time * 22) * .055 : 0));
    c.save();
    c.translate(p.x, p.y);
    c.rotate(axis);
    if (!front) glow(c, passed ? ice : sun, 0, 0, r * 2.1, locked ? .92 : .37);
    c.beginPath();
    const start = front ? -Math.PI / 2 : Math.PI / 2;
    c.ellipse(0, 0, r * (final ? .61 : .44), r, 0, start, start + Math.PI);
    stroke(c, .045, '#311c15');
    stroke(c, .035, passed ? '#17bed7' : '#d18325');
    stroke(c, .021, passed ? '#99ffff' : '#ffd365');
    stroke(c, locked ? .016 : .009, '#fffeed');
    if (front) glint(c, 0, -r, locked ? .146 : .083, passed ? ice : sun);
    c.restore();
  });
}

export function pullLine(c, flight, end) {
  const start = flight.target.eyes[0];
  const wave = Math.sin(flight.age * 24) * .047 * (1 - clamp(flight.age));
  c.beginPath();
  c.moveTo(start.x, start.y);
  c.quadraticCurveTo((start.x + end.x) / 2 + wave, end.y / 2, end.x, end.y);
  silk(c, .024, !flight.clear);
}
