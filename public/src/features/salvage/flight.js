export const parts = [
  { id: 'toaster', name: 'Runaway toaster', fault: 'Pops itself up', action: 'Pop up', effect: 'Jump higher' },
  { id: 'kettle', name: 'Leaky kettle', fault: 'Vents backwards', action: 'Steam dash', effect: 'Surge forward' },
  { id: 'fan', name: 'Stalled fan', fault: 'Traps a pocket of air', action: 'Hover', effect: 'Glide level for 1s', unlock: 1 },
];

export const laws = [
  { id: 'float', name: 'Iron floats', effect: 'Fall more slowly', color: '#72f4df' },
  { id: 'rubber', name: 'Air is rubber', effect: 'Bounce off the floor', color: '#ffb44b' },
  { id: 'light', name: 'Light pulls', effect: 'Ring attracts metal', color: '#c4acff', unlock: 2 },
];

export const inventions = [
  ['Bread Zeppelin', 'Crumb Hopper', 'Solar Toast'],
  ['Cloud Kettle', 'Skipping Teapot', 'Steam Comet'],
  ['Air Ferry', 'Breeze Spring', 'Moth Machine'],
];

export const sites = [
  {
    title: 'The Scrap Hills', art: 'foundry', start: 422, ring: [872, 300], drums: [],
    story: 'The windmills here were meant to make wind.', restore: 'The mills turn again.', hint: [1, 1, 57],
    ideas: ['Wind in a jar', 'Inside-out sail', 'Clockwork cloud'],
    plans: [[284, 280], [517, 211], [730, 225]],
  },
  {
    title: 'Hourglass Bay', art: 'salt', start: 336, ring: [880, 355],
    story: 'When the tide went out, it took time with it.', restore: 'The tide clocks tick again.', hint: [2, 1, 8],
    ideas: ['Yesterday’s anchor', 'Minute net', 'Tide rewind'],
    drums: [[523, 220, 82]], plans: [[310, 344], [522, 377], [721, 353]],
  },
  {
    title: 'The Hanging Gardens', art: 'garden', start: 436, ring: [872, 210],
    story: 'Their last gardener forgot to anchor the roots.', restore: 'The orchards touch down.', hint: [0, 2, 55],
    ideas: ['Fruit with ballast', 'Root parachute', 'Bee elevator'],
    drums: [[399, 379, 75], [672, 293, 48]], plans: [[283, 291], [489, 154], [710, 125]],
  },
  {
    title: 'The Frozen Line', art: 'viaduct', start: 312, ring: [868, 342],
    story: 'Not one of the ice engines could get up steam.', restore: 'A train leaves the station.', hint: [1, 1, 30],
    ideas: ['Snow boiler', 'Instant tunnel', 'Rail magnet'],
    drums: [[410, 120, 72], [584, 380, 91]], plans: [[293, 255], [494, 236], [744, 239]],
  },
  {
    title: 'Pendulum Works', art: 'dusk', start: 403, ring: [891, 282],
    story: 'The city built a clock that swings the entire factory.', restore: 'The factory holds still.', hint: [1, 2, 57],
    ideas: ['Elastic hour', 'Gravity brake', 'Tick muffler'],
    drums: [[444, 287, 65, 109, 2.5], [700, 395, 62]], plans: [[295, 243], [516, 182], [724, 237]],
  },
  {
    title: 'The Last Observatory', art: 'archive', start: 442, ring: [879, 254, 101, 1.7],
    story: 'The first telescope to lose sight of its own planet.', restore: 'The planet is back on the map.', hint: [2, 2, 54],
    ideas: ['Pocket horizon', 'Star sieve', 'Lens for lost things'],
    drums: [[344, 145, 53], [481, 399, 65], [690, 202, 47, 99, 2.1]],
    plans: [[310, 297], [566, 201], [771, 318]],
  },
];

export const step = 1 / 120;
const sampleSteps = 6;
export const floor = 530;
export const launchX = 107;
export const radius = 21;
export const captureRadius = 49;
export const minAngle = -15;
export const maxAngle = 68;
const speed = 408;

export function ringY(site, time) {
  const [, y, amplitude = 0, rate = 0] = site.ring;
  return y + amplitude * Math.sin(rate * time);
}

export function drumY(drum, time) {
  const [, y, , amplitude = 0, rate = 0] = drum;
  return y + amplitude * Math.sin(rate * time);
}

