export const capacity = 5;
export const surf = .17;
export const bindTime = 16;
export const warningTime = 3;
export const fallTime = .65;
export const flags = ['Coral', 'Gold', 'Blue'];
export const siteX = site => .215 + site * .048;
export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const today = () => new Date().toISOString().slice(0, 10);

// Only the forecast depends on the seed. Particle counts and frame rate never advance it.
export function forecast(seed) {
  let state = 7;
  for (const c of seed) state = (Math.imul(state, 31) + c.charCodeAt(0)) >>> 0;
  function roll() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  // Spread adjacent calendar seeds before choosing the first direction.
  for (let i = 0; i < 4; i++) roll();
  let start = 5.9 + roll();
  let direction = roll() < .5 ? -1 : 1;
  return Array.from({ length: 5 }, (_, i) => {
    const power = .57 + i * .07 + .15 * roll();
    const end = start + 2.4 + roll() * .7;
    const gust = { start, end, direction, power };
    start = end + 4.6 + 1.9 * roll();
    if (roll() < .68 || i === 2) direction *= -1;
    return gust;
  });
}

function tower(site, flag = -1) {
  const life = flag < 0 ? 7 : 13 + flag * 2;
  return { site, x: siteX(site), flag, life, max: life, wet: false, fall: null };
}

export function closest(towers, x, range) {
  let result = null;
  for (const t of towers) {
    const gap = Math.abs(x - t.x);
    if (!t.fall && gap < range) {
      range = gap;
      result = t;
    }
  }
  return result;
}

export class Beach {
  constructor(seed = today(), cue = () => {}) {
    this.seed = seed;
    this.cue = cue;
    this.gusts = forecast(seed);
    this.time = this.passed = this.wind = this.cooldown = 0;
    this.spent = this.saved = this.refills = 0;
    this.ordered = 3;
    this.towers = [2, 8, 13].map((site, i) => tower(site, i));
    this.cloud = { x: siteX(5), vx: 0, height: .48, water: capacity };
    this.child = { x: .7, face: -1, job: null, pat: 0 };
    this.shade = this.fill = 0;
    this.site = this.destination = this.result = null;
    this.drops = [];
    this.impacts = [];
  }

  get next() { return this.gusts[this.passed]; }
  get offshore() { return this.cloud.x <= surf; }
  get target() {
    if (this.offshore) return null;
    const { x } = this.cloud;
    const { job } = this.child;
    const built = closest(this.towers, x, .037);
    if (job && Math.abs(job.x - x) < .03 && (!built || Math.abs(job.x - x) < Math.abs(built.x - x))) {
      return job;
    }
    return built;
  }

  steer(x, rain = false) {
    this.destination = { x: clamp(x, .065, .95), rain };
  }

  rain() {
    if (this.cooldown > 0 || this.result) return;
    if (!this.cloud.water) {
      this.cue('empty');
      return;
    }
    const { x, height } = this.cloud;
    const target = this.target;
    this.cloud.water--;
    this.spent++;
    this.cooldown = .32;
    this.drops.push({ x, height, target, age: 0, duration: .23 + height * .32 });
    this.cue('rain', target);
  }

  step(seconds, direction = 0, down = false) {
    // Bound integration steps so a long frame can't skip a landing or a collision.
    while (seconds > 0 && !this.result) {
      const dt = Math.min(seconds, 1 / 90);
      this.tick(dt, direction, down);
      seconds -= dt;
    }
  }

  tick(dt, direction, down) {
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const gust = this.next;
    if (gust) {
      const t = this.time - gust.start;
      if (t >= -warningTime && t - dt < -warningTime) this.cue('warning', gust);
      if (t >= 0 && t - dt < 0) this.cue('gust', gust);
      const envelope = Math.sin(Math.PI * clamp(t / (gust.end - gust.start)));
      this.wind = gust.direction * (.022 + gust.power * envelope);
      if (this.time >= gust.end) {
        this.wind = 0;
        this.passed++;
      }
    }
    this.move(dt, direction, down);
    if (gust) this.build(dt);
    this.landRain(dt);
    this.collide(dt);
    for (const t of [...this.towers]) {
      if (t.fall) {
        t.fall.age += dt;
        if (t.fall.age >= fallTime) this.crumble(t);
        if (this.result) return;
      } else if (gust) {
        t.life -= dt * (1 + Math.abs(this.wind) * 1.5);
        if (t.life <= 0) this.topple(t, gust.direction);
      }
    }
    // A fall started during the last gust must finish, including any chain.
    if (!this.next && !this.impacts.length && !this.towers.some(t => t.fall)) {
      this.result = { won: true };
      this.cue('win');
    }
  }

