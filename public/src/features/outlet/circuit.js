export const tick = 1 / 120;
export const width = 1000;
export const height = 500;
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// Each orbit is [parent index, radius, initial phase, radians per second].
export const circuits = [
  {
    name: 'First light', length: 1160,
    worlds: [['earth',118,318,99], ['ember',388,147,77], ['honey',675,342,86], ['aqua',886,138,73]],
    orbits: [[2,133,.15,-.67]],
  },
  {
    name: 'Double shift', length: 1400,
    worlds: [['earth',118,166,94], ['aqua',345,364,73], ['iris',523,138,80],
      ['ember',822,351,83], ['honey',885,114,68]],
    orbits: [[1,118,.8,.98], [2,125,3.3,-.81]],
  },
  {
    name: 'Binary tide', length: 1280,
    worlds: [['earth',127,314,96], ['honey',395,142,77], ['pearl',545,377,66],
      ['ember',725,130,71], ['iris',891,339,73]],
    orbits: [[1,126,-.5,.81], [1,126,2.64,.81], [3,116,2.1,-1.1]],
  },
  {
    name: 'Live wires', length: 1375,
    worlds: [['earth',115,245,85], ['iris',337,104,60], ['ember',325,365,68],
      ['aqua',574,245,81], ['honey',818,130,72], ['pearl',877,375,66]],
    orbits: [[2,116,2,-.91], [3,132,-1,1.08], [4,116,.97,-1.22]],
  },
  {
    name: 'The last watt', length: 1640,
    worlds: [['earth',481,245,85], ['aqua',132,361,73], ['honey',231,105,65],
      ['iris',545,397,58], ['pearl',816,105,63], ['ember',887,346,75]],
    orbits: [[1,118,.21,1.24], [3,93,2.8,-1.2], [4,99,1.38,.85], [5,104,-1.7,-1.05]],
  },
];

function projectOutside(point, moon) {
  const d = distance(point, moon);
  if (d >= moon.r + 6) return false;
  const k = (moon.r + 6) / (d || 1);
  point.x = moon.x + (d ? (point.x - moon.x) * k : moon.r + 6);
  point.y = moon.y + (point.y - moon.y) * k;
  return true;
}

// Verlet integration with fixed ends and unilateral (stretch, not compression)
// constraints. Contacts displace individual links; a moon can carry a loop
// even after the straight line from the plug to the last outlet is clear.
class Lead {
  constructor(a, b) {
    this.nodes = Array.from({ length: 37 }, (_, i) => {
      const x = a.x + (b.x - a.x) * i / 36;
      const y = a.y + (b.y - a.y) * i / 36;
      return { x, y, px: x, py: y };
    });
  }

  update(a, b, moons, slack) {
    const nodes = this.nodes;
    const last = nodes.length - 1;
    const d = distance(a, b);
    const link = Math.max(1, (d + slack) / last);
    const bow = Math.min(d * .18, Math.sqrt(d * slack) * .57);
    const nx = -(b.y - a.y) / (d || 1);
    const ny = (b.x - a.x) / (d || 1);
    nodes[0].x = a.x;
    nodes[0].y = a.y;
    nodes[last].x = b.x;
    nodes[last].y = b.y;
    for (let i = 1; i < last; ++i) {
      const p = nodes[i];
      const t = i / last;
      const wave = Math.sin(t * Math.PI) * bow;
      const x = a.x + (b.x - a.x) * t + wave * nx;
      const y = a.y + (b.y - a.y) * t + wave * ny;
      const vx = (p.x - p.px) * .92 + (x - p.x) * .028;
      const vy = (p.y - p.py) * .92 + (y - p.y) * .028;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy;
    }
    let caught = null;
    for (let pass = 0; pass < 5; ++pass) {
      for (let i = 1; i <= last; ++i) {
        const l = nodes[i - 1], r = nodes[i];
        const dx = r.x - l.x, dy = r.y - l.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len <= link) continue;
        const s = (1 - link / len) * (i === 1 || i === last ? 1 : .5);
        if (i !== 1) { l.x += dx * s; l.y += dy * s; }
        if (i !== last) { r.x -= dx * s; r.y -= dy * s; }
      }
      for (const moon of moons) {
        for (let i = 1; i < last; ++i) {
          if (projectOutside(nodes[i], moon)) caught = moon;
        }
      }
    }
    this.length = 0;
    for (let i = 1; i <= last; ++i) this.length += distance(nodes[i - 1], nodes[i]);
    return caught;
  }
}

export class Circuit {
  constructor(index = 0) {
    this.index = index;
    const plan = circuits[index];
    this.worlds = plan.worlds.map(([art, x, y, r]) => ({ art, x, y, r }));
    this.moons = plan.orbits.map(([parent, orbit, angle, speed]) => ({
      parent: this.worlds[parent], orbit, angle, speed, r: 22,
    }));
    this.limit = plan.length;
    this.route = [this.worlds[0]];
    this.time = 0;
    this.started = false;
    this.tension = 0;
    this.phase = 'live';
    this.events = [];
    this.pull = { x: 0, y: 0 };
    this.orbit();
    this.park();
  }

  get anchor() { return this.route.at(-1); }
  get connected() { return this.route.length - 1; }
  get left() { return this.limit - this.used - this.paid; }
  get home() { return this.worlds[0]; }
  get source() {
    return { x: this.home.x + this.pull.x, y: this.home.y + this.pull.y };
  }

