export const volumes = [
  { number: '523.7', title: 'The Sun', art: 'sun', color: '#ff7962', ink: '#892828' },
  { number: '910.4', title: 'Voyages', art: 'compass', color: '#52ecc2', ink: '#09604d' },
  { number: '629.4', title: 'Spaceflight', art: 'saturn', color: '#68baff', ink: '#134a97' },
  { number: '398.2', title: 'Moon Tales', art: 'crescent', color: '#db91ff', ink: '#713597' },
];

export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const polar = (center, angle, r) => ({
  x: center.x + Math.cos(angle) * r,
  y: center.y + Math.sin(angle) * r,
});
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const rest = { vx: 0, vy: 0 };
const rings = [.73, .91, 1, .61];
const bearings = [3.87, 1.13, 2.49, 5.66];

export function chart(width, height) {
  const aspect = width / height;
  const tall = aspect < 1.32;
  const w = tall ? 700 : 600 * Math.min(aspect, 3.08);
  const h = tall ? clamp(700 / aspect, 580, 1220) : 600;
  const scale = Math.min(width / w, height / h);
  const point = (x, y) => ({ x: w * x, y: h * y });
  const library = tall ? point(.5, .365) : point(.423, .502);
  const rx = w * (tall ? .41 : .286);
  const ry = h * (tall ? .224 : .41);
  return {
    w, h, tall, scale, library, rx, ry, tilt: tall ? -.09 : -.14,
    globe: Math.min(rx * .485, ry * .558),
    planet: tall
      ? { ...point(.644, .79), r: Math.min(86, h * .09), angle: .32 }
      : { ...point(.818, .5), r: Math.min(92, w * .077), angle: -.37 },
    spawn: tall ? point(.314, .098) : point(.107, .47),
    berths: tall
      ? [point(.114, .116), point(.145, .674), point(.852, .101)]
      : [point(.10, .235), point(.09, .78), point(.657, .158)],
    range: tall ? 160 : 154,
    size: clamp(.59 / scale, 1, 1.3),
  };
}

export function shelfPoint(map, ring, a) {
  const x = map.rx * ring * Math.cos(a);
  const y = map.ry * ring * Math.sin(a);
  const c = Math.cos(map.tilt), s = Math.sin(map.tilt);
  return { x: map.library.x + c * x - s * y, y: map.library.y + s * x + c * y };
}

export function openShift(map, night = false, random = Math.random) {
  const offset = night ? 1 + Math.floor(random() * 2) : 0;
  const books = volumes.map((volume, id) => ({
    ...volume, id, ring: rings[id], berth: (id + offset) % 3,
    shelved: false, hiding: id === 3, angle: map.planet.angle, exposed: false,
    loose: false, ...rest,
  }));
  const shift = {
    phase: 'ready', time: 0, light: 100, night, grace: night ? 10 : 24,
    fee: night ? 3 : 1.5, books, count: 0, tug: { ...rest, angle: -.7 },
    tow: null, order: null, events: [], notice: '', until: 0, close: false,
  };
  reframe(shift, map);
  return shift;
}

export function reframe(s, map) {
  const old = s.map;
  s.map = map;
  s.order = null;
  function move(body) {
    body.x *= map.w / old.w;
    body.y *= map.h / old.h;
    confine(body, map, 26);
  }
  if (s.phase === 'ready') Object.assign(s.tug, map.spawn);
  else move(s.tug);
  for (const b of s.books) {
    placeShelf(s, b);
    if (b.hiding) evade(s, b, 0);
    else if (b.loose && !b.shelved) move(b);
    else if (!b.shelved) drift(s, b);
  }
}

function placeShelf(s, b) {
  const a = bearings[b.id] + (s.night ? s.time * .16 : 0);
  b.slot = shelfPoint(s.map, b.ring, a);
  if (b.shelved) Object.assign(b, b.slot);
}

function drift(s, b) {
  const home = s.map.berths[b.berth];
  const a = s.time * (s.night ? .91 : .54) * (b.id % 2 ? -1 : 1);
  b.x = home.x + Math.sin(a) * 24;
  b.y = home.y + Math.sin(a * .81 + b.id) * 17;
}

export function flankPoint(s) {
  const { planet, w, h, size } = s.map;
  const p = polar(planet, planet.angle, planet.r + 94);
  return { x: Math.min(w - 40 * size, p.x), y: Math.min(h - 40 * size, p.y) };
}

