export const sounds = {
  Squeak: '#ffcb64', Chime: '#ffe399', Lullaby: '#cdb0ff', 'Name-Hum': '#76e7ff',
  Purr: '#ffabb8', Wail: '#ff796b', Tick: '#b8e878', Footstep: '#b6cee9',
};

export const wings = [
  { name: 'Marble Hall', number: 'I', room: 'hall', brief: 'One guard. One suspicious ankle.' },
  { name: 'Alarm Gallery', number: 'II', room: 'gallery', brief: 'A laser with a taste for cat sounds.' },
  { name: 'Grand Rotunda', number: 'III', room: 'rotunda', brief: 'Two guards. Three pockets. No alibi.' },
];

const names = {
  shoes: 'shoes', statue: 'statue', muse: 'far statue', cat: 'cat', alarm: 'alarm',
  clock: 'clock', rope: 'velvet rope', gramophone: 'gramophone', diamond: 'diamond', exit: 'exit',
};

function exhibit(id, x, y, sound) {
  return { id, x, y, sound, name: names[id], radius: id === 'rope' ? 56 : 42 };
}

function collection(index) {
  const items = index === 0 ? [
    exhibit('statue', 180, 304, 'Chime'), exhibit('clock', 425, 236, 'Tick'),
    exhibit('gramophone', 405, 478, 'Lullaby'), exhibit('rope', 794, 501, 'Footstep'),
    exhibit('diamond', 827, 267, 'Name-Hum'),
  ] : index === 1 ? [
    exhibit('statue', 163, 306, 'Chime'), exhibit('gramophone', 405, 249, 'Lullaby'),
    exhibit('cat', 360, 512, 'Purr'), exhibit('alarm', 540, 382, 'Wail'),
    exhibit('clock', 836, 232, 'Tick'), exhibit('diamond', 815, 467, 'Name-Hum'),
  ] : [
    exhibit('statue', 143, 294, 'Footstep'), exhibit('cat', 348, 241, 'Purr'),
    exhibit('gramophone', 348, 498, 'Lullaby'), exhibit('rope', 531, 522, 'Chime'),
    exhibit('alarm', 526, 341, 'Wail'), exhibit('muse', 722, 265, 'Chime'),
    exhibit('clock', 911, 235, 'Tick'), exhibit('diamond', 852, 500, 'Name-Hum'),
  ];
  return Object.fromEntries(items.map(item => [item.id, item]));
}

export const exit = { id: 'exit', name: 'exit', x: 90, y: 511 };
export const laser = 610;
export const sight = { length: 207, angle: 0.5 };
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const floor = (x, y) => ({ x: clamp(x, 44, 956), y: clamp(y, 204, 553) });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const reach = 91;

function guard(name, x, y, direction) {
  return {
    name, x, y, lane: x, direction, mode: 'patrol', angle: direction * Math.PI / 2,
    target: null, time: 0, exposure: 0, stride: 0, face: -1, heard: null, reaction: '',
  };
}

function move(actor, target, amount = Infinity) {
  const length = distance(actor, target);
  if (length < 0.001) return;
  const k = Math.min(1, amount / length);
  if (Math.abs(target.x - actor.x) > 1) actor.face = Math.sign(target.x - actor.x);
  actor.x += (target.x - actor.x) * k;
  actor.y += (target.y - actor.y) * k;
  actor.stride += length * k;
}

