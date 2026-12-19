import { seededRandom } from '../galaxy/data.js';
import { createCloud } from './scan.js';

// Procedural seed spaces sampled like a handheld scan: surfaces become noisy splats with
// slight colour drift and a few floaters. They are illustrative, not captures of real places.
class ScanBuilder {
  constructor(seed, density) { this.random = seededRandom(seed); this.density = density; this.p = []; this.c = []; this.s = []; }
  jitter(amount) { return (this.random() - .5) * amount; }
  add(x, y, z, [r, g, b], size = .09, alpha = 255) {
    const drift = this.jitter(26);
    this.p.push(x + this.jitter(.03), Math.max(0, y + this.jitter(.03)), z + this.jitter(.03));
    this.c.push(...[r, g, b].map((v) => Math.min(255, Math.max(0, v + drift))), alpha);
    this.s.push(size * (.7 + this.random() * .6));
  }
  count(area) { return Math.max(4, Math.round(area * this.density)); }
  // Parallelogram origin + s*u + t*v, colour from (s, t).
  quad(origin, u, v, color, size) {
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    for (let i = 0, n = this.count(area); i < n; i++) {
      const s = this.random(), t = this.random();
      this.add(origin[0] + u[0] * s + v[0] * t, origin[1] + u[1] * s + v[1] * t, origin[2] + u[2] * s + v[2] * t,
        typeof color === 'function' ? color(s, t) : color, size);
    }
  }
  box([x, y, z], [w, h, d], color, size, faces = 'all') {
    const x0 = x - w / 2, z0 = z - d / 2;
    this.quad([x0, y + h, z0], [w, 0, 0], [0, 0, d], color, size);
    if (faces === 'top') return;
    this.quad([x0, y, z0 + d], [w, 0, 0], [0, h, 0], color, size);
    this.quad([x0, y, z0], [w, 0, 0], [0, h, 0], color, size);
    this.quad([x0, y, z0], [0, 0, d], [0, h, 0], color, size);
    this.quad([x0 + w, y, z0], [0, 0, d], [0, h, 0], color, size);
  }
  blob([x, y, z], [rx, ry, rz], color, size) {
    const area = 4 * Math.PI * Math.pow((rx * ry + ry * rz + rx * rz) / 3, .5) ** 2 / 1;
    for (let i = 0, n = this.count(area * 1.3); i < n; i++) {
      const u = this.random() * 2 - 1, a = this.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), depth = .72 + this.random() * .28;
      this.add(x + Math.cos(a) * r * rx * depth, y + u * ry * depth, z + Math.sin(a) * r * rz * depth,
        typeof color === 'function' ? color(u) : color, size);
    }
  }
  cylinder([x, y, z], radius, height, color, size, axis = 'y') {
    for (let i = 0, n = this.count(Math.PI * 2 * radius * height); i < n; i++) {
      const a = this.random() * Math.PI * 2, t = this.random() * height;
      const c = typeof color === 'function' ? color(t / height) : color;
      if (axis === 'y') this.add(x + Math.cos(a) * radius, y + t, z + Math.sin(a) * radius, c, size);
      else this.add(x + t, y + Math.sin(a) * radius, z + Math.cos(a) * radius, c, size);
    }
  }
  glow([x, y, z], color, count, spread, size) { for (let i = 0; i < count; i++) this.add(x + this.jitter(spread), y + this.jitter(spread), z + this.jitter(spread), color, size, 235); }
  floaters(count, color) { for (let i = 0; i < count; i++) this.add(this.jitter(12), this.random() * 4, this.jitter(12), color, .05, 90); }
  build(view) {
    const n = this.s.length, cloud = createCloud(n);
    cloud.positions.set(this.p); cloud.sizes.set(this.s);
    for (let i = 0; i < this.c.length; i++) cloud.colors[i] = Math.max(0, Math.min(255, Math.round(this.c[i])));
    cloud.view = view; return cloud;
  }
}

