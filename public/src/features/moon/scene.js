import { MOON_X, GATE_X, RAD, ease, clamp, mix, moonY, gateY, starY, wakePose } from './flight.js';

const TAU = 2 * Math.PI;
const center = 422;
const teal = '#8fffff';
const gold = '#ffcf6c';

async function sprite(name) {
  const im = new Image();
  im.src = new URL('./art/' + name + '.webp', import.meta.url);
  await im.decode();
  return [name, im];
}

export async function loadArt() {
  const art = Object.fromEntries(await Promise.all(['moon', 'expression', 'wormhole', 'ship'].map(sprite)));
  art.star = paint(144, paintStar);
  art.rays = paint(384, c => {
    c.translate(192, 192);
    c.strokeStyle = '#b3ffff';
    for (let i = 0; i < 33; i++) {
      const a = i * 2.4;
      const u = (i * 0.18) % 1;
      c.lineWidth = 1 + (i % 5) * 0.34;
      c.globalAlpha = 0.65 * Math.sin(Math.PI * u);
      c.beginPath();
      c.arc(0, 0, 100 * (1.72 - u * 1.64), a, a + u * 0.22);
      c.stroke();
    }
  });
  return art;
}

function paint(size, render) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  render(tile.getContext('2d'));
  return tile;
}

// In portrait the course runs from bottom to top. Keep the face and lettering upright.
export function layout(w, h) {
  const vertical = h > w;
  const angle = vertical ? -Math.PI / 2 : 0;
  const scale = Math.min(Math.max(w, h) / 996, Math.min(w, h) / 478);
  return { w, h, angle, scale };
}

export function bearing(view, ship, x, y) {
  const dx = (x - view.w / 2) / view.scale;
  const dy = (y - view.h / 2) / view.scale;
  const ahead = center + (view.angle ? -dy : dx) - ship.x;
  const across = (view.angle ? dx : dy) - ship.y;
  return -Math.atan2(across, Math.max(1, ahead)) / RAD;
}

const glows = new Map();

function glow(c, x, y, r, color, opacity) {
  if (!glows.has(color)) {
    glows.set(color, paint(192, ctx => {
      const light = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
      light.addColorStop(0, color);
      light.addColorStop(1, color + '00');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 192, 192);
    }));
  }
  c.save();
  c.globalAlpha *= opacity;
  c.globalCompositeOperation = 'lighter';
  c.drawImage(glows.get(color), x - r, y - r, 2 * r, 2 * r);
  c.restore();
}

function circle(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

function paintStar(c) {
  const size = 30;
  c.translate(72, 72);
  glow(c, 0, 0, size * 2.4, '#ffad36', 0.64);
  const shine = c.createLinearGradient(-size, -size, size, size);
  shine.addColorStop(0, '#fff7c7');
  shine.addColorStop(0.4, '#fffbdc');
  shine.addColorStop(0.55, '#ffca44');
  shine.addColorStop(1, '#ed7925');
  c.fillStyle = shine;
  c.strokeStyle = '#fff9d5';
  c.lineWidth = 1.25;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    const r = size * (i % 2 ? 0.5 : 1);
    c.lineTo(r * Math.sin(a), -r * Math.cos(a));
  }
  c.closePath();
  c.fill();
  c.stroke();
}

function drawPortal(c, art, flight, t, warp) {
  const { night, ship } = flight;
  const r = night.opening;
  const size = r / 0.46;
  c.save();
  c.translate(GATE_X, gateY(night, ship.time));
  glow(c, 0, 0, size * 1.18, '#56eaff', 0.22);
  c.rotate(t * 0.26 + warp * 1.8);
  c.drawImage(art.wormhole, -size, -size, size * 2, size * 2);
  c.globalCompositeOperation = 'lighter';
  c.rotate(t * 0.45);
  const reach = r * 1.92;
  c.drawImage(art.rays, -reach, -reach, reach * 2, reach * 2);
  if (warp) glow(c, 0, 0, r * 2, teal, Math.sin(warp * Math.PI) * 0.84);
  c.restore();
}

export function wakeCamera(flight, reduced) {
  const { phase, elapsed, night, ship } = flight;
  const focus = phase === 'wake' && !reduced
    ? ease((elapsed - 0.28) / 0.78) - ease((elapsed - 2.51) / 0.84)
    : 0;
  return {
    x: mix(center, GATE_X - 88, focus),
    y: mix(0, gateY(night, ship.time), focus),
    zoom: mix(1, 158 / night.radius, focus),
  };
}

