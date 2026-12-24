// Side elevation in millimetres (x along the board, z up). A slice on edge
// is a capsule. Its ends contact the board and the sides of neighbouring slices.
const step = 1 / 120;
const wall = { x: 0, z: 0, vx: 0, vz: 0, spin: 0, massInv: 0, inertiaInv: 0 };
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));

export function diameterAt(item, fraction) {
  if (item.id === 'avocado') {
    return item.diameter * (1 - .49 * fraction ** 2) * (1 - .22 * Math.max(0, 1 - fraction * 5));
  }
  if (['kiwi', 'orange', 'melon'].includes(item.id)) {
    return item.diameter * Math.sqrt(Math.max(.22, 1 - (2 * fraction - 1) ** 2));
  }
  return item.diameter;
}

function impulse(a, b, x, z, nx, nz, overlap) {
  const inv = a.massInv + b.massInv;
  const shift = Math.max(0, overlap - .04) * .72 / inv;
  a.x += nx * shift * a.massInv;
  a.z += nz * shift * a.massInv;
  b.x -= nx * shift * b.massInv;
  b.z -= nz * shift * b.massInv;

  const ax = x - a.x, az = z - a.z, bx = x - b.x, bz = z - b.z;
  const vx = a.vx - a.spin * az - (b.vx - b.spin * bz);
  const vz = a.vz + a.spin * ax - (b.vz + b.spin * bx);
  const speed = vx * nx + vz * nz;
  if (speed >= 0) return 0;

  // Include the contact arms in the effective mass. An off-centre impact
  // transfers spin even when one of the two bodies is already at rest.
  const invAlong = (u, v) => inv + a.inertiaInv * (ax * v - az * u) ** 2
    + b.inertiaInv * (bx * v - bz * u) ** 2;
  const normal = -(speed < -45 ? 1.22 : 1) * speed / invAlong(nx, nz);
  const drag = clamp((vx * nz - vz * nx) / invAlong(-nz, nx), -.45 * normal, .45 * normal);
  const jx = nx * normal - nz * drag, jz = nz * normal + nx * drag;
  a.vx += jx * a.massInv;
  a.vz += jz * a.massInv;
  a.spin += (ax * jz - az * jx) * a.inertiaInv;
  b.vx -= jx * b.massInv;
  b.vz -= jz * b.massInv;
  b.spin -= (bx * jz - bz * jx) * b.inertiaInv;
  return -speed;
}

function bounds(a, minX) {
  let hit = 0;
  for (let side = -1; side <= 1; side += 2) {
    const x = a.x + side * a.ux * a.span;
    const z = a.z + side * a.uz * a.span;
    if (z < a.radius) hit = Math.max(hit, impulse(a, wall, x, 0, 0, 1, a.radius - z));
    if (x < minX + a.radius) impulse(a, wall, minX, z, 1, 0, minX + a.radius - x);
    if (x > 221 - a.radius) impulse(a, wall, 221, z, -1, 0, x + a.radius - 221);
  }
  return hit;
}

function collide(a, b) {
  const radii = a.radius + b.radius;
  let hit = 0;
  for (let side = -1; side <= 1; side += 2) {
    const x = a.x + side * a.ux * a.span;
    const z = a.z + side * a.uz * a.span;
    const t = clamp((x - b.x) * b.ux + (z - b.z) * b.uz, -b.span, b.span);
    const dx = x - b.x - t * b.ux, dz = z - b.z - t * b.uz;
    const distance2 = dx * dx + dz * dz;
    if (distance2 >= radii * radii || distance2 < 1e-10) continue;
    const distance = Math.sqrt(distance2);
    const nx = dx / distance, nz = dz / distance;
    hit = Math.max(hit, impulse(a, b, x - nx * a.radius, z - nz * a.radius, nx, nz, radii - distance));
  }
  return hit;
}

export class Board {
  bodies = [];
  remainder = 0;
  open = false;

  drop(item, piece) {
    const diameter = diameterAt(item, (piece.end - (piece.heel ? piece.width : 0)) / item.length);
    const width = Math.max(2, piece.width);
    const massInv = 1 / (width * diameter ** 2);
    const radius = Math.min(diameter, width) * .5;
    const direction = piece.heel ? -1 : 1;
    if (piece.heel) this.open = true;
    const upright = width <= diameter;
    this.bodies.push({
      piece, diameter, massInv, radius, span: Math.abs(diameter - width) * .5,
      inertiaInv: 12 * massInv / (width ** 2 + diameter ** 2),
      angle: (upright ? Math.PI / 2 : 0) - .12 * direction,
      offset: upright ? 0 : Math.PI / 2,
      x: direction * (width * .5 + diameter * .06 + 2), z: diameter * .56 + 2,
      vx: direction * (125 + diameter * .44 + 100 / (1 + this.bodies.length)), vz: 48, spin: -direction * 4.5,
    });
  }

  update(dt, front = 0) {
    this.remainder += dt;
    let hit = 0;
    while (this.remainder >= step) {
      this.remainder -= step;
      for (const a of this.bodies) {
        a.vz -= 1350 * step;
        a.vx *= .993;
        a.spin *= .99;
        a.x += a.vx * step;
        a.z += a.vz * step;
        a.angle += a.spin * step;
        a.ux = Math.cos(a.angle);
        a.uz = Math.sin(a.angle);
      }
      for (let pass = 0; pass < 6; pass++) {
        for (let i = 0; i < this.bodies.length; i++) {
          const a = this.bodies[i];
          hit = Math.max(hit, bounds(a, this.open ? -221 : Math.min(80, front)));
          for (let j = 0; j < i; j++) {
            const b = this.bodies[j];
            if (Math.abs(a.x - b.x) > a.span + a.radius + b.span + b.radius) continue;
            hit = Math.max(hit, collide(a, b), collide(b, a));
          }
        }
      }
    }
    return hit;
  }
}
