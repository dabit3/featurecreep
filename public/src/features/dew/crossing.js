export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// Distances run from the boat (0) to the stem (1), across from -1 to 1.
// The screen projection rotates with the leaf, not with the control device.
export const voyages = [
  {
    name: 'Dewy Stem', seconds: 56, period: 1, impulse: .175, flower: .04,
    channels: [
      { at: .32, side: -1, edge: .12, reef: 'shelf', shore: 'reef' },
      { at: .66, side: 1, edge: .14, reef: 'thorn', shore: 'bell' },
    ],
  },
  {
    name: 'Clover Channel', seconds: 45, period: 1.05, impulse: .132, flower: -.24,
    channels: [
      { at: .24, side: 1, edge: .25, reef: 'thorn', shore: 'reef' },
      { at: .49, side: -1, edge: .29, reef: 'whirl', shore: 'shelf' },
      { at: .75, side: 1, edge: .28, reef: 'reef', shore: 'bell' },
    ],
  },
  {
    name: 'Sunlit Canopy', seconds: 38, period: 1.12, impulse: .116, flower: -.33,
    channels: [
      { at: .21, side: -1, edge: .32, reef: 'whirl', shore: 'bell' },
      { at: .395, side: 1, edge: .38, reef: 'thorn', shore: 'reef' },
      { at: .59, side: -1, edge: .36, reef: 'shelf', shore: 'thorn' },
      { at: .785, side: 1, edge: .4, reef: 'whirl', shore: 'shelf' },
    ],
  },
];

export class Crossing {
  constructor(index = 0) {
    this.index = index;
    this.course = voyages[index];
    this.time = 0;
    this.distance = 0;
    this.across = 0;
    this.speed = 0;
    this.drift = 0;
    this.roll = 0;
    this.pitch = 0;
    this.dew = 1;
    this.passed = 0;
    this.seen = index ? 0 : 1;
    this.lastGust = -10;
    this.hit = -10;
    this.cleared = -10;
    this.rang = -10;
    this.gusts = 0;
    this.buffered = false;
    this.active = false;
    this.result = '';
  }

  get channel() { return this.course.channels[this.passed]; }
  get tilt() { return Math.min(1, Math.hypot(this.roll, this.pitch)); }
  get horizon() { return this.distance + .48 + this.tilt * .65; }
  get charge() { return Math.min(1, (this.time - this.lastGust) / this.course.period); }
  get onBeat() { return this.charge === 1 && this.time - this.lastGust < this.course.period + .38; }

  opening(channel) {
    return channel.edge + (this.index === 2 ? .14 * Math.sin(this.time * 2.2 + channel.at * 11) : 0);
  }

  gust() {
    if (this.result) return;
    this.active = true;
    if (this.charge < 1) {
      if (this.charge > .81) this.buffered = true;
      return;
    }
    const strong = this.onBeat;
    this.lastGust = this.time;
    this.gusts++;
    this.buffered = false;
    this.speed = Math.max(this.speed, 0) + this.course.impulse * (strong ? 1.22 : 1) * 3.7;
  }

  advance(dt, cross, slope) {
    if (this.result) return;
    if (cross || slope) this.active = true;
    if (!this.active) return;
    // Substep long frames so a wingbeat can never tunnel through an island.
    while (dt > 0 && !this.result) {
      const step = Math.min(1 / 120, dt);
      this.step(step, cross, slope);
      dt -= step;
    }
  }

  step(dt, cross, slope) {
    const previousTilt = this.tilt;
    this.time += dt;
    if (this.buffered && this.charge === 1) this.gust();
    const ease = 1 - Math.exp(-dt * 12);
    this.roll += (clamp(cross, -1, 1) - this.roll) * ease;
    this.pitch += (clamp(slope, -1, 1) - this.pitch) * ease;
    const tilt = this.tilt;
    if (previousTilt < .32 && tilt >= .32 && this.time - this.rang > .65) this.rang = this.time;

    // The raised stem fixes the overall grade. Pitch flattens or deepens it;
    // rolling either bank down makes the puddle drain faster.
    const grade = .013 + .024 * tilt - .03 * this.pitch;
    this.dew -= dt * (1 + 1.84 * tilt - .48 * this.pitch) / this.course.seconds;
    const channel = this.channel;
    const pull = channel?.reef === 'whirl' ?
      -channel.side * .37 * Math.max(0, 1 - Math.abs(channel.at - this.distance) / .16) : 0;
    this.drift += (this.roll * 1.53 + pull - this.drift) * (1 - Math.exp(-dt * 9));
    this.across = clamp(this.across + this.drift * dt, -1, 1);
    this.speed += (-grade - this.speed) * (1 - Math.exp(-dt * 3.7));
    const backstop = this.passed ? this.course.channels[this.passed - 1].at : -.06;
    this.distance = clamp(this.distance + this.speed * dt, backstop, 1);

    const channels = this.course.channels;
    // On later voyages the drop sees reefs before they break the surface.
    const visible = this.index ? this.distance + (this.index === 1 ? .17 : .105) : this.horizon;
    while (this.seen < channels.length && visible >= channels[this.seen].at) this.seen++;
    if (channel && this.distance >= channel.at) {
      if (this.across * channel.side >= this.opening(channel)) {
        this.passed++;
        this.cleared = this.time;
      } else {
        this.hit = this.time;
        this.speed = -.28;
        this.distance = channel.at - .018;
        this.dew -= channel.reef === 'thorn' ? .095 : .055;
      }
    }
    if (this.dew <= 0) {
      this.dew = 0;
      this.result = 'lost';
    } else if (this.distance >= .95 && Math.abs(this.across - this.course.flower) <= .44) {
      this.result = 'won';
    }
  }
}

// Project an along/across displacement onto an inverted spherical cap.
// The more the leaf tips, the wider the field seen through the same drop.
export function refract(game, along, across) {
  const reach = game.horizon - game.distance;
  const x = ((along - game.distance) / reach - .47) * 1.69;
  const y = across * .69 - game.roll * .12;
  const size = 1 / Math.sqrt(1 + .8 * (x * x + y * y));
  return { x: -x * size, y: -y * size, size };
}
