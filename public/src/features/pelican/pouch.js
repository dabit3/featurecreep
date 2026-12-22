export const items = {
  keys:    { name: 'Car keys',   note: 'Mia’s keys',   clue: 'Jingle!',  feel: 'Cold metal teeth' },
  glasses: { name: 'Sunglasses', note: 'Leo’s shades', clue: 'Click!',   feel: 'Two smooth lenses' },
  shell:   { name: 'Seashell',   note: 'Bea’s shell',  clue: 'Clack!',   feel: 'A ridged fan' },
  watch:   { name: 'Watch',      note: 'Izzy’s watch', clue: 'Tick tock', feel: 'A round dial' },
  sandal:  { name: 'Flip-flop',  note: 'Jo’s sandal',  clue: 'Flap!',    feel: 'A bendy sole' },
  camera:  { name: 'Camera',     note: 'Ari’s camera', clue: 'Ka-chik!', feel: 'A little lens' },
  tin:     { name: 'Sardine tin', note: 'Kit’s tin',    clue: 'Tink!',    feel: 'A tin lid' },
  duck:    { name: 'Rubber duck', note: 'Sam’s duck',  clue: 'Squeak!',  feel: 'A rubber beak' },
  crab:    { name: 'Crab',       note: 'Pip’s crab',   clue: 'Snip!',    feel: 'Two tiny pincers' },
};

// Coordinates on the unstretched skin. The first three items are the photos.
export const days = [
  {
    contents: [['keys', 692, 442], ['glasses', 928, 307], ['shell', 603, 309],
      ['crab', 870, 461], ['sandal', 762, 292]],
    spots: [],
  },
  {
    contents: [['watch', 803, 493], ['sandal', 735, 283], ['camera', 598, 307],
      ['duck', 928, 286], ['keys', 929, 406], ['shell', 657, 432]],
    spots: [[907, 232]],
  },
  {
    contents: [['tin', 642, 416], ['duck', 926, 387], ['crab', 782, 513],
      ['glasses', 608, 287], ['camera', 767, 381], ['watch', 758, 265], ['shell', 927, 267]],
    spots: [[846, 323], [978, 218]],
  },
];

export const quiver = 0.7;
export const tip = { x: 1110, y: 197 };
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pressure = 0.68;

// Funnel the glove along the curved lower mandible as the pouch narrows.
const contour = [[570, 390], [610, 474], [695, 532], [775, 552], [835, 534],
  [915, 482], [975, 396], [1010, 271], [1052, 219], [1084, 202], [1110, 197]];
function confine(body) {
  body.x = clamp(body.x, contour[0][0], tip.x);
  const i = contour.findIndex(([x], i) => i > 0 && body.x <= x);
  const [x0, y0] = contour[i - 1];
  const [x1, y1] = contour[i];
  const floor = y0 + (y1 - y0) * (body.x - x0) / (x1 - x0);
  body.y = clamp(body.y, Math.min(249 - (body.x - 570) * .058, floor), floor);
}

