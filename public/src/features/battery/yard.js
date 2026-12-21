// Metres, with the origin on the left deck and positive Y up.
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
export const rigs = {
  devin:   { name: 'Devin',   width: 1.12, height: 1.4,  folded: .72,  socket: [.722, .514], speed: 4.2, foot: .27 },
  loader:  { name: 'Loader',  width: 1.96, height: 1.96, folded: 1.24, socket: [.379, .468], speed: 2.7, foot: .93 },
  crawler: { name: 'Crawler', width: 2.56, height: 1.42, folded: .77,  socket: [.314, .632], speed: 2.9, foot: .98 },
  shield:  { name: 'Bulwark', width: 2.04, height: 2.34, folded: 1.86, socket: [.833, .468], speed: 2.4, foot: .9 },
};

function slab(left, right, top = 0) { return { left, right, top }; }

export const bays = [
  {
    name: 'High step', sky: 'breaking', exit: 11.45, wall: 8.4,
    decks: [slab(-5, 2.5, .72), slab(2.5, 8.4), slab(8.4, 18, 2.54)],
    bots: { devin: 1.25, loader: 4.05 },
  },
  {
    name: 'Spillway', sky: 'breaking', exit: 14.6,
    decks: [slab(-5, 7.15), slab(12.3, 21)],
    bots: { devin: 1.25, crawler: 4.05 },
  },
  {
    name: 'Hot cut', sky: 'kiln', exit: 12.4, beam: 7.55,
    decks: [slab(-5, 10.25), slab(10.25, 18, .94)],
    bots: { devin: 1.25, shield: 4.3 },
  },
  {
    name: 'The relay', sky: 'kiln', exit: 18.6, beam: 14,
    decks: [slab(-5, 6.5), slab(11.65, 16.15), slab(16.15, 24, .94)],
    bots: { devin: 1.25, crawler: 3.8, shield: 12.74 },
  },
  {
    name: 'Catch yourself', sky: 'ferry', exit: 12.65, spring: 4.95,
    decks: [slab(-5, 5.95), slab(11.5, 19)],
    bots: { devin: 1.25 },
  },
];

export const TRUSS = 6.05;
export const NOZZLE = 3.84;
const GRAVITY = 22, REACH = 7.9;
const CATCH_TIME = 1.32, LAUNCH_DELAY = .15, LAND_TIME = 1.21;
const MAGNET = .72;

function hullRadius(bot) {
  return rigs[bot.kind].width * .45;
}

export function bodyHeight(bot) {
  const { height, folded } = rigs[bot.kind];
  return folded + (height - folded) * bot.power;
}

export function socket(bot) {
  const { width, socket: [u, v] } = rigs[bot.kind];
  return { x: bot.x + (u - .5) * width * bot.facing, y: bot.y + bodyHeight(bot) * (1 - v) };
}

function arc(start, end, duration) {
  return {
    start: { x: start.x, y: start.y }, end, duration,
    vx: (end.x - start.x) / duration,
    vy: (end.y - start.y) / duration + GRAVITY * duration / 2,
  };
}

export function point(path, t) {
  return {
    x: path.start.x + path.vx * t,
    y: path.start.y + (path.vy - GRAVITY * t / 2) * t,
  };
}

export class Yard {
  constructor() {
    this.time = this.throws = this.retries = 0;
    this.load(0);
  }

  load(index) {
    this.index = index;
    this.bay = bays[index];
    this.age = this.jumpBuffer = this.charge = 0;
    this.result = this.flight = this.reason = null;
    this.latched = false;
    this.events = [];
    this.bots = Object.entries(this.bay.bots).map(([kind, x]) => ({
      kind, x, y: this.floor(x), vx: 0, vy: 0, grounded: true, blocked: false,
      power: kind === 'devin' ? 1 : .74, spent: false, stride: 0, sinceGround: 0,
      facing: kind === 'devin' ? 1 : -1, bridge: 0,
    }));
    this.actor = this.devin = this.bots[0];
    this.crawler = this.bots.find(b => b.kind === 'crawler');
    this.loader = this.bots.find(b => b.kind === 'loader');
    this.shield = this.bots.find(b => b.kind === 'shield');
  }

  retry() {
    this.retries++;
    this.load(this.index);
  }

  floor(x) {
    return this.bay.decks.find(d => x >= d.left && x < d.right)?.top ?? -Infinity;
  }

  docked(bot) {
    if (bot.kind === 'loader') return this.bay.wall - bot.x <= 1.85;
    if (bot.kind === 'crawler') return bot.x + TRUSS >= this.bay.decks[1].left;
    if (bot.kind === 'shield') {
      // Leave a full footprint for Devin to drop off the truss before the low roof.
      const clearsBridge = !this.crawler ||
        bot.x - hullRadius(bot) >= this.crawler.x + TRUSS + 2 * rigs.devin.foot;
      return clearsBridge && Math.abs(bot.x - this.bay.beam) <= .87;
    }
    return false;
  }

