export const width = 1100;
export const height = 744;
const hz = 60;
export const step = 1 / hz;
export const midnight = 60;
export const waves = ['Twilight Showing', 'Estate Tag Rush', 'Midnight Closing'];
export const rooms = [
  { name: 'Staircase', x: 0, y: 0, w: 396, h: height },
  { name: 'Study', x: 396, y: 0, w: 704, h: 372 },
  { name: 'Parlor', x: 396, y: 372, w: 704, h: 372 },
];
export const roomOf = ({ x, y }) => x < 396 ? 0 : y < 372 ? 1 : 2;
export const threshold = 30;
export const scareRange = 232;
export const hideRange = 187;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const centre = obj => ({ x: obj.x, y: obj.y - obj.h / 2 });
export const visible = s => !s.ghost.inside && s.visibility >= threshold;
export const atRisk = s => !!s.camera && s.camera.room === roomOf(s.ghost) && visible(s);
export const finished = s => s.phase !== 'live' && s.phase !== 'ready';
export const present = s => s.buyers.filter(b => b.fledAt === null);
export const canScare = s => s.visibility < 80 && s.time - s.boo.at >= .65;

const arrivals = [0, 8, 20, 25, 31.5, 40, 44.5, 49, 53, 56.5];
export const totalBuyers = arrivals.length;
const upstairs = [false, true, true, false, true, false, true, true, false, true];
const exposures = [6, 16, 24, 30.5, 38, 43, 48, 52.5, 56.5, 59.7];
const warning = [3.5, 2.8, 2.1];

// Distance along the tour from the front door. People and furniture take
// the same flight of stairs in either direction; only the ghost cuts through.
const door = 37;
const foot = 96;
const rise = 347;
const flight = Math.hypot(396 - foot, rise);
function route(x, up) {
  return x - door + (up ? flight - (396 - foot) : 0);
}

export function position(d, up) {
  if (!up) return { x: door + d, y: 677 };
  const onStairs = clamp((d + door - foot) / flight, 0, 1);
  return {
    x: door + d - onStairs * (flight - (396 - foot)),
    y: 677 - rise * onStairs,
  };
}

function visitor(id) {
  const d = id ? 0 : 794;
  const up = upstairs[id];
  return {
    ...position(d, up), d, up, id, h: 173, face: id ? 1 : -1, fledAt: null,
    offer: arrivals[id] + (id < 2 ? 11 : id < 5 ? 8.5 : 6.4),
    style: 'buyer' + (1 + id % 3),
  };
}

function lot(id, name, price, x, h, up, sale, lift, speed) {
  const d = route(x, up);
  return { id, name, price, x, h, up, sale, lift, speed, d,
    y: position(d, up).y - 13, state: 'available' };
}

export function start() {
  return {
    phase: 'ready', tick: 0, time: 0, wave: 0,
    ghost: { x: 645, y: 494, face: 1, inside: null, target: null },
    visibility: 18, scared: 0, photos: 0, camera: null, photo: null,
    boo: { at: -1 }, note: '', until: 0,
    buyers: [visitor(0)], next: 1, agent: { d: 392, up: false, face: 1 },
    lots: [
      lot('chair', 'Velvet chair', 75, 533, 139, false, 5, 9, 158),
      lot('mirror', 'Brass mirror', 95, 500, 191, true, 22.7, 25.6, 200),
      lot('clock', 'Grandfather clock', 180, 300, 224, false, 33, 35.5, 225),
      lot('sideboard', 'Sideboard', 140, 969, 106, false, 43.2, 45.4, 278),
      lot('armoire', 'Armoire', 250, 971, 220, true, 53.8, 55.9, 330),
    ],
  };
}

export function clock(time) {
  const minute = Math.floor(time * 3);
  const hour = 9 + Math.floor(minute / 60);
  return hour + ':' + String(minute % 60).padStart(2, '0') + (hour === 12 ? ' AM' : ' PM');
}

export function closest(items, point, range) {
  let best;
  for (const item of items) {
    const d = distance(centre(item), point);
    if (d <= range) {
      range = d;
      best = item;
    }
  }
  return best;
}

export function tag(item) {
  if (item.state === 'sold' || item.state === 'moving') return centre(item);
  return { x: item.x + (item.id === 'sideboard' || item.id === 'armoire' ? -39 : 39),
    y: item.y - item.h + 27 };
}

// A tap on a moving person follows them; dragging always flies freely.
export function destination(s, point) {
  const buyers = present(s);
  const lots = s.lots.filter(l => l.state !== 'gone');
  const label = buyers.find(b => Math.abs(Math.max(80, b.x) - point.x) < 75 &&
    Math.abs(b.y - b.h - 38 - point.y) < 32);
  if (label) return { buyer: label.id };
  const ticket = lots.find(l => distance(tag(l), point) < 52);
  if (ticket) return { lot: ticket.id };
  const buyer = buyers.find(b => Math.abs(b.x - point.x) < 68 &&
    point.y > b.y - b.h - 72 && point.y < b.y + 25);
  if (buyer) return { buyer: buyer.id };
  const piece = lots.find(l => Math.abs(l.x - point.x) < (l.id === 'sideboard' ? 95 : 65) &&
    point.y > l.y - l.h - 16 && point.y < l.y + 20);
  return piece ? { lot: piece.id } : point;
}

function message(s, note) {
  s.note = note;
  s.until = s.time + 1.55;
}

function exit(s) {
  if (s.ghost.inside) {
    s.ghost.inside = null;
    message(s, 'Back in the open.');
  }
}

