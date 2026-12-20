export const moons = [
  { name: 'Nix', surface: 'blue ice cracks', tint: '#a0dfff' },
  { name: 'Ioan', surface: 'a rust-red crater', tint: '#e58249' },
  { name: 'Vesta', surface: 'black lava fields', tint: '#b3513a' },
  { name: 'Oris', surface: 'blue cloud bands', tint: '#70d6eb' },
  { name: 'Sola', surface: 'a golden canyon', tint: '#e9b649' },
  { name: 'Umbra', surface: 'silver impact rays', tint: '#c9c9d4' },
];

export const missions = [
  { name: 'First light', pilot: 'Leila Noor', station: 'Kepler', exits: [12, 24, 36, 48], pods: 1,
    course: [[-.54, .08], [.52, -.25]], reply: 'There you are. I knew someone would see the flare.' },
  { name: 'Twin trails', pilot: 'Ari Moss', station: 'Halley', exits: [9, 20, 33, 46, 57], pods: 2,
    course: [[.55, -.26], [-.53, .43], [-.22, -.54]], reply: 'You followed my pod all the way down. Thanks for the lift.' },
  { name: 'Crossing paths', pilot: 'Jo Bell', station: 'Faraday', exits: [6, 18, 31, 42, 55], pods: 3,
    course: [[-.6, .38], [.1, -.55], [.63, .29]], reply: 'I watched your engines turn the whole valley blue.' },
  { name: 'Long night', pilot: 'Dev Shah', station: 'Lowell', exits: [8, 19, 29, 43, 53], pods: 2,
    course: [[.3, .55], [-.6, -.35], [.64, -.54], [-.37, .55]], reply: 'That was my last good battery. Let’s go home.' },
  { name: 'Orbital drift', pilot: 'Sora Lind', station: 'Brahe', exits: [7, 16, 28, 38, 54], pods: 3,
    course: [[-.42, -.56], [.64, .2], [-.5, .6], [.3, -.38]], reply: 'From the ground it looked like you were chasing a star.' },
  { name: 'Last transmission', pilot: 'Tao Ren', station: 'Meridian', exits: [10, 21, 32, 45, 59], pods: 3,
    course: [[.56, .46], [-.4, -.5], [-.67, .52], [.54, -.28], [-.42, .27]], reply: 'I could hear you on the radio long before I saw you.' },
];

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const podLetter = id => 'ABC'[id];
export const podColors = ['#ffb05b', '#76ecff', '#eea9ff'];