function drawMoon(c, art, flight, t, view, reduced) {
  const { night, ship, phase, elapsed } = flight;
  const r = night.radius;
  const wake = phase === 'wake';
  const pose = wakePose(wake ? elapsed : 0);
  const x = mix(MOON_X, GATE_X, pose.roll);
  const y = mix(moonY(night, ship.time), gateY(night, ship.time), pose.roll);
  c.save();
  c.translate(x, y);
  c.rotate(-view.angle);
  glow(c, -r * 0.15, -r * 0.16, r * 1.31, '#ffd694', wake && reduced ? 0 : 0.32);
  const danger = wake ? 1 - ease((elapsed - 2.3) / 0.75) : ease(ship.noise * 1.5);
  if (danger) {
    glow(c, 0, 0, r * (reduced ? 1.16 : 1.46), '#ff643a', danger * (0.88 + 0.12 * Math.sin(t * 12)));
  }
  c.save();
  c.rotate(reduced ? 0 : pose.angle + (wake ? 0 : 0.012 * Math.sin(t * 1.4)));
  c.drawImage(art.moon, -r, -r, 2 * r, 2 * r);
  if (pose.frame >= 0) {
    // The expression atlas covers the central 600 x 450 of the 832 px registration image.
    const unit = r / 416;
    c.drawImage(art.expression, pose.frame % 5 * 384, Math.floor(pose.frame / 5) * 288, 384, 288,
      -300 * unit, -250 * unit, 600 * unit, 450 * unit);
  }
  c.restore();

  // Bounce from the wormhole on the dark limb, warm reflected light from a nearby burn.
  circle(c, 0, 0, r);
  c.clip();
  const light = r * 1.13;
  glow(c, view.angle ? 0 : light, view.angle ? -light : 0, r * 0.76, '#6ebdff', 0.34 * (1 - pose.roll));
  if (flight.thrust) {
    const dx = ship.x - x;
    const dy = ship.y - y;
    glow(c, view.angle ? dy : dx, view.angle ? -dx : dy, r * 1.68, '#ff923d', 0.6);
  }
  c.restore();
  if (wake || ship.noise > 0.8) return;
  c.save();
  c.translate(x, y);
  c.rotate(-view.angle);
  c.textAlign = 'center';
  c.fillStyle = '#fff9d1';
  for (let i = 0; i < 3; i++) {
    const u = ((t * 0.24 + i / 3) % 1 + 0.15) % 1;
    c.globalAlpha = Math.sin(u * Math.PI) * (1 - danger);
    c.font = (18 + 14 * u) + 'px "DM Serif Display", serif';
    const side = view.angle && night.bearing > 0 ? 1 : -1;
    c.fillText('z', side * r * (0.83 + 0.4 * u) + 6 * Math.sin(u * TAU), -r * (0.6 + 0.64 * u));
  }
  c.restore();
}

function drawForecast(c, forecast, ready) {
  const { points, result, end } = forecast;
  const clear = result === 'gate';
  c.save();
  c.lineWidth = clear ? 4.1 : 3;
  c.strokeStyle = ready ? '#ffdd9c' : clear ? teal : '#dedbf8';
  c.globalAlpha = clear ? 0.94 : 0.72;
  c.setLineDash([0.35, 11]);
  c.beginPath();
  for (const point of points) c.lineTo(point.x, point.y);
  c.stroke();
  if (!clear) {
    c.setLineDash([]);
    c.strokeStyle = '#ffa47c';
    c.beginPath();
    c.moveTo(end.x - 5, end.y - 5);
    c.lineTo(end.x + 5, end.y + 5);
    c.moveTo(end.x + 5, end.y - 5);
    c.lineTo(end.x - 5, end.y + 5);
    c.stroke();
  }
  c.restore();
}

function drawTrail(c, flight, t) {
  const { trail, ship, elapsed, phase, thrust } = flight;
  const now = ship.time + (phase === 'flying' ? 0 : elapsed);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = thrust ? '#ffad54' : '#80eaff';
  c.fillStyle = gold;
  c.beginPath();
  c.moveTo(ship.x, ship.y);
  const lifetime = thrust ? 1.1 : 1.75;
  let band = 0;
  const stroke = () => {
    c.globalAlpha = (1 - band / 8) * 0.72;
    c.lineWidth = (thrust ? 4.2 : 3.4) * (1 - band / 8);
    c.stroke();
  };
  for (let i = trail.length - 1; i > 0; i--) {
    const p = trail[i];
    const age = now - p.time;
    if (age >= lifetime) break;
    c.lineTo(p.x, p.y);
    const next = Math.floor(age * 8 / lifetime);
    if (next !== band) {
      stroke();
      band = next;
      c.beginPath();
      c.moveTo(p.x, p.y);
    }
    if (thrust && i % 3 === 0) {
      c.fillRect(p.x - age * 21, p.y + Math.sin(i * 4.2 + t) * age * 14, 2, 2);
    }
  }
  stroke();
  c.restore();
}