  get covered() {
    return this.shield && this.docked(this.shield);
  }

  get beamBottom() {
    if (!this.covered) return 0;
    return this.shield.y + bodyHeight(this.shield);
  }

  get receiver() {
    return socket({ ...this.devin, x: this.bay.exit, y: 0, power: 0, facing: 1 });
  }

  get targets() {
    if (!this.actor) return [];
    return this.bots.filter(b => b !== this.actor && Math.abs(b.x - this.actor.x) <= REACH);
  }

  // Prioritize the way back out of a heavy rig. Other bays stay aimable.
  get suggested() {
    const targets = this.targets;
    if (!this.actor) return null;
    if (this.actor !== this.devin) return targets.includes(this.devin) ? this.devin : targets[0];
    return targets.find(b => !this.docked(b) && (b !== this.shield || this.bay.beam - this.devin.x <= REACH));
  }

  plan(target, aim) {
    if (!this.actor || this.result) return null;
    const start = socket(this.actor);
    if (this.latched) {
      const goal = this.receiver;
      const dx = aim ? clamp(aim.x - goal.x, -2.2, 2.2) : this.charge;
      const locked = Math.abs(dx) <= MAGNET;
      const end = { x: goal.x + (locked ? 0 : dx), y: goal.y };
      return { ...arc(start, end, CATCH_TIME), self: true, locked };
    }
    if (aim) {
      target = this.targets.filter(b => {
        const rig = rigs[b.kind];
        return Math.abs(aim.x - b.x) <= rig.width / 2 + .38 &&
          aim.y >= b.y - .48 && aim.y <= b.y + bodyHeight(b) + .57;
      }).sort((a, b) => Math.abs(a.x - aim.x) - Math.abs(b.x - aim.x))[0];
    }
    if (!this.targets.includes(target)) target = null;
    if (!target && !aim) return null;
    const end = target ? socket(target) : {
      x: clamp(aim.x, start.x - REACH, start.x + REACH),
      y: clamp(aim.y, 0, start.y + 3),
    };
    const duration = .57 + .071 * Math.abs(start.x - end.x);
    return { ...arc(start, end, duration), target, locked: !!target };
  }

  jump() {
    if (this.actor === this.devin && !this.latched && !this.result) this.jumpBuffer = .16;
  }

  eject(path) {
    if (!path || !this.actor?.grounded || this.result) return false;
    const from = this.actor;
    from.vx = 0;
    from.spent = true;
    this.flight = { ...path, ...path.start, from, t: 0 };
    if (path.self) this.flight.body = arc(from, { x: this.bay.exit, y: 0 }, LAND_TIME - LAUNCH_DELAY);
    this.actor = null;
    this.jumpBuffer = 0;
    this.throws++;
    this.emit('eject', path.start);
    return true;
  }

  emit(type, p) {
    this.events.push({ type, x: p.x, y: p.y });
  }

  lose(reason, p) {
    this.result = 'lost';
    this.reason = reason;
    this.emit('lost', p);
  }

  catch(bot) {
    const { self } = this.flight;
    this.actor = bot;
    this.flight = null;
    this.latched = false;
    this.emit('catch', socket(bot));
    if (self) {
      this.result = 'won';
      this.emit('win', bot);
    }
  }

  advanceFlight(dt) {
    const f = this.flight;
    const prev = f.t;
    f.t += dt;
    Object.assign(f, point(f, f.t));
    if (f.self) {
      const b = f.from;
      if (prev < LAUNCH_DELAY && f.t >= LAUNCH_DELAY) this.emit('launch', b);
      if (f.t >= LAUNCH_DELAY) {
        Object.assign(b, point(f.body, Math.min(f.t, LAND_TIME) - LAUNCH_DELAY));
        b.grounded = f.t >= LAND_TIME;
        if (prev < LAND_TIME && b.grounded) this.emit('land', b);
      }
    }
    if (this.inArc(f.x, f.y, f.y + .13)) {
      this.lose('The cutter fried the cell. Block the beam before throwing across it.', f);
      return;
    }
    for (const b of this.bots) {
      if (b === f.from && !(f.self && f.t >= LAND_TIME)) continue;
      const bay = socket(b);
      if (Math.hypot(bay.x - f.x, bay.y - f.y) < .23) {
        this.catch(b);
        return;
      }
    }
    if (f.y < this.floor(f.x) || f.y < -1.6) {
      this.lose(f.self ? 'The cell missed your empty shell. Release when the arc turns cyan.'
        : 'The cell hit the deck. Aim for a marked battery bay.', f);
    }
  }

  inArc(x, bottom, top) {
    return Math.abs(x - this.bay.beam) < .15 && bottom < NOZZLE && top > this.beamBottom;
  }

