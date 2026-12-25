import { distance, EXIT, HALF_DOG, primed, target } from './order.js';
import { drop, flood, ribbon, splat, squirt } from './sauce.js';

const TAU = 2 * Math.PI;

async function load(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  await image.decode();
  return image;
}

export function geometry(w, h) {
  const ratio = w / h;
  const portrait = ratio < 1.08;
  const width = Math.min(w * (portrait ? .47 : .445), h * .81);
  return {
    w, h, portrait, width,
    x: w * (portrait ? .56 : .53), y: h * (portrait ? .774 : .741),
    neck: h * (portrait ? .602 : .54),
    tilt: portrait ? .28 : ratio < 1.48 || w < 520 ? .36 : .52,
    length: portrait ? Math.min(h * (.41 - .11 * ratio), w * .58) : h * .51,
  };
}

export function boatX(view, dog, time) {
  const { w, width, x } = view;
  const d = distance(dog, time);
  // Keep collision space 1:1 under the nozzle; coast out to the
  // edge at the same time on an ultrawide and on a small phone.
  const edge = d > 0 ? w - x : x;
  const intoExit = Math.max(0, (Math.abs(d) - HALF_DOG) / (EXIT - HALF_DOG));
  const extra = edge + width * (.5 - EXIT);
  return x + d * width + Math.sign(d) * extra * Math.min(1, intoExit) ** 2;
}

function shade(c, x, y, w, h, color) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, color);
  shadow.addColorStop(.58, color);
  shadow.addColorStop(1, 'transparent');
  c.fillStyle = shadow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function serveMarks(c, { x, y, width }, ready) {
  c.save();
  c.translate(x, y + width * .058);
  c.scale(width, width);
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = .009;
  c.strokeStyle = ready ? '#883006' : '#17555198';
  c.fillStyle = ready ? '#ffcd31' : '#fff9d9cf';
  for (const sign of [1, -1]) {
    c.save();
    c.scale(sign, 1);
    c.beginPath();
    c.moveTo(.35, -.127);
    c.lineTo(.435, -.127);
    c.lineTo(.52, .146);
    c.lineTo(.39, .146);
    c.stroke();
    c.restore();
  }
  for (const sign of [1, -1]) {
    c.save();
    c.scale(1, sign);
    c.beginPath();
    c.moveTo(-.038, .222);
    c.lineTo(0, .185);
    c.lineTo(.038, .222);
    c.lineTo(0, .212);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
  c.restore();
}

function steam(c, x, y, width, clock) {
  c.save();
  c.translate(x, y);
  c.scale(width, width);
  c.lineWidth = .008;
  c.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const u = (clock * .57 + i * .3 + 1) % 1;
    c.strokeStyle = 'rgba(255,253,223,' + (.66 * Math.sin(u * Math.PI)) + ')';
    const left = i * .165 + .02 * Math.cos(u * TAU);
    const top = -.13 - u * .12;
    c.beginPath();
    c.moveTo(left, top);
    c.bezierCurveTo(left + .045, top - .067, left - .05, top - .07, left, top - .14);
    c.stroke();
  }
  c.restore();
}

function boat(c, img, dog, x, y, width, clock, calm) {
  const height = width * img.height / img.width;
  const left = x - width / 2;
  const top = y - height * .36;
  const bottom = top + height;
  c.save();
  c.globalAlpha = .17;
  c.translate(left, bottom);
  c.scale(1, -.52);
  c.drawImage(img, 0, 0, width, height);
  c.restore();
  shade(c, x + .037 * width, bottom, width * .6, width * .066, '#542a1769');
  shade(c, x, bottom, width * .48, width * .025, '#361807ca');
  if (!calm) steam(c, x, y, width, clock);
  c.drawImage(img, left, top, width, height);
  if (dog.ribbon) ribbon(c, x, y, width, dog.ribbon);
  if (dog.hits > 1) splat(c, x, y, width * .26);
}

