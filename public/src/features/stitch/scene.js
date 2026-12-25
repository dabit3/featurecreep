import { clamp, gapAt, Hz, mix, polar, smooth, tau } from './flight.js';
import { fragments, glint, globe, glow, ice, needle, silk, stroke, sun, tail } from './materials.js';
import { gates, pullLine, track, weave } from './weave.js';

function rings(c, planet) {
  if (!planet.ring) return;
  c.save();
  c.rotate(planet.ring);
  c.scale(1, .28);
  c.globalCompositeOperation = 'lighter';
  const color = 'rgb(' + planet.color + ')';
  for (const [r, width, alpha] of [[1.25, .18, .1], [1.23, .068, .26], [1.3, .01, .55], [1.34, .015, .32]]) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.globalAlpha = alpha;
    stroke(c, width, color);
  }
  c.restore();
}

function cover(c, art, time) {
  const rise = Math.sin(.78 * time);
  const ship = { x: .45, y: .4 + rise * .04, bearing: -.81 + rise * .047 };
  const eye = tail(ship, 1.43);
  c.save();
  c.rotate(.35 + .02 * Math.sin(time * .3));
  fragments(c, art.shards, time, 1, false);
  c.beginPath();
  c.ellipse(0, 0, 1.58, .64, -.8, 0, tau);
  silk(c, .006);
  globe(c, art, .19, time, 0, false);
  weave(c, .19, 3, art.planet);
  fragments(c, art.shards, time, 1, true);
  c.beginPath();
  c.ellipse(0, 0, 1.58, .64, -.8, 0, Math.PI);
  c.bezierCurveTo(-1.5, .82, -.7, .6 + rise * .1, eye.x, eye.y);
  silk(c, .012);
  c.beginPath();
  c.moveTo(.35, .12);
  c.bezierCurveTo(.71, .45, -.92, 1.22 + rise * .13, eye.x, eye.y);
  silk(c, .009);
  needle(c, art.needle, ship, 1.43, time, .82);
  c.restore();
}

function verdict(c, art, flight, time, t) {
  const core = flight.ending === 'core';
  c.save();
  c.rotate(mix(flight.roll, core ? -.28 : .34, t));
  if (!core) {
    c.save();
    c.globalAlpha = t;
    c.beginPath();
    c.ellipse(0, 0, 1.51, .54, -.63, 0, tau);
    silk(c, .006);
    c.restore();
  }
  globe(c, art, 0, time, 1, core);
  if (core) {
    glow(c, sun, 0, 0, 1.08, .22 + .13 * Math.sin(2.1 * time));
    c.save();
    c.rotate(time * .09);
    for (let i = 0; i < 3; i++) {
      c.rotate(tau / 3);
      c.beginPath();
      c.ellipse(0, 0, .54, .25, 0, 0, Math.PI);
      silk(c, .009, true);
    }
    c.restore();
    needle(c, art.needle, { x: 0, y: 0, bearing: -.95 }, mix(.45, .58, t), time, .25, true);
    glint(c, -.05, .06, .4, sun);
  } else {
    const ship = {
      x: mix(flight.pose.x, .69, t) + .76 * Math.sin(t * Math.PI),
      y: mix(flight.pose.y, .35 + .046 * Math.sin(time * 1.13), t),
      bearing: mix(flight.pose.bearing, -.94, t),
    };
    const length = mix(.45, 1.01, t);
    const end = tail(ship, length);
    c.save();
    c.globalAlpha = t;
    weave(c, 0, flight.stitches, flight.planet);
    c.beginPath();
    c.ellipse(0, 0, 1.51, .54, -.63, 0, Math.PI);
    c.bezierCurveTo(-1.55, .48, .08, 1.31, end.x, end.y);
    silk(c, .012);
    c.restore();
    needle(c, art.needle, ship, length, time, .94);
  }
  c.restore();
}

function embers(c, time, gap) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = '#ff902b';
  for (let i = 0; i < 54; i++) {
    const t = (i * .71 + time * (.12 + (i % 5) * .039)) % 1;
    const x = Math.sin(33.47 * i) * (.08 + .49 * t);
    const y = (i % 2 ? 1 : -1) * (.85 + t * .52);
    const r = .0035 + .003 * Math.sin(i * 74);
    c.globalAlpha = Math.sin(t * Math.PI) * clamp(gap / .1);
    c.fillRect(x, y, r, r * 2);
  }
  c.restore();
}

function trail(c, points, time, end) {
  if (points.length < 2) return;
  c.save();
  const age = .94;
  const paint = c.createLinearGradient(points[0].x, points[0].y, end.x, end.y);
  paint.addColorStop(0, '#0bcee300');
  paint.addColorStop(.6, '#6beaffbc');
  paint.addColorStop(1, '#d5ffff');
  c.beginPath();
  c.moveTo(points[0].x, points[0].y);
  for (const p of points) {
    const t = clamp((time - p.time) / age);
    const lift = Math.sin(t * 7 + time * 5) * .046 * t;
    c.lineTo(p.x + lift, p.y - .6 * lift);
  }
  c.lineTo(end.x, end.y);
  c.globalAlpha *= .18;
  stroke(c, .044, paint);
  c.globalAlpha *= 4.5;
  stroke(c, .014, paint);
  c.restore();
}