function shuffle(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Distances are light-minutes from the station. All observations refer to the
// same "now"; moving closer receives later light, never changes the events.
export function newSignal(index, random = Math.random) {
  const mission = missions[index];
  const { exits, pods } = mission;
  const launch = index === 0 ? 48 : exits[3 + Math.floor(random() * 2)];
  const landing = index === 0 ? 24 : exits[Math.floor(random() * 3)];
  const pod = Math.floor(random() * pods);
  const past = shuffle(index === 0 ? [0, 1, 3] : [0, 1, 2, 3, 4, 5], random).slice(0, index < 3 ? 3 : 4);
  const tracks = shuffle(past, random).slice(0, pods);
  const shift = 1 + Math.floor(random() * (past.length - 1));
  const present = [...past.slice(shift), ...past.slice(0, shift)];
  return { ...mission, index, launch, landing, travel: launch - landing,
    past, tracks, pod, target: tracks[pod], present };
}

export function lightAt(signal, distance) {
  if (distance === signal.launch) return 'launch';
  if (distance === signal.landing) return 'landing';
  if (distance > signal.launch) return 'station';
  return distance > signal.landing ? 'transit' : 'wreck';
}

export class Rescue {
  constructor(signal) {
    this.signal = signal;
    this.stage = 'search';
    this.view = 'wreck';
    this.distance = 0;
    this.selected = 0;
    this.errors = 0;
    this.wrongExit = false;
    this.visits = new Set();
    this.ruledOut = new Set();
    this.flight = null;
  }

  get goal() {
    return this.stage === 'search' ? this.signal.launch : this.signal.landing;
  }

  jump() {
    const { selected, signal } = this;
    if (this.stage === 'landing') {
      this.stage = this.view = 'chart';
      this.distance = 0;
      return;
    }
    if (this.stage === 'chart') {
      this.distance = signal.landing;
      this.stage = this.view = 'landing';
      return;
    }
    if (!['search', 'track'].includes(this.stage) || !signal.exits.includes(selected)) return;
    this.distance = selected;
    this.selected = 0;
    this.view = lightAt(signal, this.distance);
    this.visits.add(this.distance);
    this.wrongExit = this.distance !== this.goal;
    if (!this.wrongExit) {
      this.stage = this.stage === 'search' ? 'track' : 'landing';
    } else {
      this.errors++;
    }
  }

  choose(moon) {
    if (this.stage !== 'chart' || !this.signal.present.includes(moon) || this.ruledOut.has(moon)) return;
    if (moon !== this.signal.target) {
      this.ruledOut.add(moon);
      this.errors++;
      return;
    }
    this.startFlight();
  }

  startFlight() {
    this.stage = this.view = 'flight';
    this.flight = new Approach(this.signal);
  }

  step(dt, input) {
    if (this.stage !== 'flight') return;
    this.flight.step(dt, input);
    if (this.flight.lost) {
      this.errors++;
      this.stage = 'lost';
    } else if (this.flight.rescued) {
      this.stage = 'rescued';
    }
  }

  get score() {
    if (this.stage !== 'rescued') return 0;
    return 1 + Number(!this.errors) + Number(!this.flight.missed);
  }
}

export class Approach {
  constructor(signal) {
    this.signal = signal;
    this.x = this.y = this.vx = this.vy = 0;
    this.age = this.leg = this.caught = this.missed = this.lock = this.tow = 0;
    this.descent = 0;
    this.flash = 0;
    this.lost = this.rescued = false;
  }

  get towing() { return this.lock >= 1; }
  get final() { return this.caught === this.signal.course.length; }
  get duration() {
    if (this.final) return 14;
    return 4.5 - this.signal.index * .32 + (this.caught === 0 ? 1 : 0);
  }

  get progress() { return clamp(this.leg / this.duration); }

  get beacon() {
    if (this.final) return { x: 0, y: .18 };
    const [x, y] = this.signal.course[this.caught];
    const drift = Math.max(0, this.signal.index - 2) * .044;
    return { x: x + drift * Math.sin(this.age * 1.5), y: y + drift * Math.cos(this.age * 1.9) };
  }

  get tolerance() { return this.signal.index === 0 ? .34 : .28; }

  get aligned() {
    const { x, y } = this.beacon;
    return Math.hypot(this.x - x, this.y - y) <= this.tolerance;
  }

  step(seconds, input) {
    if (this.rescued || this.lost) return;
    // Small substeps keep thruster response and the continuous lock stable
    // even when a slower display crosses a gate between frames.
    while (seconds > 0 && !this.lost && !this.rescued) {
      const dt = Math.min(1 / 120, seconds);
      seconds -= dt;
      this.age += dt;
      this.leg += dt;
      // Missing a beacon sends another pulse, not the camera, back to its start.
      const distance = this.final ? 1 : (this.caught + this.progress) / this.signal.course.length;
      this.descent = Math.max(this.descent, distance);
      this.flash = Math.sign(this.flash) * Math.max(0, Math.abs(this.flash) - dt);
      if (this.towing) {
        this.tow += dt;
        this.rescued = this.tow >= 1.9;
        continue;
      }
      const { x, y, aim } = input;
      const thrust = 1 - Math.exp(-dt * 14);
      this.vx += ((aim ? clamp((aim.x - this.x) * 7, -2.8, 2.8) : x * 1.34) - this.vx) * thrust;
      this.vy += ((aim ? clamp((aim.y - this.y) * 7, -2.8, 2.8) : y * 1.34) - this.vy) * thrust;
      this.x = clamp(this.x + this.vx * dt, -1, 1);
      this.y = clamp(this.y + this.vy * dt, -1, 1);
      if (this.final) {
        this.lock = clamp(this.lock + dt * (this.aligned ? .8 : -.55));
        if (this.progress === 1 && !this.towing) this.lost = true;
      } else if (this.progress === 1) {
        if (this.aligned) {
          this.caught++;
          this.flash = .85;
        } else {
          this.flash = -1.35;
          this.lost = ++this.missed >= 3;
        }
        this.leg = 0;
      }
    }
  }
}