function bottle(c, img, s, view, clock, calm, finish) {
  const { length, tilt, neck, x } = view;
  const age = s.time - s.lastHit + finish;
  const jolt = calm ? 0 : Math.exp(-age * 10) * (s.hard ? 1.6 : 1);
  const wobble = Math.sin(age * 76) * jolt;
  const angle = tilt + .086 * wobble + (calm ? 0 : .017 * Math.sin(clock * 2));
  const mouth = {
    x: x + length * .026 * wobble,
    y: neck + length * (.064 * jolt + (calm ? 0 : .011 * Math.cos(clock * 2.6))),
  };
  c.save();
  c.translate(mouth.x, mouth.y);
  c.rotate(angle);
  c.scale(length, length);
  c.drawImage(img, -1 / 6, -.981, 1 / 3, 1);
  // The meniscus, air pocket and lip tell the player how close the plug is to breaking.
  const fill = s.pressure;
  const lift = Math.min(1, age * 3.2);
  c.beginPath();
  c.ellipse(0, -.065 + fill * .05, .041, .008 + .003 * wobble, -.12, 0, TAU);
  c.fillStyle = '#890d04a6';
  c.fill();
  c.lineWidth = .004;
  c.strokeStyle = '#ffb87b9e';
  c.stroke();
  if (fill > 0) {
    const cy = -.046 - (.04 + lift * .13) * fill;
    for (let i = 0; i < 3; i++) {
      const bx = .014 * Math.cos(3 * lift + 4 * i);
      const by = cy + i * .025;
      if (by > -.028) continue;
      const radius = (.011 + fill * .009) / (1 + i * .72);
      c.beginPath();
      c.arc(bx, by, radius, 0, TAU);
      c.fillStyle = '#ffab61af';
      c.fill();
      c.strokeStyle = '#760604a8';
      c.stroke();
      c.fillStyle = '#fff3cf';
      c.beginPath();
      c.arc(bx - radius * .37, by - radius * .38, radius * .35, 0, TAU);
      c.fill();
    }
  }
  c.rotate(-angle);
  const bead = .009 + .038 * fill;
  const swell = primed(s) ? 1.37 : 1;
  const stretch = calm ? 1 : 1 + .08 * Math.sin(clock * 7);
  if (!s.jets.length) drop(c, -.005, bead * .9, bead, bead * swell * stretch);
  c.restore();
  return mouth;
}

export async function dinerView(scene) {
  const canvas = scene.querySelector('canvas');
  const c = canvas.getContext('2d');
  const keys = ['dog', 'bottle', 'wave', 'diner', 'booth', 'mess', 'spill'];
  const art = Object.fromEntries(await Promise.all(keys.map(async key => [key, await load(key)])));
  let view;
  let backdrop;

  function resize() {
    view = geometry(scene.clientWidth, scene.clientHeight);
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3200000 / (view.w * view.h)));
    canvas.width = Math.round(view.w * density);
    canvas.height = Math.round(view.h * density);
    c.scale(density, density);
  }

  function draw(s, clock, calm, finish) {
    const { x, y, w, h, width, portrait } = view;
    if (!w || !h) return;
    const wave = s.phase === 'wave';
    const dirty = wave && (calm || finish >= .43);
    const room = portrait ? (dirty ? art.spill : art.booth) : (dirty ? art.mess : art.diner);
    if (room !== backdrop) {
      backdrop?.remove();
      backdrop = room;
      room.className = 'kp-backdrop';
      room.alt = '';
      room.draggable = false;
      scene.prepend(room);
    }
    c.clearRect(0, 0, w, h);
    shade(c, x + width * .08, y + width * .045, width * .24, width * .07, '#3c201f35');
    if (!dirty) serveMarks(c, view, primed(s) && target(s)?.hits === 0);
    for (const time of s.marks) splat(c, x, y + width * .105, width * Math.min(.19, (s.time - time) * 1.2));
    for (const dog of s.dogs) {
      const center = boatX(view, dog, s.time);
      if (center < -width * .55 || center > w + width * .55) continue;
      boat(c, art.dog, dog, center, y, width, clock, calm);
      if (dirty) splat(c, center, y, width * .56);
    }
    const mouth = bottle(c, art.bottle, s, view, clock, calm, finish);
    for (const jet of s.jets) {
      const dx = jet.dog && boatX(view, jet.dog, s.time);
      squirt(c, jet, s, view, mouth, dx, calm);
    }
    if (wave) flood(c, art, view, mouth, finish, calm);
  }
  resize();
  return { draw, resize };
}