function evade(s, b, dt) {
  const p = s.map.planet;
  const near = distance(p, s.tug) < p.r + 214;
  // The book keeps to the cone of shadow, even if that corners it.
  const arc = s.night ? 1.09 : .88;
  const target = p.angle + (near
    ? clamp(turn(heading(s.tug, p) - p.angle), -arc, arc)
    : .2 * Math.sin(s.time));
  const speed = (s.night ? 1.28 : .83) * dt;
  b.angle += clamp(turn(target - b.angle), -speed, speed);
  const alignment = Math.cos(heading(p, s.tug) - b.angle);
  b.exposed = near && alignment > .24;
  const reach = clamp((alignment + .4) * 1.6, 0, 1);
  Object.assign(b, polar(p, b.angle, p.r * .91 + 38 * reach));
  if (near && !s.close) {
    s.events.push('rustle');
    if (!s.tow && !b.exposed) say(s, 'Flank the planet. Catch the book from its side.');
  }
  s.close = near;
}

export const fineRate = s => s.time < s.grace ? 0 : (s.books.length - s.count) * s.fee;
export const finished = s => s.phase === 'won' || s.phase === 'lost';
export const canLatch = (s, b) => !b.shelved && (!b.hiding || b.exposed)
  && distance(s.tug, b) <= s.map.range;

export function closest(s, point, radius, filter = () => true) {
  let match = null;
  for (const b of s.books) {
    if (b.shelved || !filter(b)) continue;
    const d = distance(point, b);
    if (d <= radius) {
      match = b;
      radius = d;
    }
  }
  return match;
}

function say(s, text) {
  s.notice = text;
  s.until = s.time + 2.1;
}

function connect(s, b) {
  b.hiding = false;
  b.loose = true;
  s.tow = b;
  s.tug.vx *= .2;
  s.tug.vy *= .2;
  s.order = s.order?.next ?? null;
  s.events.push('latch');
  s.until = 0;
}

export function toggle(s) {
  if (finished(s)) return;
  s.phase = 'playing';
  s.order = null;
  if (s.tow) {
    s.tow = null;
    s.events.push('release');
    say(s, 'Tether released. The book keeps its momentum.');
  } else {
    const b = closest(s, s.tug, s.map.range, book => canLatch(s, book));
    if (b) connect(s, b);
    else {
      s.events.push('miss');
      say(s, s.close && s.books[3].hiding ? 'Swing around to its side of the planet.' : 'Move closer to a book to latch.');
    }
  }
}

export function seek(s, book) {
  if (finished(s) || s.tow || book.shelved) return;
  s.phase = 'playing';
  s.until = 0;
  s.order = { book };
  if (canLatch(s, book)) connect(s, book);
  else if (book.hiding && !book.exposed) {
    // A tap from the wrong side reaches the near horizon, not through the globe.
    const p = s.map.planet;
    s.order = polar(p, heading(p, s.tug), p.r + 52);
    say(s, 'Go around the planet, then tap the purple book.');
  }
}

export function steer(s, point, dragging = false) {
  if (finished(s)) return;
  s.phase = 'playing';
  s.until = 0;
  const load = s.tow ?? (dragging && s.order?.book);
  const order = load && distance(point, load.slot) < 64 * s.map.size ? { slot: load } : point;
  if (dragging && s.order?.book) s.order.next = order;
  else s.order = order;
}

function confine(body, map, margin) {
  for (const [key, max] of [['x', map.w], ['y', map.h]]) {
    const value = clamp(body[key], margin, max - margin);
    if (value !== body[key]) body['v' + key] *= -.24;
    body[key] = value;
  }
  const p = map.planet;
  const d = distance(body, p);
  if (d >= p.r + margin) return;
  const a = heading(p, body);
  Object.assign(body, polar(p, a, p.r + margin));
  const inward = Math.min(0, body.vx * Math.cos(a) + body.vy * Math.sin(a));
  body.vx -= inward * Math.cos(a);
  body.vy -= inward * Math.sin(a);
}