const hex = (value) => [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const view = (z = 5.2) => ({ x: 0, y: 1.6, z, yaw: 0 });

function deskNook(b) {
  const wood = hex('#8a6240'), plaster = hex('#d9d1c3'), sun = hex('#ffe3ad');
  b.quad([-4.5, 0, 4.5], [9, 0, 0], [0, 0, -8.5], (s, t) => {
    const plank = Math.floor(s * 18) % 3, light = s > .45 && s < .75 && t > .35 && t < .7;
    return mix(mix(wood, hex(plank ? '#9c7350' : '#7a5435'), .5), sun, light ? .45 : 0);
  }, .1);
  b.quad([-4.5, 0, -4], [9, 0, 0], [0, 3.1, 0], (s, t) => {
    const window = s > .42 && s < .72 && t > .32 && t < .82, frame = window && (Math.abs(s - .57) < .008 || Math.abs(t - .57) < .012);
    if (frame) return hex('#f4f1ea');
    return window ? mix(hex('#bfe3ff'), hex('#eaf6ff'), t) : mix(plaster, hex('#c7bfb1'), t * .4);
  }, .1);
  b.quad([-4.5, 0, 4.5], [0, 0, -8.5], [0, 3.1, 0], (s, t) => mix(hex('#cdbfa9'), hex('#b8ab96'), t), .11);
  b.quad([-1.6, .01, -1.4], [3.2, 0, 0], [0, 0, 2.3], (s, t) => (Math.floor(s * 8) + Math.floor(t * 6)) % 2 ? hex('#3e6b74') : hex('#c9b48e'), .08);
  b.box([.6, .72, -3.3], [2, .06, .75], hex('#5f412b'), .07);
  for (const x of [-.32, 1.52]) b.box([x, 0, -3.3], [.06, .72, .65], hex('#38261a'), .06);
  b.box([.6, .9, -3.55], [1, .6, .05], (s, t) => mix(hex('#2d8fe0'), hex('#8fe3ff'), s * t), .06);
  b.box([.6, .76, -3.5], [.12, .15, .1], hex('#20252b'), .05);
  b.box([.1, .78, -3.1], [.45, .02, .16], hex('#e3e3e0'), .04);
  b.cylinder([1.35, .78, -3.4], .05, .45, hex('#2a2a2a'), .04); b.glow([1.3, 1.25, -3.35], hex('#ffd27d'), 60, .25, .09);
  b.box([.4, .45, -2.4], [.55, .06, .55], hex('#2f3a44'), .07); b.box([.4, .45, -2.15], [.55, .7, .06], hex('#2f3a44'), .07);
  b.cylinder([-2.6, 0, -3.2], .28, .5, hex('#b5603c'), .06);
  b.blob([-2.6, 1.05, -3.2], [.6, .6, .55], (u) => mix(hex('#2f6b35'), hex('#7fb05a'), (u + 1) / 2), .1);
  for (let shelf = 0; shelf < 3; shelf++) {
    b.box([-4.3, .7 + shelf * .55, -1.5], [.35, .04, 1.8], hex('#6d4c33'), .05);
    for (let i = 0; i < 9; i++) b.box([-4.3, .74 + shelf * .55, -2.3 + i * .2], [.25, .32 + (i % 3) * .05, .14],
      hex(['#c4473b', '#e2b23f', '#3a76b8', '#4f9e6a', '#d9d4c5'][(i + shelf) % 5]), .05);
  }
  b.floaters(120, hex('#fff4d8'));
}

function backyard(b) {
  b.quad([-6, 0, 5], [12, 0, 0], [0, 0, -11], (s, t) => mix(hex('#2f6a2b'), hex('#7da64a'), (Math.sin(s * 31) * Math.cos(t * 23) + 1) / 2), .1);
  b.quad([-1, .01, 4.5], [1.4, 0, 0], [0, 0, -6], hex('#9c9285'), .09);
  for (let i = 0; i < 24; i++) b.box([-6 + i * .5 + .25, 0, -5.6], [.44, 1.9 + (i % 2) * .08, .05], hex(i % 4 ? '#8b6a4b' : '#77583c'), .08);
  for (const [x, z, h] of [[-3.8, -3.5, 2.6], [3.8, -2.8, 3]]) {
    b.cylinder([x, 0, z], .2, h, hex('#5a3f2a'), .08);
    for (let i = 0; i < 4; i++) b.blob([x + b.jitter(1.2), h + .6 + b.random() * .8, z + b.jitter(1.2)], [1.2, 1, 1.2], (u) => mix(hex('#1f4d25'), hex('#5d9442'), (u + 1) / 2), .14);
  }
  for (let i = 0; i < 260; i++) b.add(-5 + b.random() * 10, .15 + b.random() * .35, -4.9 + b.random() * .9, hex(['#f25f8e', '#ffd23f', '#f7f3e8', '#b36bf2', '#ff8a3d'][i % 5]), .07);
  b.box([1.8, .7, .4], [2, .08, .9], hex('#a87b52'), .07); for (const z of [-.3, 1.1]) b.box([1.8, .4, z], [2, .06, .3], hex('#a87b52'), .07);
  for (let i = 0; i <= 40; i++) { const t = i / 40, x = -5 + t * 10, y = 2.9 - Math.sin(t * Math.PI) * .7; b.glow([x, y, -4.3 + Math.sin(t * 9) * .2], hex(i % 3 ? '#ffd58a' : '#fff0c9'), 5, .08, .1); }
  b.floaters(90, hex('#d8f0c0'));
}

function cafe(b) {
  b.quad([-4.5, 0, 4.5], [9, 0, 0], [0, 0, -8.5], (s, t) => (Math.floor(s * 14) + Math.floor(t * 13)) % 2 ? hex('#e8e2d6') : hex('#2f3134'), .09);
  b.quad([-4.5, 0, -4], [9, 0, 0], [0, 3.2, 0], (s, t) => {
    const row = Math.floor(t * 22), brick = (Math.floor(s * 30 + (row % 2) * .5) + row) % 7;
    const mortar = (t * 22) % 1 < .12 || ((s * 30 + (row % 2) * .5) % 1) < .06;
    return mortar ? hex('#c9b9a6') : mix(hex('#9c4a35'), hex('#b86a4c'), brick / 7);
  }, .1);
  b.box([0, 0, -2.6], [5, 1.05, .8], (s, t) => mix(hex('#3b2a20'), hex('#5c4030'), t), .08);
  b.box([0, 1.05, -2.6], [5.2, .05, .9], hex('#d8d2c8'), .06);
  b.box([-1.2, 1.1, -2.8], [.7, .55, .45], hex('#b7bcc2'), .05); b.glow([-1.2, 1.25, -2.55], hex('#ff5e3a'), 12, .05, .05);
  for (let shelf = 0; shelf < 2; shelf++) {
    b.box([0, 1.75 + shelf * .5, -3.85], [4.5, .04, .3], hex('#5c4030'), .05);
    for (let i = 0; i < 16; i++) b.cylinder([-2 + i * .27, 1.79 + shelf * .5, -3.85], .06, .13, hex(['#f2efe6', '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f'][i % 5]), .03);
  }
  for (const x of [-1.8, 0, 1.8]) { b.cylinder([x, 2.5, -1.6], .01, .7, hex('#222222'), .02); b.blob([x, 2.45, -1.6], [.22, .14, .22], hex('#1c2e2a'), .05); b.glow([x, 2.32, -1.6], hex('#ffcf7a'), 45, .25, .1); }
  for (const x of [-1.6, -.4, .8, 2]) { b.cylinder([x, 0, -1.6], .04, .72, hex('#2b2b2b'), .03); b.cylinder([x, .72, -1.6], .19, .05, hex('#8a5a3a'), .04); }
  b.box([-3.2, 0, 1], [1.2, .75, 1.2], hex('#6b4a34'), .07, 'top');
  b.blob([3.6, .6, -3.4], [.45, .6, .45], (u) => mix(hex('#2d5a30'), hex('#6a9e4f'), (u + 1) / 2), .09);
  b.floaters(110, hex('#ffe7c2'));
}

function rooftop(b) {
  b.quad([-5.5, 0, 5], [11, 0, 0], [0, 0, -10], (s, t) => mix(hex('#4b4f55'), hex('#6a6d71'), (Math.sin(s * 47 + t * 13) + 1) / 3), .1);
  for (const [x, z, w, d] of [[0, -5, 11, .3], [-5.5, 0, .3, 10], [5.5, 0, .3, 10]]) b.box([x, 0, z], [w, 1.05, d], hex('#7c7f84'), .08);
  for (let i = 0; i < 16; i++) {
    const x = -15 + i * 2.1 + b.jitter(.6), h = 3 + b.random() * 9, z = -9 - b.random() * 3;
    b.quad([x, 0, z], [1.8, 0, 0], [0, h, 0], (s, t) => ((Math.floor(s * 6) + Math.floor(t * h * 2)) % 3 === 0 && b.random() > .35)
      ? hex(b.random() > .5 ? '#ffd27a' : '#ffefc4') : hex('#161c2a'), .12);
  }
  b.cylinder([3, 2.2, -3], .9, 1.6, hex('#7b5236'), .08); b.blob([3, 4.05, -3], [1, .35, 1], hex('#4a3426'), .08);
  for (const [dx, dz] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) b.cylinder([3 + dx, 0, -3 + dz], .05, 2.2, hex('#3d3d3d'), .04);
  for (let i = 0; i <= 50; i++) { const t = i / 50; b.glow([-5.3 + t * 10.6, 1.6 + Math.sin(t * Math.PI * 3) * .15, -4.8], hex(i % 2 ? '#a9f0ff' : '#ffe39a'), 4, .06, .09); }
  for (const x of [-2, -.6]) { b.box([x, .42, 1], [.55, .06, .55], hex('#d6d0c2'), .06); b.box([x, .42, 1.25], [.55, .55, .05], hex('#d6d0c2'), .06); }
  b.blob([-14, 12, -16], [.9, .9, .2], hex('#f4f1e1'), .2);
  b.floaters(80, hex('#a8b8d8'));
}

function forest(b) {
  b.quad([-6, 0, 5.5], [12, 0, 0], [0, 0, -11.5], (s, t) => {
    const path = Math.abs(s - .5 - Math.sin(t * 5) * .12) < .08;
    return path ? mix(hex('#8b6b48'), hex('#a5845c'), b.random()) : mix(hex('#2d4524'), hex('#5b6e34'), b.random());
  }, .1);
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1, x = side * (1.6 + b.random() * 3.8), z = 4 - i * .95 - b.random(), h = 4.5 + b.random() * 2.5;
    b.cylinder([x, 0, z], .18 + b.random() * .12, h, (t) => mix(hex('#3b2a1e'), hex('#5a4532'), t), .08);
    for (let k = 0; k < 3; k++) b.blob([x + b.jitter(.8), h - .4 + k * .7, z + b.jitter(.8)], [1.3 - k * .3, .8, 1.3 - k * .3], (u) => mix(hex('#183a1f'), hex('#4b7d3a'), (u + 1) / 2), .14);
  }
  for (let i = 0; i < 14; i++) b.blob([(b.random() > .5 ? 1 : -1) * (1 + b.random() * 4), .25, 4 - b.random() * 9], [.45, .25, .45], hex('#3f7a32'), .08);
  for (const [x, z, r] of [[1.4, -1.5, .45], [-1.2, 1.2, .3], [2.6, 2.6, .6]]) b.blob([x, r * .6, z], [r, r * .7, r], hex('#7d7b74'), .08);
  b.cylinder([-2.8, .25, -3.6], .25, 3.2, hex('#4e3a2a'), .07, 'x');
  for (let i = 0; i < 40; i++) b.glow([b.jitter(10), 1 + b.random() * 4, b.jitter(10)], hex('#fff7c8'), 1, 0, .06);
  b.floaters(110, hex('#d9e7b0'));
}

export const SEED_SPACES = [
  { id: 'seed-desk-nook', name: 'Sunlit desk nook', place: 'A home office corner', build: deskNook, seed: 101 },
  { id: 'seed-backyard', name: 'Backyard at dusk', place: 'A garden with string lights', build: backyard, seed: 202 },
  { id: 'seed-cafe', name: 'Corner café', place: 'A neighborhood coffee counter', build: cafe, seed: 303 },
  { id: 'seed-rooftop', name: 'Rooftop at night', place: 'A city roof above the skyline', build: rooftop, seed: 404 },
  { id: 'seed-forest', name: 'Forest trail', place: 'A path through tall pines', build: forest, seed: 505 },
];

export function buildSeedCloud(space, density = 900) {
  const builder = new ScanBuilder(space.seed, density);
  space.build(builder);
  return builder.build(view());
}