export class Flight {
  constructor(site, part, law, angle) {
    this.site = site;
    this.part = part;
    this.law = law;
    this.angle = angle;
    this.x = launchX;
    this.y = site.start;
    this.vx = speed * Math.cos(angle * Math.PI / 180);
    this.vy = -speed * Math.sin(angle * Math.PI / 180);
    this.time = 0;
    this.fired = null;
    this.bounces = 0;
    this.plans = 0;
    this.result = null;
  }

  fire() {
    if (this.fired !== null || this.result) return false;
    this.fired = this.time;
    if (this.part === 'toaster') this.vy = Math.min(-80, this.vy - 205);
    if (this.part === 'kettle') {
      this.vx += 233;
      this.vy *= .76;
    }
    if (this.part === 'fan') this.vy = 0;
    return true;
  }

  get hovering() {
    return this.fired !== null && this.part === 'fan' && this.time - this.fired < 1;
  }

  canDeliverNow() {
    if (this.time < .15 || this.result || this.fired !== null) return false;
    const copy = Object.assign(new Flight(this.site, this.part, this.law, this.angle), this);
    copy.fire();
    while (!copy.result) copy.tick();
    return copy.result === 'lit';
  }

  tick() {
    if (this.result) return;
    this.time += step;
    const gateX = this.site.ring[0];
    const gateY = ringY(this.site, this.time);
    const dx = gateX - this.x;
    const dy = gateY - this.y;
    const distance = Math.hypot(dx, dy);
    if (!this.hovering) {
      this.vy += (this.law === 'float' ? 174 : 238) * step;
      if (this.law === 'light' && distance > 0 && distance < 255) {
        const pull = (255 - distance) * 5 * step / distance;
        this.vx += dx * pull;
        this.vy += dy * pull;
      }
    }
    this.x += this.vx * step;
    this.y += this.vy * step;

    for (const [i, [x, y]] of this.site.plans.entries()) {
      if (Math.hypot(x - this.x, y - this.y) < 47) this.plans |= 1 << i;
    }
    if (Math.hypot(gateX - this.x, gateY - this.y) < captureRadius) {
      this.result = this.plans ? 'lit' : 'empty';
      return;
    }
    for (const drum of this.site.drums) {
      const x = this.x - drum[0];
      const y = this.y - drumY(drum, this.time);
      if (x * x + y * y < (drum[2] + radius) ** 2) {
        this.result = 'drum';
        return;
      }
    }
    if (this.y > floor) {
      if (this.law !== 'rubber' || this.bounces >= 2) {
        this.result = 'down';
      } else {
        this.y = 2 * floor - this.y;
        this.vy = -Math.max(292, Math.abs(this.vy) * .97);
        this.bounces++;
      }
    }
    if (this.y < 0) this.result = 'high';
    if (this.x > 1000 || this.time > 7) this.result = 'past';
  }
}

// Yield to input at each signal change, even if a whole window fits between frames.
export function advanceFrame(flight, coast, bank, tick) {
  const hot = !coast && flight.canDeliverNow();
  while (bank >= step && !flight.result) {
    tick();
    bank -= step;
    if (!coast && flight.canDeliverNow() !== hot) return { bank, hot: !hot };
  }
  return { bank, hot };
}

// Forecast with the same clock, moving obstacles and collisions as the real shot.
// Each bright segment is a window where firing would deliver a plan.
export function trace(site, part, law, angle) {
  const flight = new Flight(site, part, law, angle);
  const samples = [];
  while (!flight.result) {
    samples.push({ x: flight.x, y: flight.y, time: flight.time, fire: flight.canDeliverNow() });
    for (let i = 0; i < sampleSteps; i++) flight.tick();
  }
  return { samples, coast: flight.result === 'lit', duration: flight.time };
}

// At launch the meter needs exact tick boundaries, not the spacing of the aim dots.
export function boostWindows({ site, part, law, angle }) {
  const probe = new Flight(site, part, law, angle);
  const windows = [];
  while (!probe.result) {
    if (!probe.canDeliverNow()) {
      probe.tick();
      continue;
    }
    const start = probe.time - step / 2;
    do { probe.tick(); } while (probe.canDeliverNow());
    windows.push({ start, end: probe.time - step / 2 });
  }
  return windows;
}