// Aim for the tangent when the planet blocks a course. A little extra clearance
// for the tug leaves room for its trailing load to round the same limb.
function course(from, to, p, clearance) {
  const direct = heading(from, to);
  const offset = turn(direct - heading(from, p));
  const d = distance(from, p);
  const tangent = Math.asin(Math.min(1, (p.r + clearance) / d));
  if (Math.abs(offset) >= tangent || distance(from, to) < Math.sqrt(Math.max(0, d*d - (p.r + clearance)**2))) return direct;
  return heading(from, p) + (offset < 0 ? -tangent : tangent);
}

function fly(s, dt, dx, dy) {
  const { tug, map, order } = s;
  const p = map.planet;
  let speed = s.tow ? 380 : 490;
  let angle = tug.angle;
  if (dx || dy) {
    s.order = null;
    angle = Math.atan2(dy, dx);
  } else if (order) {
    const goal = order.book ?? order.slot?.slot ?? order;
    const d = distance(tug, goal);
    speed = Math.min(speed, d * 6.4);
    angle = course(tug, goal, p, 37);
    if (d < 5 && !order.book && !order.slot) s.order = null;
  } else speed = 0;
  const gravity = 195 * Math.max(0, 1 - (distance(tug, p) - p.r) / 137);
  const pull = heading(tug, p);
  const gain = speed ? 9 : 6.2;
  tug.vx += dt * ((Math.cos(angle) * speed - tug.vx) * gain + gravity * Math.cos(pull));
  tug.vy += dt * ((Math.sin(angle) * speed - tug.vy) * gain + gravity * Math.sin(pull));
  tug.x += tug.vx * dt;
  tug.y += tug.vy * dt;
  if (speed > 25) tug.angle += turn(angle - tug.angle) * Math.min(1, dt * 14);
  confine(tug, map, 30);
  if (s.order?.book && canLatch(s, s.order.book)) connect(s, s.order.book);
}

function haul(s, b, dt) {
  const { map, tug } = s;
  if (b === s.tow) {
    const d = distance(tug, b);
    const length = 125 * map.size;
    const reel = clamp((distance(tug, b.slot) - 10) / (length + 20), 0, 1);
    const force = (d - length * reel) * 108;
    const a = course(b, tug, map.planet, 25);
    b.vx += dt * (force * Math.cos(a) - 13 * b.vx);
    b.vy += dt * (force * Math.sin(a) - 13 * b.vy);
    const recoil = Math.max(0, d - length - 18) * 4;
    tug.vx -= dt * recoil * Math.cos(a);
    tug.vy -= dt * recoil * Math.sin(a);
  } else {
    b.vx *= Math.exp(-2.6 * dt);
    b.vy *= Math.exp(-2.6 * dt);
  }
  b.x += dt * b.vx;
  b.y += dt * b.vy;
  confine(b, map, 26);
  if (distance(b, b.slot) > 44 * map.size) return;
  Object.assign(b, b.slot, rest, { shelved: true, stamp: s.time });
  s.count++;
  if (b === s.tow) s.tow = null;
  if (s.order?.slot === b) {
    s.order = polar(b.slot, heading(map.library, b.slot) + Math.PI / 2, 97);
  } else if (s.order?.book === b) s.order = null;
  s.events.push('stamp');
  say(s, b.number + ' shelved! ' + (s.books.length - s.count) + ' to go.');
  if (s.count === s.books.length) {
    s.phase = 'won';
    s.events.push('won');
  }
}

export function advance(s, seconds, dx = 0, dy = 0) {
  while (seconds > 0 && s.phase === 'playing') {
    const dt = Math.min(seconds, 1 / 90);
    seconds -= dt;
    const previous = s.time;
    s.time += dt;
    if (previous < s.grace && s.time >= s.grace) s.events.push('bell');
    s.light = Math.max(0, s.light - Math.min(dt, Math.max(0, s.time - s.grace)) * fineRate(s));
    if (!s.light) {
      s.phase = 'lost';
      s.events.push('lost');
      break;
    }
    for (const b of s.books) {
      placeShelf(s, b);
      if (b.hiding) evade(s, b, dt);
      else if (!b.shelved && !b.loose) drift(s, b);
    }
    fly(s, dt, dx, dy);
    for (const b of s.books) {
      if (!b.shelved && b.loose) haul(s, b, dt);
    }
  }
}

export function updateRecord(s, previous) {
  if (s.phase !== 'won') return previous;
  return {
    time: Math.min(s.time, previous?.time ?? Infinity),
    light: Math.max(s.light, previous?.light ?? 0),
  };
}