function scare(s, buyer) {
  if (!buyer) return message(s, present(s).length ? 'Glide closer to the buyer.' : 'No buyers in sight.');
  if (s.visibility >= 80) return message(s, 'Too visible! Hide to recharge.');
  if (!canScare(s)) return;
  const g = s.ghost;
  exit(s);
  g.face = buyer.x >= g.x ? 1 : -1;
  buyer.fledAt = s.time;
  s.boo = { at: s.time, x: g.x, y: g.y, gain: Math.min(45, 100 - s.visibility) };
  s.visibility += s.boo.gain;
  s.scared++;
  message(s, 'Buyer fled! Hide in a tagged piece to fade.');
}

function enter(s, item) {
  if (!item) return message(s, 'Move closer to a price tag.');
  Object.assign(s.ghost, centre(item), { inside: item.id, target: null });
  s.until = 0;
}

export function act(s, action, target) {
  if (finished(s)) return;
  s.phase = 'live';
  const g = s.ghost;
  g.target = null;
  if (action === 'scare') {
    scare(s, closest(present(s), g, scareRange));
  } else if (action === 'hide') {
    if (g.inside) exit(s);
    else enter(s, closest(s.lots.filter(l => l.state !== 'gone'), g, hideRange));
  } else {
    if (g.inside && target?.lot === g.inside) return exit(s);
    exit(s);
    g.target = target ?? null;
  }
}

function fly(s, dx, dy) {
  const g = s.ghost;
  if (g.inside) {
    Object.assign(g, centre(s.lots.find(l => l.id === g.inside)));
    s.visibility = Math.max(0, s.visibility - 46 * step);
    return;
  }
  const target = g.target;
  const stride = step * 530;
  let amount = stride;
  if (target) {
    const buyer = present(s).find(b => b.id === target.buyer);
    const lot = s.lots.find(l => l.id === target.lot && l.state !== 'gone');
    if (!buyer && !lot && target.x === undefined) {
      g.target = null;
      return;
    }
    const to = buyer || lot ? centre(buyer || lot) : target;
    const d = distance(g, to);
    if (d <= (buyer ? 145 : lot ? 74 : stride)) {
      g.target = null;
      if (buyer) return scare(s, buyer);
      if (lot) return enter(s, lot);
      amount = d;
    }
    dx = to.x - g.x;
    dy = to.y - g.y;
  }
  const scale = amount / (Math.hypot(dx, dy) || 1);
  if (dx) g.face = Math.sign(dx);
  g.x = clamp(g.x + dx * scale, 54, width - 54);
  g.y = clamp(g.y + dy * scale, 80, height - 65);
}

function sales(s) {
  for (const l of s.lots) {
    if (l.state === 'gone' || s.time < l.sale - 2.5) continue;
    if (s.time < l.sale) l.state = 'inspecting';
    else if (s.time < l.lift) l.state = 'sold';
    else {
      l.state = 'moving';
      l.d = Math.max(0, l.d - l.speed * step);
      Object.assign(l, position(l.d, l.up));
      l.y -= 13 + Math.min(24, 130 * (s.time - l.lift));
      if (!l.d) {
        if (s.ghost.inside === l.id) {
          Object.assign(s.ghost, centre(l));
          s.phase = 'sold';
          return;
        }
        l.state = 'gone';
      }
    }
  }
}

function tour(s) {
  if (s.time >= arrivals[s.next]) s.buyers.push(visitor(s.next++));
  for (const b of s.buyers) {
    if (b.fledAt !== null) {
      if (s.time - b.fledAt > .24) {
        b.face = -1;
        b.d = Math.max(0, b.d - 525 * step);
      }
    } else {
      const age = s.time - arrivals[b.id];
      const stop = route(b.id % 2 ? 915 : 831, b.up);
      const travelled = (b.id ? 0 : 794) + age * [126, 167, 207][b.id < 2 ? 0 : b.id < 5 ? 1 : 2];
      const looking = Math.max(0, travelled - stop);
      b.d = Math.min(travelled, stop) - 119 * (1 - Math.cos(looking / 148));
      b.face = looking && Math.sin(looking / 148) >= 0 ? -1 : 1;
      if (s.time >= b.offer) s.phase = 'offer';
    }
    Object.assign(b, position(b.d, b.up));
  }
  s.buyers = s.buyers.filter(b => b.fledAt === null || b.d > 0);
  const lead = present(s)[0];
  const a = s.agent;
  const changeFloor = lead && lead.up !== a.up;
  const aim = changeFloor ? 0 : lead ? Math.max(0, lead.d - 140) : 0;
  const pace = (lead && !changeFloor ? 183 : 320) * step;
  a.d += clamp(aim - a.d, -pace, pace);
  a.face = a.d > aim ? -1 : 1;
  if (!a.d && lead) a.up = lead.up;
}

function photograph(s) {
  const shutter = exposures[s.photos];
  const delay = warning[s.wave];
  if (!s.camera && s.time >= shutter - delay) {
    s.camera = { room: roomOf(s.ghost), shutter, delay, focus: s.ghost.x };
  }
  if (s.time >= shutter) {
    const caught = atRisk(s);
    s.photo = { room: s.camera.room, time: s.time, caught };
    s.photos++;
    s.camera = null;
    if (caught) s.phase = 'caught';
  }
}

export function advance(s, dx = 0, dy = 0) {
  if (s.phase !== 'live') return;
  s.tick++;
  s.time = Math.min(midnight, s.tick / hz);
  sales(s);
  if (finished(s)) return;
  fly(s, dx, dy);
  tour(s);
  if (finished(s)) return;
  // An offer due on the hour belongs to the showing that just ended.
  s.wave = Math.min(2, Math.floor(s.time / 20));
  photograph(s);
  if (s.time === midnight && !finished(s)) s.phase = present(s).length ? 'late' : 'won';
}
