import { SUPPLY } from './exchange.js';

const MU = .95;

function moon(angle, radius, size) {
  const speed = Math.sqrt(MU / radius);
  return {
    x: Math.cos(angle) * radius, z: Math.sin(angle) * radius,
    vx: -Math.sin(angle) * speed, vz: Math.cos(angle) * speed, size,
  };
}

export class World {
  constructor(index) {
    this.index = index;
    this.loss = 0;
    this.time = 0;
    this.turn = [.046, 0, .015][index];
    this.jet = 1;
    this.repulsion = 0;
    this.moons = [moon(2.81, 1.48, .115), moon(.44, 1.32, .067), moon(4, 1.66, .056)];
  }

  launch(reduced = false) {
    // Show the before and after of a repulsive launch without animating the flight.
    if (reduced && this.moons.length) {
      this.moons = [];
      return;
    }
    this.moons = [moon(2.52, 1.35, .095), moon(.52, 1.24, .077), moon(3.4, 1.45, .06)];
  }

  step(dt, supply, amendment, reduced = false) {
    const target = 1 - supply / SUPPLY;
    this.loss = reduced ? target : this.loss + (target - this.loss) * (1 - Math.exp(-dt * 4));
    // After a rewrite, even a completely frozen Saturn obeys the new law.
    const localTime = this.index === 1 && amendment === null ? 1 - this.loss : 1;
    const t = dt * (amendment === 1 ? -2 : localTime);
    const gravity = amendment === 0 ? -2.2 : this.index === 0 ? 1 - this.loss : 1;
    const drag = amendment === 2 ? 0 : this.index === 2 ? 1 - this.loss : 1;
    this.time += t;
    if (reduced) {
      this.jet = 1 + 3 * (1 - drag);
      this.repulsion = amendment === 0 ? 1 : 0;
      return;
    }
    // Constant wind torque, opposed by drag. Limit speed to keep the jets legible.
    this.jet = Math.min(7, this.jet + Math.abs(t) * (1 - this.jet * drag) * 1.7);
    this.turn -= t * .011 * this.jet;
    this.repulsion += dt * ((amendment === 0 ? 1 : 0) - this.repulsion) * 3;
    for (const m of this.moons) {
      // Keep tangential momentum when gravity is siphoned out of the system.
      const r2 = m.x * m.x + m.z * m.z;
      const force = -MU * gravity * t / Math.max(1, r2 * Math.sqrt(r2));
      m.vx += force * m.x;
      m.vz += force * m.z;
      m.x += t * m.vx;
      m.z += t * m.vz;
    }
  }
}