  move(dt, direction, down) {
    const c = this.cloud;
    const light = 1 - c.water / capacity;
    if (direction) this.destination = null;
    const aim = this.destination;
    const steer = aim ? clamp((aim.x - c.x) * 24, -1, 1) : direction;
    const drift = this.wind * (.05 + light * .19) * (.65 + c.height * .6);
    const speed = steer * (down ? .34 : .49) + drift;
    c.vx += (speed - c.vx) * (1 - Math.exp(-dt * (steer ? 19 : 27)));
    c.x = clamp(c.x + c.vx * dt, .065, .95);
    if (aim && Math.abs(aim.x - c.x) < .022 && Math.abs(c.vx) < .2) {
      const ready = aim.rain ? !this.cooldown : aim.x > surf || c.water === capacity;
      if (ready) {
        this.destination = null;
        c.vx = 0;
        if (aim.rain) this.rain();
      }
    }
    const dip = down || (this.offshore && c.water < capacity && !direction && !this.destination?.rain);
    const altitude = dip ? 0 : .48 + .52 * light;
    const sink = 1.35 - .8 * light;
    c.height += clamp(altitude - c.height, -dt * sink, dt * .97);
    if (this.offshore && c.height < .18 && c.water < capacity) {
      this.fill += dt / .32;
      if (this.fill >= 1) {
        this.fill = 0;
        c.water++;
        if (c.water === capacity) this.refills++;
        this.cue('refill');
      }
    } else {
      this.fill = 0;
    }
  }

  build(dt) {
    const { cloud, child } = this;
    if (child.job) {
      const end = child.job.x - child.face * .048;
      const dx = end - child.x;
      if (Math.abs(dx) > .002) {
        child.x += clamp(dx, -dt * .53, dt * .53);
      } else {
        if (!child.pat) this.cue('pat', child.job);
        child.pat += dt / .74;
        if (child.pat >= 1) {
          this.towers.push(child.job);
          this.cue('built', child.job);
          child.pat = 0;
          child.job = null;
        }
      }
      return;
    }
    const site = clamp(Math.round((cloud.x - siteX(0)) / .048), 0, 15);
    if (this.offshore || Math.abs(cloud.vx) > .056 || this.target ||
        this.towers.some(t => t.site === site) || site !== this.site) {
      this.site = site;
      this.shade = 0;
      return;
    }
    this.shade += dt / .95;
    if (this.shade >= 1) {
      this.shade = 0;
      child.job = tower(site);
      this.ordered++;
      child.face = child.job.x > child.x ? 1 : -1;
      const gain = cloud.water < capacity;
      if (gain) cloud.water++;
      this.cue(gain ? 'condense' : 'order', child.job);
    }
  }

  landRain(dt) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.age += dt;
      if (drop.age < drop.duration) continue;
      this.drops.splice(i, 1);
      const t = drop.target;
      if (!t || t.fall) {
        this.cue('miss', drop);
        continue;
      }
      if (!t.wet) this.saved++;
      t.wet = true;
      t.life = t.max = bindTime;
      this.cue('bind', t);
    }
  }

  topple(t, direction, chain = false) {
    const others = this.towers.filter(other => other !== t && !other.fall);
    const neighbor = sign => closest(others.filter(other => (other.x - t.x) * sign > 0), t.x, 1);
    const target = neighbor(direction) || (!chain && neighbor(-direction));
    t.fall = { age: 0, direction: target ? Math.sign(target.x - t.x) : direction, target, chain };
    this.cue('fall', t);
  }

  crumble(t) {
    this.towers.splice(this.towers.indexOf(t), 1);
    this.cue('crumble', t);
    if (t.flag >= 0) {
      this.result = { won: false, flag: flags[t.flag], chain: t.fall.chain };
      this.cue('loss', t);
    } else if (t.fall.target) {
      const target = t.fall.target;
      this.impacts.push({ from: t, target, age: 0, duration: .15 + Math.abs(t.x - target.x) * 2 });
    }
  }

  collide(dt) {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const hit = this.impacts[i];
      hit.age += dt;
      if (hit.age < hit.duration) continue;
      this.impacts.splice(i, 1);
      const t = hit.target;
      if (t.fall) continue;
      if (t.wet && t.life > 4) {
        t.life -= 4;
        this.cue('stop', t);
      } else {
        this.topple(t, hit.from.fall.direction, true);
      }
    }
  }
}
