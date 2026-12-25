import { clamp, constrain, cartRadius } from './floor.js';

export const cansPerStack = 200;
const radius = 8;
const cell = 22;

// One flood from the cart supplies a route around shelving to every can.
// Only rebuild when the cart crosses a tile, not per can or physics tick.
export class Stampede {
  constructor(floor, cans = []) {
    this.floor = floor;
    this.cans = cans;
    this.cols = Math.ceil(floor.width / cell) + 2;
    const cells = this.cols * (Math.ceil(floor.height / cell) + 2);
    this.queue = new Int32Array(cells);
    this.blocked = new Uint8Array(cells).fill(1);
    this.dist = new Int16Array(cells);
    this.near = new Int32Array(cells);
    this.density = new Uint16Array(cells);
    this.neighbors = [1, -1, this.cols, -this.cols];
    for (let y = cell / 2; y < floor.bottom; y += cell) {
      for (let x = cell / 2; x < floor.right; x += cell) {
        if (x < floor.left || y < floor.top) continue;
        if (floor.racks.every(r => Math.abs(x - r.x) > r.half + radius + 6 ||
          Math.abs(y - r.y) > r.depth + radius + 6)) this.blocked[this.index(x, y)] = 0;
      }
    }
  }

  index(x, y) {
    return (1 + Math.floor(y / cell)) * this.cols + 1 + Math.floor(x / cell);
  }

  route(cart) {
    const tile = this.index(cart.x, cart.y);
    if (tile === this.target) return;
    this.target = tile;
    const { dist, queue, neighbors, blocked } = this;
    dist.fill(30000);
    queue[0] = tile;
    dist[tile] = 0;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      for (const step of neighbors) {
        const next = i + step;
        if (!blocked[next] && dist[next] === 30000) {
          dist[next] = dist[i] + 1;
          queue[tail++] = next;
        }
      }
    }
  }

  spill(display, random) {
    for (let i = 0; i < cansPerStack; i++) {
      const a = random() * Math.PI * 2;
      const speed = 90 + random() * 410;
      const can = {
        x: display.x + (random() - 0.5) * 54, y: display.y + (random() - 0.5) * 55,
        vx: Math.sin(a) * speed, vy: Math.cos(a) * speed,
        z: 14 + random() * 84, vz: 40 + random() * 222,
        pace: 185 + random() * 170, spin: random(), age: 0, phase: a,
      };
      constrain(can, this.floor, radius);
      this.cans.push(can);
    }
  }

  step(dt, cart) {
    if (!this.cans.length) return 0;
    this.route(cart);
    const { dist, near, density, cols, floor, cans } = this;
    near.fill(-1);
    density.fill(0);
    for (const can of cans) if (!can.z) density[this.index(can.x, can.y)]++;
    let kick = 0;
    for (let i = 0; i < cans.length; i++) {
      const can = cans[i];
      can.age += dt;
      if (can.z > 0) {
        can.vz -= dt * 860;
        can.z += can.vz * dt;
        if (can.z <= 0) {
          can.vz *= -0.36;
          can.z = can.vz > 36 ? 0.1 : 0;
        }
      }
      const tile = this.index(can.x, can.y);
      const dx = cart.x - can.x, dy = cart.y - can.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (can.age > 0.38) {
        let tx = dx, ty = dy;
        if (d > 64) {
          const sx = Math.sign(dist[tile - 1] - dist[tile + 1]);
          const sy = Math.sign(dist[tile - cols] - dist[tile + cols]);
          if (sx || sy) {
            tx = cell * ((tile % cols) - 0.5 + sx) - can.x;
            ty = cell * (Math.floor(tile / cols) - 0.5 + sy) - can.y;
          }
        }
        const surge = Math.sin(can.age * 5.3 + can.phase);
        const pace = d > 150 ? 1 : clamp(d / 150 + surge * .32, .15, 1);
        const factor = can.pace * pace / (Math.sqrt(tx * tx + ty * ty) || 1);
        const wobble = .43 * surge;
        can.vx += ((tx - ty * wobble) * factor - can.vx) * dt * 6;
        can.vy += ((ty + tx * wobble) * factor - can.vy) * dt * 6;
        // Spread out the wave instead of packing every can onto the same
        // point on the bumper. Pressure is sampled from adjacent floor tiles.
        if (!can.z) {
          can.vx += clamp(density[tile - 1] - density[tile + 1], -6, 6) * 435 * dt;
          can.vy += clamp(density[tile - cols] - density[tile + cols], -6, 6) * 435 * dt;
        }
      }
      // Sample one neighbor per tile to keep a pile jostling in linear time.
      const other = cans[near[tile]];
      if (other && !can.z && !other.z) {
        const x = can.x - other.x, y = can.y - other.y;
        const force = dt * 64 * Math.max(0, 18 / (Math.sqrt(x*x + y*y) || 1) - 1);
        can.vx += force * x;
        can.vy += force * y;
        other.vx -= force * x;
        other.vy -= force * y;
      }
      near[tile] = i;
      if (can.z < 16 && d < cartRadius + radius) {
        const speed = (dx * (can.vx - cart.vx) + dy * (can.vy - cart.vy)) / d;
        if (speed > 0) {
          const repel = 150 + 1.32 * speed;
          can.vx -= dx / d * repel;
          can.vy -= dy / d * repel;
          if (Math.abs(speed) > Math.abs(kick)) kick = speed * (dy * cart.vx > dx * cart.vy ? -1 : 1);
        }
      }
      can.x += clamp(can.vx, -580, 580) * dt;
      can.y += clamp(can.vy, -580, 580) * dt;
      constrain(can, floor, radius, 0.52);
      can.spin += dt * (Math.abs(can.vx) + Math.abs(can.vy)) * 0.013;
    }
    return kick;
  }
}