  orbit() {
    for (const m of this.moons) {
      const phase = m.angle + this.time * m.speed;
      m.x = m.parent.x + m.orbit * Math.cos(phase);
      m.y = m.parent.y + m.orbit * Math.sin(phase);
    }
  }

  // Docked spans are clamped below the orbital plane. Only the free,
  // unretracted end can wind around a moon.
  park() {
    this.parked = true;
    this.target = null;
    this.returning = false;
    this.snag = null;
    this.strain = '';
    this.used = 0;
    this.paid = 0;
    for (let i = 1; i < this.route.length; ++i) {
      this.used += distance(this.route[i - 1], this.route[i]);
    }
    const a = this.anchor;
    const free = this.worlds.filter(w => !this.route.includes(w));
    const next = free.sort((l, r) => distance(a, l) - distance(a, r))[0];
    if (!next) {
      this.tension = 0;
      this.phase = 'won';
      this.events.push('won');
      return;
    }
    const angle = Math.atan2(next.y - a.y, next.x - a.x);
    const reach = Math.min(a.r + 66, distance(a, next) * .53);
    this.plug = { x: a.x + reach * Math.cos(angle), y: a.y + reach * Math.sin(angle) };
    this.lead = new Lead(a, this.plug);
    this.spool = reach;
    this.lead.update(a, this.plug, [], 24);
  }

  aim(point, fast = false) {
    const socket = this.worlds.find(w => !this.route.includes(w) && distance(w, point) <= w.r);
    this.steer(point, fast, socket);
  }

  steer(point, fast = false, socket = null) {
    if (this.phase !== 'live' || this.returning) return;
    this.started = true;
    this.parked = false;
    this.target = socket || { x: clamp(point.x, 15, width - 15), y: clamp(point.y, 15, height - 15) };
    this.fast = fast;
  }

  tug(offset) {
    if (this.phase !== 'live') return;
    const travel = this.home.r * .53;
    const d = Math.hypot(offset.x, offset.y);
    if (d <= travel) {
      this.pull = offset;
    } else {
      this.pull = { x: offset.x * travel / d, y: offset.y * travel / d };
      this.blackout('pulled');
    }
  }

  blackout(reason) {
    this.phase = 'dark';
    this.reason = reason;
    this.events.push('dark');
  }

  reel() {
    if (this.phase !== 'live' || this.returning || (this.parked && !this.connected)) return;
    if (this.parked) {
      const removed = this.route.pop();
      this.used -= distance(removed, this.anchor);
      this.plug = { x: removed.x, y: removed.y };
      this.lead = new Lead(this.anchor, this.plug);
    }
    this.parked = false;
    this.returning = true;
    this.snag = null;
    this.strain = '';
    this.target = this.anchor;
    this.events.push('reel');
  }

  step(keys) {
    if (this.phase !== 'live') return;
    if (this.started) this.time += tick;
    this.orbit();
    const a = this.anchor, b = this.plug;
    if (keys && (keys.x || keys.y) && !this.returning) {
      const rate = 360 * tick / Math.hypot(keys.x, keys.y);
      this.steer({ x: b.x + keys.x * rate, y: b.y + keys.y * rate });
    }
    if (this.parked) {
      this.lead.update(a, b, [], 22);
      this.tension = Math.max(0, this.tension - tick);
      return;
    }
    if (this.target) {
      const speed = this.returning ? 1350 : this.fast ? 1160 : 430;
      const t = Math.min(1, speed * tick / (distance(b, this.target) || 1));
      b.x += (this.target.x - b.x) * t;
      b.y += (this.target.y - b.y) * t;
    }
    if (this.returning) {
      this.lead.update(a, b, [], 4);
      this.paid = distance(a, b);
      this.tension = Math.max(0, this.tension - 2 * tick);
      if (this.paid < 18) this.park();
      return;
    }

    let blocked = null;
    for (const m of this.moons) {
      if (projectOutside(b, m)) blocked = m;
    }
    const d = distance(a, b);
    const slack = clamp((this.limit - this.used - d) * .18, 0, 16);
    const caught = this.lead.update(a, b, this.moons, slack) || blocked;
    if (caught && !this.snag) this.events.push('snag');
    this.snag = caught;
    this.paid = Math.max(d, this.lead.length - slack);
    // A finite-speed drum pays out cord. A long swipe can outpace it even
    // when there is enough cable on the drum for a slower approach.
    this.spool = Math.min(this.paid + 40, this.spool + 455 * tick);
    const surge = Math.max(0, this.paid - this.spool - 100);
    const socket = this.worlds.find(w => !this.route.includes(w) &&
      distance(b, w) < w.r * .55 && distance(this.target, w) <= w.r);
    const short = socket && distance(a, socket) + this.used > this.limit;
    this.strain = (short || this.left < -1) ? 'short' : caught ? 'moon' : surge > 0 ? 'fast' : '';
    const rate = this.strain === 'short' ? .65 + Math.max(0, -this.left) * .002 :
      this.strain === 'moon' ? .39 + Math.max(0, this.paid - d) * .003 :
      this.strain === 'fast' ? surge * .009 : -.86;
    const old = this.tension;
    this.tension = clamp(old + rate * tick, 0, 1);
    if (this.tension >= 1) {
      this.blackout(this.strain);
    } else if (socket && !this.strain) {
      this.route.push(socket);
      this.events.push('dock');
      this.park();
    } else if (old < .55 && this.tension >= .55) {
      this.events.push('warning');
    }
  }
}