function drawShip(c, im, flight, t, view, warp) {
  const { ship, heading, thrust, phase, night } = flight;
  const x = mix(ship.x, GATE_X, warp);
  const y = mix(ship.y, gateY(night, ship.time), warp);
  const size = Math.max(68, 48 / view.scale) * (1 - warp);
  if (size <= 0) return;
  c.save();
  c.translate(x, y);
  if (phase === 'wake' || phase === 'miss') c.globalAlpha = 1 - ease(flight.elapsed * 1.65);
  if (phase === 'ready') c.translate(0, Math.sin(t * 1.65) * 2);
  c.rotate(-heading * RAD + warp * Math.PI);
  c.scale(size, size);
  glow(c, 0, 0, 0.84, '#afaaff', 0.26);
  if (thrust) {
    const exhaust = 0.79 + 0.08 * Math.cos(61 * t) + 0.13 * Math.sin(33 * t);
    c.save();
    c.translate(-0.475, 0);
    glow(c, -0.15, 0, 0.7, '#ff8e28', 0.78);
    const flame = c.createLinearGradient(0, 0, -exhaust, 0);
    flame.addColorStop(0, '#fffde0');
    flame.addColorStop(0.22, '#fff8a2');
    flame.addColorStop(0.56, '#ff8a24');
    flame.addColorStop(1, '#ff5c1400');
    c.fillStyle = flame;
    c.beginPath();
    c.moveTo(0, -0.065);
    c.quadraticCurveTo(-0.3, -0.16, -exhaust, 0);
    c.quadraticCurveTo(-0.34, 0.15, 0, 0.065);
    c.fill();
    c.restore();
  }
  c.drawImage(im, -0.5, -0.31, 1, 0.62);
  if (thrust) glow(c, -0.49, 0, 0.27, '#ffd485', 0.86);
  glow(c, 0.16, -0.065, 0.16, '#b2f7ff', 0.14 + 0.36 * ease((x - MOON_X) / 235));
  c.restore();
}

export class Sky {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    if (!this.c) throw new Error('Canvas 2D not available');
    this.art = art;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.view = layout(width, height);
    const density = Math.min(2, devicePixelRatio, Math.sqrt(1600000 / (width * height)));
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
    this.c.setTransform(density, 0, 0, density, 0, 0);
    this.c.lineCap = 'round';
  }

  draw(flight, forecast, time) {
    const { c, art, view } = this;
    const { night, ship, elapsed, phase } = flight;
    const reduced = this.motion.matches;
    const t = reduced ? 0 : time;
    const warp = phase === 'warp' ? ease(elapsed / 0.8) : 0;
    c.clearRect(0, 0, view.w, view.h);
    c.save();
    c.translate(view.w / 2, view.h / 2);
    c.rotate(view.angle);
    const camera = wakeCamera(flight, reduced);
    const scale = view.scale * camera.zoom;
    c.scale(scale, scale);
    c.translate(-camera.x, -camera.y);
    drawPortal(c, art, flight, t, warp);
    drawTrail(c, flight, t);
    if (forecast) drawForecast(c, forecast, phase === 'ready');
    night.stars.forEach(([x], i) => {
      if (flight.collected.has(i)) return;
      const y = starY(night, i, ship.time);
      const r = Math.max(12, 8 / view.scale) * (1 + 0.08 * Math.sin(t * 3.5 + i));
      c.save();
      c.translate(x, y);
      c.rotate(-view.angle + Math.sin(t * 2 + i) * 0.16);
      c.drawImage(art.star, -2.4 * r, -2.4 * r, 4.8 * r, 4.8 * r);
      c.restore();
    });
    drawMoon(c, art, flight, t, view, reduced);
    drawShip(c, art.ship, flight, t, view, warp);
    for (const spark of this.sparks || []) {
      if (time - spark.time >= 0.7) continue;
      const age = clamp((time - spark.time) / 0.7, 0, 1);
      c.globalAlpha = 1 - age;
      const r = 12 + 39 * ease(age);
      for (let i = 0; i < 7; i++) {
        const a = TAU * i / 7;
        c.drawImage(art.star, spark.x + r * Math.cos(a) - 10, spark.y + r * Math.sin(a) - 10, 20, 20);
      }
    }
    c.restore();
  }

  sparkle(ship, time) {
    if (this.motion.matches) return;
    this.sparks = [...(this.sparks || []).filter(s => time - s.time < 0.7), { x: ship.x, y: ship.y, time }];
  }
}