export class Pouch {
  constructor(day = 0, play = () => {}, shuffle = false) {
    this.day = day;
    this.play = play;
    const { contents, spots } = days[day];
    this.spots = spots.map(([x, y]) => ({ x, y }));
    this.photos = contents.slice(0, 3).map(([id]) => id);
    const ids = contents.map(([id]) => id);
    if (shuffle) {
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    this.lumps = contents.map(([, x, y], i) => ({
      id: ids[i], x, y, rest: { x, y }, vx: 0, vy: 0, known: false, detail: 0, press: 0,
    }));
    this.aim = { ...this.lumps[0].rest };
    this.found = [];
    this.time = 0;
    this.heat = 0;
    this.down = false;
    this.warning = false;
    this.ended = null;
    this.held = null;
    this.resting = null;
    this.returned = null;
    this.hitRadius = 62;
  }

  get hot() {
    return this.held && this.spots.some(p => distance(p, this.held) < 69);
  }

  get match() {
    return this.held?.known && this.photos.includes(this.held.id);
  }

  get near() {
    if (this.resting) return this.resting;
    let best = null, range = this.hitRadius;
    for (const lump of this.lumps) {
      const d = distance(lump, this.aim);
      if (d < range) {
        best = lump;
        range = d;
      }
    }
    return best;
  }

  move(x, y) {
    if (this.ended) return;
    this.resting = null;
    this.aim.x = x;
    this.aim.y = y;
    if (this.down && !this.held) this.grab();
  }

  hop(direction) {
    if (this.down || this.ended) return;
    const row = [...this.lumps].sort((a, b) => a.rest.x - b.rest.x);
    const i = row.indexOf(this.near);
    const n = row.length;
    const next = row[i < 0 ? (direction > 0 ? 0 : n - 1) : (i + direction + n) % n];
    this.move(next.x, next.y);
  }

  press() {
    if (this.down || this.ended) return;
    this.down = true;
    this.grab();
  }

  grab() {
    this.held = this.near;
    this.resting = null;
    if (!this.held) return;
    this.held.press = 0;
    this.held.sounded = false;
    this.held.vx = this.held.vy = 0;
    this.play('press');
  }

  release() {
    if (this.held) {
      const h = this.held;
      if (this.match) {
        h.rest = { x: h.x, y: h.y };
        this.resting = h;
      }
      this.aim = { x: h.x, y: h.y };
      this.play('lift');
    }
    this.down = false;
    this.held = null;
  }

  advance(dt) {
    // Bound spring integration steps, not the clock: slow frames still count.
    while (dt > 0 && !this.ended) {
      const step = Math.min(1 / 90, dt);
      this.time += step;
      this.step(step);
      dt -= step;
    }
    this.time += dt;
  }

  step(dt) {
    const h = this.held;
    let movement = 0;
    if (h) {
      h.press += dt;
      h.detail = Math.min(1, h.detail + dt / (h.known ? .2 : pressure));
      if (h.press >= .16 && !h.sounded) {
        this.play(h.id);
        h.sounded = true;
      }
      if (h.detail === 1) h.known = true;
      if (this.match && !this.warning && h.detail === 1) {
        const dx = this.aim.x - h.x, dy = this.aim.y - h.y;
        const oldX = h.x, oldY = h.y;
        // The membrane gives a little under the finger, then resists a fast pull.
        const speed = 244 - this.day * 12;
        h.x += clamp(dx * 13, -speed, speed) * dt;
        h.y += clamp(dy * 13, -speed, speed) * dt;
        confine(h);
        movement = Math.hypot(h.x - oldX, h.y - oldY);
      }
      this.heat += dt * (.265 + .029 * this.day + (this.hot ? .205 : 0)) + movement * .00029;
      if (!this.warning && this.heat >= quiver) {
        this.warning = true;
        this.play('quiver');
      }
      if (this.heat >= 1) {
        this.heat = 1;
        this.ended = 'laugh';
        this.spilled = [...this.lumps.map(l => l.id), ...this.found];
        this.found = [];
        this.lumps = [];
        this.endTime = this.time;
        this.down = false;
        this.held = null;
        this.play('laugh');
        return;
      }
      if (!this.warning && this.match && h.x >= tip.x - 30) {
        this.found.push(h.id);
        this.lumps.splice(this.lumps.indexOf(h), 1);
        this.returned = { id: h.id, time: this.time };
        this.down = false;
        this.held = null;
        this.heat *= .42;
        if (this.found.length === this.photos.length) {
          this.ended = 'won';
          this.endTime = this.time;
        }
        this.play(this.ended ? 'won' : 'bell');
        return;
      }
    } else {
      this.heat = Math.max(0, this.heat - .84 * dt);
      if (this.heat < .48) this.warning = false;
    }

    for (const lump of this.lumps) {
      if (lump === h) continue;
      lump.detail = Math.max(0, lump.detail - dt * 1.9);
      let ax = (lump.rest.x - lump.x) * 46, ay = (lump.rest.y - lump.y) * 46;
      for (const b of this.lumps) {
        if (b === lump) continue;
        const d = distance(lump, b);
        if (d >= 113) continue;
        const force = (113 - d) * (b === h ? 106 : 50) / Math.max(1, d);
        ax += (lump.x - b.x) * force;
        ay += (lump.y - b.y) * force;
      }
      const gap = distance(lump, this.aim);
      if (!h && gap < 105) {
        ax += (this.aim.x - lump.x) * (105 - gap) * .22;
        ay += (this.aim.y - lump.y) * (105 - gap) * .22;
      }
      lump.vx += (ax - 11 * lump.vx) * dt;
      lump.vy += (ay - 11 * lump.vy) * dt;
      lump.x += lump.vx * dt;
      lump.y += lump.vy * dt;
      confine(lump);
    }
    // Keep the glove on its last match as neighbouring lumps settle. A new
    // pointer position, arrow movement or hop explicitly breaks contact.
    if (this.resting) {
      this.aim.x = this.resting.x;
      this.aim.y = this.resting.y;
    }
  }
}
