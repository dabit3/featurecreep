export const chambers = [
  { id: 'atrium', name: 'I. Atrium of Echoes', spans: [0, 4, 7, 13, 18], prize: 1000 },
  { id: 'hall', name: 'II. Hall of Twin Veils', spans: [0, 8, 14, 19, 23], prize: 2400 },
  { id: 'sanctum', name: 'III. Inner Sanctum', spans: [0, 6, 11, 21, 28], prize: 5000 },
];

const urns = [1, 2, 3, 4, 5];
const pairs = urns.flatMap(a => urns.filter(b => b > a).map(b => [a, b]));

export function deal(chamber, seed) {
  let value = 2166136261;
  for (const ch of chamber.id + ':' + seed) {
    value = Math.imul(value ^ ch.charCodeAt(0), 16777619);
  }
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = (value ^ (value >>> 16)) >>> 0;
  return {
    crown: 1 + (value >>> 3) % 5,
    masks: [1, 2, 4].map(bit => value & bit ? 'white' : 'black'),
  };
}

export function pointer(spans, [a, b], crown, mask) {
  const distance = n => Math.abs(spans[n - 1] - spans[crown - 1]);
  const aCloser = distance(a) < distance(b);
  return aCloser === (mask === 'white') ? a : b;
}

function candidates(spans, rows) {
  return urns.filter(n => rows.every(row =>
    !row.mask || row.point === pointer(spans, row.pair, n, row.mask)));
}

// A veiled pointer gives no evidence yet. Score each new pair against BOTH
// outcomes of the pending comparison, not against the actual hidden answer.
function partition(spans, possible, comparisons) {
  let groups = [possible];
  for (const pair of comparisons) {
    groups = groups.flatMap(group => pair.map(urn =>
      group.filter(n => pointer(spans, pair, n, 'white') === urn))).filter(group => group.length);
  }
  return groups.map(group => group.length);
}

export function advise(spans, rows) {
  const possible = candidates(spans, rows);
  if (possible.length === 1) return { possible };
  const pending = rows.filter(row => !row.mask).map(row => row.pair);
  if (rows.length === 3) return { possible, sizes: partition(spans, possible, pending) };

  // Minimize the largest remaining group; prefer adjacent, easy-to-read
  // comparisons when several pairs make equally strong cuts.
  const options = pairs.map(pair => {
    const sizes = partition(spans, possible, [...pending, pair]);
    return { pair, sizes, worst: Math.max(...sizes), width: pair[1] - pair[0] };
  });
  options.sort((a, b) => a.worst - b.worst || b.sizes.length - a.sizes.length || a.width - b.width);
  const { pair, sizes } = options[0];
  return { pair, sizes, possible };
}

export class Reading {
  #secret;
  rows = [];
  selected = [];
  claiming = false;
  result = null;

  constructor(chamber, secret) {
    this.chamber = chamber;
    this.#secret = secret;
  }

  get possible() { return candidates(this.chamber.spans, this.rows); }
  get paid() { return Boolean(this.rows[2]?.mask); }
  get prize() { return this.chamber.prize / (this.paid ? 2 : 1); }
  get canUnveil() { return this.rows.length === 3 && !this.paid && !this.result; }
  get ready() { return !this.result && this.selected.length === (this.claiming ? 1 : 2); }

  select(urn) {
    if (this.result || !urns.includes(urn)) return;
    if (this.selected.includes(urn)) this.selected = this.selected.filter(n => n !== urn);
    else this.selected = [...this.selected, urn].slice(this.claiming ? -1 : -2);
  }

  toggleClaim() {
    if (this.result || this.rows.length === 3) return;
    this.claiming = !this.claiming;
    this.selected = [];
  }

  confirm() {
    if (!this.ready) return;
    if (this.claiming) {
      const choice = this.selected[0];
      const { crown } = this.#secret;
      this.result = { choice, crown, won: choice === crown, prize: choice === crown ? this.prize : 0 };
    } else {
      const { masks, crown } = this.#secret;
      const i = this.rows.length;
      const pair = this.selected.slice().sort((a, b) => a - b);
      const point = pointer(this.chamber.spans, pair, crown, masks[i]);
      if (i) this.rows[i - 1].mask = masks[i - 1];
      this.rows.push({ pair, point, mask: null });
      if (i === 2) this.claiming = true;
    }
    this.selected = [];
  }

  unveil() {
    if (!this.canUnveil) return;
    this.rows[2].mask = this.#secret.masks[2];
    this.selected = [];
  }
}
