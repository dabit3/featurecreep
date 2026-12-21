export const TARGET = 65;
export const CHAR = 230;
export const START = -18;
export const WORLDS = [
  { name: 'Azul', length: 158, swell: 3.5, waves: 1, offset: 0, tint: '#17a4ff' },
  { name: 'Paprika', length: 146, swell: 8, waves: 1.5, offset: 2, tint: '#ff683d' },
  { name: 'Sorbet', length: 136, swell: 10, waves: 2, offset: -1, tint: '#ac62ff' },
];

export const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const SCALE_HEIGHT = 14;
const CRUISE = 8;

export class Flight {
  constructor(level = 0) {
    this.level = level;
    this.world = WORLDS[level];
    this.speed = 7.5;
    this.altitude = 80;
    this.pitch = 0;
    this.distance = this.time = 0;
    this.core = this.crust = START;
    this.toast = this.onTarget = this.stall = 0;
    this.phase = 'ready';
  }

  // Height of the same pressure surface along the planet's limb, in km.
  atmosphere(distance) {
    const { length, waves, swell, offset } = this.world;
    const angle = distance / length * 2 * Math.PI * waves;
    return 65 + offset + swell * (Math.sin(angle) - .4 * Math.sin(2 * angle));
  }

  // Convective stagnation heating scales like sqrt(density) * velocity^3.
  // Solve for altitude at the target heat flux to draw the pilot's guide.
  band(distance = this.distance) {
    return this.atmosphere(distance) + 3 * SCALE_HEIGHT * Math.log(this.speed / CRUISE);
  }

  get heat() {
    return Math.exp((this.band() - this.altitude) / SCALE_HEIGHT);
  }

  get remaining() { return this.world.length - this.distance; }
  get inBand() { return Math.abs(this.altitude - this.band()) < 3.5; }
  get accuracy() { return Math.round(100 * this.onTarget / (this.time || 1)); }

  get cue() {
    if (this.phase === 'ready') return 'Dive into the gold band';
    if (this.stall > 0) return 'Boost! Losing orbit';
    if (this.altitude < this.band() - 3.5 || (this.heat > 1.15 && this.crust > 205)) return 'Brake or climb!';
    if (this.inBand) return this.core < 0 ? 'Thawing… hold steady' : 'Toasting… hold steady';
    return this.speed < 7 ? 'Boost into the band' : 'Dive or boost';
  }

  step(dt, thrust, lift) {
    if (this.phase === 'ready' && (thrust || lift)) this.phase = 'flying';
    if (this.phase !== 'flying') return;
    this.time += dt;
    this.pitch += (lift * .31 - this.pitch) * (1 - Math.exp(-4.5 * dt));
    const drag = .19 * Math.min(4, this.heat);
    this.speed = clamp(this.speed + dt * (thrust * (thrust < 0 ? 3.3 : 2.5)
      + (7.35 - this.speed) * .12 - drag - .55 * Math.sin(this.pitch)), 4, 14.5);
    this.altitude = clamp(this.altitude + dt * this.speed * Math.sin(this.pitch) * 4, 44, 98);
    this.distance += dt * this.speed * Math.cos(this.pitch);
    if (this.inBand) this.onTarget += dt;
    this.stall = this.speed < 4.65 ? this.stall + dt : 0;

    // The thin skin heats and sheds energy quickly. The denser filling
    // absorbs latent heat around the melting point before warming through.
    const conduction = (this.crust - this.core) * .056;
    const plasma = 67 * Math.min(4, this.heat);
    const cooling = .29 * (this.crust - START);
    this.crust += dt * (plasma - cooling - 1.5 * conduction);
    this.core += dt * conduction * (Math.abs(this.core) < 2 ? .24 : 1);
    this.toast = clamp(this.toast + dt * Math.max(0, this.crust - 120) / 90);

    if (this.crust >= CHAR) this.phase = 'burnt';
    else if (this.core >= TARGET) {
      this.core = TARGET;
      this.phase = this.toast >= 1 ? 'served' : 'pale';
    } else if (this.remaining <= 0 || this.stall > 1.4) this.phase = 'cold';
  }
}