  solids(bot) {
    const surfaces = [...this.bay.decks];
    for (const b of this.bots) {
      if (b === bot || !b.grounded) continue;
      const radius = hullRadius(b);
      const right = b.x + Math.max(radius, b.bridge * TRUSS);
      const top = b.y + bodyHeight(b);
      // The bulwark's roof is solid but the open space below is a tunnel.
      if (b.kind === 'shield' && bot.y + rigs[bot.kind].height < top - .14) continue;
      surfaces.push(slab(b.x - radius, right, top));
    }
    return surfaces;
  }

  move(bot, direction, dt) {
    const rig = rigs[bot.kind];
    const active = bot === this.actor;
    const surfaces = this.solids(bot);
    const foot = rig.foot;
    const wasDocked = this.docked(bot);
    if (active && bot === this.devin && this.jumpBuffer > 0 && bot.sinceGround < .105 && !this.latched) {
      this.jumpBuffer = 0;
      bot.vy = 8.45;
      bot.grounded = false;
      bot.sinceGround = 1;
      this.emit('jump', bot);
    }
    if (active) {
      if (direction) bot.facing = direction;
      const accel = dt * (bot.grounded ? 32 : 19);
      bot.vx += clamp(direction * rig.speed - bot.vx, -accel, accel);
    }
    let x = bot.x + bot.vx * dt;
    let limit = this.bay.exit + .45;
    if (bot.kind === 'crawler') limit = this.bay.decks[0].right - .2;
    if (bot.kind === 'shield') limit = this.bay.beam;
    x = clamp(x, .14 + foot, limit);
    for (const { left, right, top } of surfaces) {
      if (bot.y >= top - .001) continue;
      if (bot.x + foot <= left + .001) x = Math.min(x, left - foot);
      if (bot.x - foot >= right - .001) x = Math.max(x, right + foot);
    }
    bot.blocked = active && direction !== 0 && Math.abs(x - bot.x) < .00001;
    if (bot.blocked) bot.vx = 0;
    bot.stride += Math.abs(x - bot.x);
    bot.x = x;
    // Brace with the armored back toward the cutter and eject from under cover.
    if (bot === this.shield && this.covered) bot.facing = -1;
    bot.vy -= GRAVITY * dt;
    const y = bot.y + bot.vy * dt;
    let support = -Infinity;
    for (const s of surfaces) {
      if (s.left < x + foot - .001 && s.right > x - foot + .001 && bot.y >= s.top - .001) {
        support = Math.max(support, s.top);
      }
    }
    if (y <= support) {
      if (!bot.grounded && bot.vy < -4) this.emit('land', bot);
      bot.vy = 0;
      bot.y = support;
      bot.grounded = true;
      bot.sinceGround = 0;
    } else {
      bot.y = y;
      bot.grounded = false;
      bot.sinceGround += dt;
    }
    if (!active) {
      if (bot === this.devin && bot.y < -1.85) {
        this.lose('Devin fell when the bridge retracted. Leave the Crawler in place and aim for the Bulwark.', bot);
      }
      return;
    }
    if (!wasDocked && this.docked(bot)) this.emit('dock', bot);
    if (bot.y < -1.85) {
      this.lose(this.bay.spring ? 'Let the spring launch your shell. Walk onto the striped pad.'
        : 'You fell into the sump. Extend the crawler across the gap first.', bot);
    } else if (bot !== this.shield && this.inArc(x, bot.y, bot.y + rig.height)) {
      this.lose('The cutter hit you. Park the Bulwark in the beam and walk under its roof.', bot);
    } else if (this.bay.spring && bot.grounded && x >= this.bay.spring && !this.latched) {
      this.latched = true;
      this.charge = -2.15;
      bot.x = this.bay.spring;
      bot.vx = 0;
      this.emit('dock', bot);
    } else if (bot === this.devin && !this.bay.spring && x >= this.bay.exit && bot.grounded) {
      this.result = 'clear';
      this.emit('clear', bot);
    }
  }

  advance(seconds, direction = 0) {
    while (seconds > 0) {
      const dt = Math.min(seconds, 1 / 120);
      seconds -= dt;
      if (this.result) {
        if (this.result === 'won') this.devin.power = Math.min(1, this.devin.power + (seconds + dt) * 4);
        break;
      }
      this.time += dt;
      this.age += dt;
      for (const bot of this.bots) {
        const active = bot === this.actor;
        const power = bot.power;
        if (active || bot.spent) bot.power = clamp(power + dt * (active ? 4 : -5), 0, 1);
        if (power && !bot.power) this.emit('collapse', bot);
        if (bot === this.crawler) {
          const extend = !active && this.docked(bot);
          const prev = bot.bridge;
          bot.bridge = clamp(prev + dt * (extend ? 1.6 : -4), 0, 1);
          if (prev < 1 && bot.bridge === 1) this.emit('brace', bot);
        }
        if (this.flight?.self || this.latched) continue;
        this.move(bot, active ? direction : 0, dt);
      }
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (this.flight && !this.result) this.advanceFlight(dt);
    }
    return this.events.splice(0);
  }
}