// Visibility graph for tap-to-walk. Only the plinths obstruct movement;
// crossing a beam is a choice, never silently routed around.
function route(start, goal, obstacles) {
  function clear(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return obstacles.every(o => {
      const t = clamp(((o.x - a.x) * dx + (o.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(a.x + t * dx - o.x, a.y + t * dy - o.y) >= o.radius - 0.01;
    });
  }
  if (clear(start, goal)) return [goal];
  const nodes = [start, goal];
  for (const o of obstacles) {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      nodes.push(floor(o.x + dx * o.radius, o.y + dy * o.radius));
    }
  }
  const open = new Set(nodes);
  const costs = new Map([[start, 0]]);
  const from = new Map();
  while (open.size) {
    let best;
    for (const node of open) {
      if (costs.has(node) && (!best || costs.get(node) < costs.get(best))) best = node;
    }
    if (!best) return [];
    if (best === goal) {
      const path = [];
      for (let p = goal; p !== start; p = from.get(p)) path.unshift(p);
      return path;
    }
    open.delete(best);
    for (const next of open) {
      const cost = costs.get(best) + distance(best, next);
      if (cost < (costs.get(next) ?? Infinity) && clear(best, next)) {
        costs.set(next, cost);
        from.set(next, best);
      }
    }
  }
}

function outside(point, obstacles, from = point) {
  for (const o of obstacles) {
    if (distance(point, o) < o.radius) {
      const angle = Math.atan2(point.y - o.y, point.x - o.x);
      const y = o.y + Math.sin(angle) * o.radius;
      point = floor(o.x + Math.cos(angle) * o.radius, y);
      // At a wall, slide to the intersection with the rim instead of clipping inside it.
      if (point.y !== y) {
        const dx = Math.sqrt(o.radius ** 2 - (point.y - o.y) ** 2);
        point.x = o.x + (from.x < o.x ? -dx : dx);
      }
    }
  }
  return point;
}

export class Heist {
  constructor(index, alias = 'Echo', emit = () => {}) {
    this.index = index;
    this.alias = alias;
    this.emit = emit;
    this.items = collection(index);
    this.objects = Object.values(this.items);
    this.player = { ...exhibit('shoes', 220, 498, 'Squeak'), stride: 0, face: 1, moving: false };
    this.guards = index === 2 ? [guard('Bert', 477, 367, -1), guard('Gil', 819, 340, 1)]
      : [guard('Bert', index ? 654 : 610, 404, -1)];
    this.phase = 'playing';
    this.slots = [null, null, null];
    this.selected = -1;
    this.pocket = -1;
    this.path = [];
    this.time = 0;
    this.hum = 0.35;
    this.step = 0;
    this.reachTime = 0;
    this.carrying = false;
    this.frisked = new Set();
    this.purred = false;
    this.noisySteps = 0;
  }

  get armed() { return this.slots[this.selected]; }
  get sleeping() { return this.items.diamond.sound === 'Lullaby'; }

  near() {
    let best = this.carrying && distance(exit, this.player) < reach ? exit : null;
    for (const o of this.objects) {
      if (this.carrying && o.id === 'diamond') continue;
      if (distance(o, this.player) <= reach && (!best || distance(o, this.player) < distance(best, this.player))) best = o;
    }
    return best ?? this.player;
  }

  action(o, tag = false) {
    if (o === exit) return 'Escape';
    if (!this.armed && o.id === 'diamond' && !tag) return 'Take diamond';
    if (!this.armed) return o.sound ? 'Peel ' + o.sound : 'Quiet ' + o.name;
    return (o.sound ? 'Swap ' : 'Stick ') + this.armed;
  }

  select(index) {
    if (this.phase !== 'playing' || !Number.isInteger(index) || index < 0 || index > 2) return;
    this.cancel();
    this.pocket = this.slots[index] ? -1 : index;
    this.selected = this.slots[index] && this.selected !== index ? index : -1;
    this.emit({ type: 'select', sound: this.armed });
  }

  cancel() {
    this.path = [];
    this.destination = null;
    this.player.moving = false;
  }

  walk(point, object = null, tag = false) {
    if (this.phase !== 'playing') return;
    this.cancel();
    if (object === this.player || (object && distance(object, this.player) <= reach)) {
      this.interact(object, tag);
      return;
    }
    // Approach the lyre side so the guard has the extended ankle to himself.
    const statue = object?.id === 'statue' || object?.id === 'muse';
    const obstacles = statue ? this.objects : this.objects.filter(o => o !== object);
    const goal = statue ? { x: object.x - 80, y: object.y + 22 } :
      object || outside(floor(point.x, point.y), obstacles);
    this.path = route(this.player, goal, obstacles);
    this.destination = this.path.length && object ? { object, tag, goal } : null;
  }

  interact(o = this.near(), tag = false) {
    if (this.phase !== 'playing' || distance(this.player, o) > reach) return;
    this.cancel();
    if (o === exit) {
      if (this.carrying) this.phase = 'won';
      else this.note('Bring the diamond to the exit.');
      return;
    }
    if (o.id === 'diamond' && this.carrying) return;
    if (o !== this.player) this.player.face = Math.sign(o.x - this.player.x) || this.player.face;
    this.reachTime = 0.35;
    if (o.id === 'diamond' && !this.armed && !tag) {
      this.carrying = true;
      if (this.sleeping) {
        this.ring(o, 'Lullaby', 'Zzz…');
        this.note('Diamond asleep. Back to the exit!');
      } else {
        this.alarm('Name-Hum', 'diamond', this.player);
      }
      return;
    }

    const incoming = this.armed;
    const outgoing = o.sound;
    if (!incoming && !outgoing) return this.note('Quiet. Select a sound to stick here.');
    const slot = incoming ? this.selected : this.pocket >= 0 ? this.pocket : this.slots.indexOf(null);
    if (slot < 0) return this.note('Satchel full! Stick a sound on a quiet object.');
    this.slots[slot] = outgoing;
    o.sound = incoming || null;
    this.selected = incoming ? -1 : slot;
    this.pocket = -1;
    this.emit({ type: 'trade', object: o, slot, incoming, outgoing });
    if (o === this.player) {
      this.step = 0;
      this.note(incoming ? incoming + ' on shoes' : 'Silent steps');
    } else if (o.id === 'diamond') {
      if (this.sleeping) {
        this.ring(o, 'Lullaby', 'Zzz…');
        this.note('Asleep! Tap the diamond to take it.');
      } else this.note('Only Lullaby keeps the diamond quiet.');
    } else if (incoming) {
      this.sound(o, incoming);
    }
  }

  note(text) { this.emit({ type: 'note', text }); }

  ring(source, sound, text = sound, loud = false) {
    this.emit({ type: 'ring', source, sound, text, loud });
  }

  alarm(sound, source, point, culprit) {
    if (this.phase !== 'playing') return;
    this.phase = 'alert';
    this.cancel();
    this.lockdown = 3;
    const who = culprit ? culprit.name : this.guards.map(g => g.name).join(' & ');
    let advice = 'Peel the noise off your shoes before walking.';
    if (source === 'diamond') advice = 'Swap Lullaby from the gramophone onto the diamond before taking it.';
    else if (source === 'alarm') advice = 'Swap the cat’s Purr onto the alarm. An empty sensor has a backup wail.';
    else if (source === 'beam') advice = 'Stay out of the light. Plant Squeak on a statue to draw the guard away.';
    else if (source !== 'shoes') advice = 'Use Squeak on marble. Keep dangerous tags in your satchel.';
    this.failure = { sound, source, who, advice };
    this.ring(point, sound, source === 'diamond' ? this.alias + '!' : sound, true);
    for (const g of this.guards) {
      g.mode = 'chase';
      g.reaction = source === 'diamond' ? this.alias + '!' : sound + '!';
      g.target = this.player;
      g.time = 0;
    }
  }

  sound(o, sound) {
    if (sound === 'Wail' || sound === 'Name-Hum') return this.alarm(sound, o.id, o);
    this.ring(o, sound);
    const gentle = sound === 'Purr' || sound === 'Lullaby';
    const statue = o.id === 'statue' || o.id === 'muse';
    const nearest = statue && this.guards.reduce((a, b) => distance(o, a) < distance(o, b) ? a : b);
    for (const g of this.guards) {
      if (distance(o, g) > (sound === 'Tick' ? 180 : 555)) continue;
      if (gentle) {
        g.reaction = sound === 'Purr' ? 'Aww…' : 'Zzz…';
        g.smile = 1.2;
        if (g.mode !== 'frisk' && g.mode !== 'decoy') {
          g.mode = 'doze';
          g.time = 0;
          g.exposure = 0;
        }
      } else if (statue ? g === nearest : !['frisk', 'decoy', 'doze'].includes(g.mode)) {
        g.exposure = 0;
        g.time = 0;
        g.heard = { sound, source: o.id };
        g.reaction = sound + '?';
        g.mode = statue ? 'decoy' : 'investigate';
        g.target = statue ? { x: o.x + 88, y: o.y + 8 } : { x: o.x, y: o.y };
      }
    }
  }

  advanceGuard(g, dt) {
    g.time += dt;
    if (g.smile > 0) g.smile -= dt;
    const p = this.player;
    if (g.mode === 'chase') {
      move(g, p, 325 * dt);
      if (distance(g, p) < 34 && g.time > 1.3) this.phase = 'caught';
      return;
    }
    if (g.mode === 'frisk') {
      // A fresh squeak at every pat keeps the guard occupied until the tag is lifted.
      if (this.items[g.heard.source].sound === g.heard.sound) {
        const lines = ['Hold it, ankle!', 'No pockets?', 'Solid alibi.', 'Other foot!'];
        if (!(g.smile > 0)) g.reaction = lines[Math.floor(g.time / 2) % lines.length];
        return;
      }
      g.mode = 'patrol';
    }
    if (g.mode === 'doze') {
      if (g.time < (this.index === 2 ? 3 : 5.5)) {
        if (g.time > 1.2) g.reaction = 'Zzz…';
        return;
      }
      g.mode = 'patrol';
    }
    if (g.mode === 'decoy' && this.items[g.heard.source].sound === g.heard.sound) {
      move(g, g.target, 265 * dt);
      if (distance(g, g.target) < 1) {
        g.mode = 'frisk';
        g.face = -1;
        g.time = 0;
        g.reaction = 'Hold it, ankle!';
        this.frisked.add(g.name);
        this.ring(this.items[g.heard.source], g.heard.sound, 'Pat pat!');
      }
      return;
    }
    if (g.mode === 'decoy') g.mode = 'patrol';
    if (g.mode === 'investigate' && g.time > 4) g.mode = 'patrol';
    if (g.mode === 'patrol') {
      g.heard = null;
      g.reaction = '';
      g.target = { x: g.lane, y: g.direction > 0 ? 518 : 229 };
      if (distance(g, g.target) < 2) g.direction *= -1;
    }
    const angle = Math.atan2(g.target.y - g.y, g.target.x - g.x);
    g.angle = angle;
    move(g, g.target, dt * (g.mode === 'patrol' ? 81 + this.index * 12 : 214));
    const bearing = Math.atan2(p.y - g.y, p.x - g.x);
    const lit = distance(g, p) < sight.length && Math.cos(bearing - angle) > Math.cos(sight.angle);
    g.exposure = clamp(g.exposure + (lit ? dt : -dt * 2), 0, 1);
    if (distance(g, p) < 43 || g.exposure > 0.54) {
      this.alarm(g.heard?.sound ?? 'Spotted', g.heard?.source ?? 'beam', p, g);
    }
  }

  advance(dt, dx = 0, dy = 0) {
    if (this.phase === 'won' || this.phase === 'caught') return;
    if (this.phase === 'alert') {
      this.lockdown -= dt;
      if (this.lockdown <= 0) this.phase = 'caught';
      else for (const g of this.guards) this.advanceGuard(g, dt);
      return;
    }
    this.time += dt;
    this.reachTime = Math.max(0, this.reachTime - dt);
    this.hum -= dt;
    if (this.hum <= 0) {
      const gem = this.items.diamond;
      if (gem.sound === 'Name-Hum') this.ring(gem, gem.sound, this.alias + '…');
      this.hum = 3;
    }
    const p = this.player;
    const start = { x: p.x, y: p.y };
    const speed = 247;
    if (dx || dy) {
      this.cancel();
      const k = dt * speed / Math.hypot(dx, dy);
      // The step is already speed-limited. Truncating its projection can leave it inside a rim.
      move(p, outside(floor(p.x + k * dx, p.y + k * dy), this.objects, p));
    } else if (this.path.length) {
      move(p, this.path[0], dt * speed);
      if (distance(p, this.path[0]) < 0.01) this.path.shift();
    }
    const traveled = distance(start, p);
    p.moving = traveled > 0.01;
    if (p.moving) {
      this.step -= traveled;
      if (this.step <= 0 && p.sound) {
        this.noisySteps++;
        this.sound(p, p.sound);
        this.step = 51;
      }
      if (this.items.alarm && (start.x < laser) !== (p.x < laser)) {
        const sound = this.items.alarm.sound || 'Wail';
        if (sound === 'Purr') this.purred = true;
        this.sound({ id: 'alarm', x: laser, y: p.y }, sound);
      }
    }
    if (this.phase !== 'playing') return;
    if (this.carrying && distance(p, exit) < 60) {
      this.phase = 'won';
      return;
    }
    if (this.destination && (!this.path.length ||
      (this.destination.goal === this.destination.object && distance(this.destination.object, p) < 77))) {
      this.interact(this.destination.object, this.destination.tag);
    }
    for (const g of this.guards) {
      if (this.phase !== 'playing') break;
      this.advanceGuard(g, dt);
    }
  }
}