function ripple(c, event, t, reduced) {
  const { x, y, tint, size } = event;
  c.save();
  c.translate(x, y);
  c.globalAlpha *= (1 - t) ** 2;
  glow(c, tint, 0, 0, size, .81);
  if (!reduced) {
    c.beginPath();
    c.arc(0, 0, size * Math.sqrt(t), 0, tau);
    stroke(c, .01, tint === sun ? '#ffb45c' : '#afffff');
    for (let i = 0; i < 17; i++) {
      const p = polar(i * 4.6, size * (1 + .47 * Math.sin(i * 13)) * Math.sqrt(t));
      glow(c, tint, p.x, p.y, .033);
    }
  }
  c.restore();
}

export class Scene {
  constructor(canvas, frame, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.frame = frame;
    this.art = art;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.reset();
    this.resize();
  }

  reset() {
    this.trail = [];
    this.events = [];
    this.tension = 0;
  }

  resize(at) {
    this.camera = at === undefined ? null : { at, x: this.x, y: this.y, radius: this.radius };
    const { width, height } = this.canvas.getBoundingClientRect();
    this.setResolution(width, height, this.budget ?? 2900000);
    this.frames = this.slowFrames = 0;
    const frame = this.frame.getBoundingClientRect();
    this.radius = frame.width / 2;
    this.x = frame.x + this.radius;
    this.y = frame.y + this.radius;
    this.length = Math.max(.45, 54 / this.radius);
    this.trail.length = 0;
  }

  setResolution(width, height, pixels) {
    this.ratio = Math.min(2.5, devicePixelRatio, Math.sqrt(pixels / (width * height)));
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
  }

  pace(elapsed) {
    // Large displays can miss every other frame even below 1x device scale.
    if (this.canvas.width * this.canvas.height <= 1260000 || this.frames >= 30) return;
    if (elapsed > .026) this.slowFrames++;
    if (++this.frames === 30 && this.slowFrames >= 12) {
      const { width, height } = this.canvas.getBoundingClientRect();
      this.budget = 1250000;
      this.setResolution(width, height, this.budget);
    }
  }

  cue(name, p, time) {
    if (name === 'perfect' || name === 'stitch') this.tension = time;
    const tint = ['early', 'late', 'slip', 'burn', 'core', 'lock'].includes(name) ? sun : ice;
    const size = ['core', 'escape'].includes(name) ? 1.62 : name === 'perfect' ? .95 : .44;
    this.events.push({ ...p, time, tint, size });
  }

  step(flight) {
    if (flight.ticks % 2 === 0) {
      this.trail.push({ ...tail(flight.pose, this.length), time: flight.time });
      if (this.trail.length > Hz * .47) this.trail.shift();
    }
  }

  play(flight, time) {
    const { c, art, length } = this;
    const { phase, gap, pose, age, ending, marks } = flight;
    const healed = phase === 'closing' ? smooth((age - .62) / .65) : 0;
    const tension = smooth((flight.time - this.tension) / .46);
    fragments(c, art.shards, time, .9 * (1 - healed), false);
    c.rotate(flight.roll);
    globe(c, art, gap, time, healed, ending === 'core');
    embers(c, time, gap);
    c.save();
    c.globalAlpha = 1 - healed;
    track(c, flight, time, 1 / this.radius);
    weave(c, gap, marks.length, flight.planet, tension);
    gates(c, flight, false, time);
    c.restore();
    const end = tail(pose, length);
    if (phase === 'pull') pullLine(c, flight, end);
    if (!this.reduced.matches) trail(c, this.trail, flight.time, end);
    const color = phase === 'pull' ? (flight.clear ? ice : sun) : flight.locked ? sun : ice;
    glow(c, color, pose.x, pose.y, .33, flight.locked ? .91 : .49);
    needle(c, art['needle-small'], pose, length, time, phase === 'dive' ? 1 : .52, color === sun);
    if (phase === 'orbit') {
      c.beginPath();
      c.arc(pose.x, pose.y, .031, 0, tau);
      stroke(c, .02, '#071323');
      c.fillStyle = flight.locked ? '#ffda75' : flight.blocked ? '#ff506a' : '#ceffff';
      c.fill();
    }
    gates(c, flight, true, time);
    this.events = this.events.filter(event => event.time + .59 > flight.time);
    for (const event of this.events) ripple(c, event, (flight.time - event.time) / .59, this.reduced.matches);
  }

  draw(view, flight, clock) {
    const { c, art, ratio, camera } = this;
    const t = !camera || this.reduced.matches ? 1 : smooth((clock - camera.at) / .72);
    const radius = t === 1 ? this.radius : mix(camera.radius, this.radius, t);
    const x = t === 1 ? this.x : mix(camera.x, this.x, t);
    const y = t === 1 ? this.y : mix(camera.y, this.y, t);
    const time = this.reduced.matches ? 0 : clock;
    c.resetTransform();
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(radius * ratio, 0, 0, radius * ratio, x * ratio, y * ratio);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    rings(c, art.planet);
    if (view === 'cover') {
      cover(c, art, time);
      embers(c, time, gapAt(0));
    } else if (view === 'end') {
      verdict(c, art, flight, time, t);
    } else {
      this.play(flight, time);
    }
  }
}
