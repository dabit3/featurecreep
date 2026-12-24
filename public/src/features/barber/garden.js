// Hedge coordinates: x across the terrace, y above the roots. The same
// contour and stems drive the guide, the cast shadow and the walking map.
function hedge(id, name, width, height, contour, shoots) {
  const outline = contour.trim().split(/\s+/).map(pair => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });
  const buds = [];
  for (const [x, y, anchor, base] of shoots) {
    const stem = base === undefined ? buds[anchor] : { x: anchor, y: base };
    buds.push({ x, y, stem, id: buds.length });
  }
  return { id, name, width, height, outline, buds };
}

export const radius = 46;
export const stemWidth = 52;
export const animals = [
  hedge('fox', 'Boxwood Fox', 560, 376, `
    -121,1 -102,2 -90,10 -70,113 -37,123 18,75 16,51 -1,34 1,24 19,19 39,25 55,76
    63,68 63,49 49,19 67,12 88,18 96,39 99,84 79,123 81,173 122,179 166,206
    215,276 256,289 257,301 267,305 262,336 237,362 179,363 134,334 94,256 56,232
    10,250 -69,248 -110,258 -127,275 -171,370 -186,368 -203,342 -232,365 -243,362
    -241,321 -254,288 -277,269 -278,253 -262,239 -225,228 -199,165 -160,116
    -151,49 -154,36 -168,23 -168,14`, [
    [-251, 144, -174, 184], [-332, 105, 0],
    [-35, 309, -45, 220], [-84, 382, 2], [38, 359, 2],
    [155, 97, 73, 115], [238, 78, 5], [305, 143, 6],
  ]),
  hedge('swan', 'Courtyard Swan', 490, 393, `
    -55,2 78,6 123,15 221,119 238,148 234,156 222,158 171,141 132,143 128,150
    152,179 145,197 107,216 12,231 -20,229 -51,216 -110,161 -127,154 -126,175
    -83,259 -81,318 -97,354 -120,377 -148,389 -179,387 -212,364 -226,334 -223,315
    -241,286 -242,274 -229,267 -186,298 -145,315 -136,307 -133,289 -146,256
    -205,181 -222,148 -229,107 -222,66 -210,42 -175,11`, [
    [-283, 118, -196, 89], [-341, 185, 0], [-337, 277, 1],
    [8, 290, 14, 195], [67, 360, 3], [149, 392, 4], [140, 303, 4],
    [285, 142, 191, 128], [301, 231, 7], [381, 190, 8], [342, 72, 7],
  ]),
  hedge('elephant', 'Conservatory Elephant', 540, 382, `
    14,2 52,4 66,11 64,88 69,121 78,134 120,129 135,112 144,78 143,62 131,37
    136,28 172,23 183,12 205,9 243,11 252,18 249,109 267,195 266,248 246,297
    193,343 135,359 48,352 33,369 13,380 -63,363 -87,364 -122,351 -141,330
    -166,283 -180,209 -194,198 -191,189 -197,182 -218,178 -232,192 -234,210
    -219,233 -237,254 -246,253 -263,225 -269,197 -260,160 -237,139 -217,132
    -170,139 -140,163 -126,186 -115,179 -85,195 -63,197 -52,192 -38,62 -52,38
    -51,27 -43,19 -18,16 -8,5`, [
    [-212, 337, -128, 303], [-297, 369, 0], [-365, 309, 1], [-217, 425, 0],
    [-247, 76, -210, 156], [-334, 106, 4], [-371, 187, 5],
    [328, 212, 233, 228], [365, 295, 7], [295, 360, 8], [214, 414, 9],
    [384, 139, 7], [326, 65, 11],
  ]),
];

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// A small raster keeps path finding independent of device pixel density.
// Build the fixed silhouette once, then stamp in only the uncut shoots.
const step = 4, cols = 231, rows = 126;
const index = p => Math.round(p.y / step) * cols + Math.round(p.x / step) + 115;
const point = i => ({ x: (i % cols - 115) * step, y: Math.floor(i / cols) * step });
const masks = new WeakMap();

function silhouette(animal) {
  if (masks.has(animal)) return masks.get(animal);
  const grid = new Uint8Array(cols * rows);
  for (let y = 0; y < rows * step; y += step) {
    const line = [];
    let a = animal.outline.at(-1);
    for (const b of animal.outline) {
      if ((a.y > y) !== (b.y > y)) line.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
      a = b;
    }
    line.sort((l, r) => l - r);
    for (let i = 0; i < line.length; i += 2) {
      grid.fill(1, index({ x: line[i], y }), index({ x: line[i + 1], y }) + 1);
    }
  }
  masks.set(animal, grid);
  return grid;
}

function disk(grid, center, r) {
  const first = Math.ceil((center.y - r) / step) * step;
  for (let y = first; y <= center.y + r; y += step) {
    const dx = Math.sqrt(r * r - (center.y - y) ** 2);
    grid.fill(1, index({ x: center.x - dx, y }), index({ x: center.x + dx, y }) + 1);
  }
}

export class Shade {
  constructor(animal, removed) {
    this.grid = silhouette(animal).slice();
    this.buds = animal.buds.filter(b => !removed.has(b.id));
    this.attached = this.buds.filter(b => !removed.has(b.stem.id));
    for (const b of this.buds) disk(this.grid, b, radius);
    for (const b of this.attached) {
      const n = Math.ceil(distance(b, b.stem) / step);
      for (let i = 0; i <= n; i++) disk(this.grid, mix(b.stem, b, i / n), stemWidth / 2);
    }
  }

  contains(p) {
    return Math.abs(p.x) < 450 && p.y >= 0 && p.y < 496 && this.grid[index(p)] === 1;
  }

  // Never cross a sunlit shortcut, even when tapping a distant tip.
  routes(from) {
    const prev = new Int32Array(this.grid.length).fill(-1);
    const queue = new Int32Array(this.grid.length);
    const start = index(from);
    prev[start] = start;
    queue[0] = start;
    let tail = 1;
    for (let i = 0; i < tail; i++) {
      const at = queue[i];
      for (const d of [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols]) {
        const next = at + d;
        if (this.grid[next] && prev[next] === -1) {
          prev[next] = at;
          queue[tail++] = next;
        }
      }
    }
    return to => {
      const path = [];
      let i = index(to);
      if (!this.contains(to) || prev[i] < 0) return null;
      while (i !== start) {
        path.push(point(i));
        i = prev[i];
      }
      return path.reverse();
    };
  }
}
