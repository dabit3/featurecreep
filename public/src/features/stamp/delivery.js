export const postcards = [
  {
    name: 'Harbor Rain', art: 'harbor', rule: 'Keep two adjoining corners for the wide puddle.',
    gaps: [
      { rows: ['..', '..'], left: 0, right: 1 },
      { rows: ['..', '.#'], left: 1, right: 0 },
      { rows: ['..', '..'], left: 1, right: 1 },
      { rows: ['.'], left: 0, right: 0 },
    ],
  },
  {
    name: 'Alpine Post', art: 'alpine', rule: 'Save the gold star for the last crossing.',
    gaps: [
      { rows: ['..', '..', '..'], left: 2, right: 1 },
      { rows: ['#.', '..', '..'], left: 1, right: 0 },
      { rows: ['.', '.', '.'], left: 1, right: 2 },
      { rows: ['*', '.'], left: 0, right: 0 },
    ],
  },
  {
    name: 'Midnight Express', art: 'night', rule: 'Match the gold stars on every crossing. Plan each tear.',
    gaps: [
      { rows: ['..', '..', '.*'], left: 1, right: 2 },
      { rows: ['*.', '.#', '..'], left: 1, right: 0 },
      { rows: ['..', '..', '.*'], left: 2, right: 2 },
      { rows: ['.', '*', '.'], left: 1, right: 1 },
    ],
  },
];

export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const without = (ids, id) => ids.filter(value => value !== id);
const on = (p, x, y) => p.x === x && p.y === y;
const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
const turns = [1, 3, 0, 2];

// Keep the original engraving's corner IDs as the paper turns and shrinks.
export function shape(ids, rotation) {
  const cells = ids.map(id => {
    let i = id;
    for (let r = 0; r < rotation; r++) i = turns[i];
    return { id, x: i % 2, y: i >> 1 };
  });
  const x0 = Math.min(...cells.map(c => c.x));
  const y0 = Math.min(...cells.map(c => c.y));
  for (const c of cells) {
    c.x -= x0;
    c.y -= y0;
  }
  return {
    cells,
    width: Math.max(0, ...cells.map(c => c.x + 1)),
    height: Math.max(0, ...cells.map(c => c.y + 1)),
  };
}

export function place(ids, { rotation, x, y }) {
  return shape(ids, rotation).cells.map(cell => ({ id: cell.id, x: cell.x + x, y: cell.y + y }));
}

// The path is also the snail's itinerary: no jumping diagonally or walking on a torn corner.
export function bridge(gap, cells) {
  const { rows, left, right } = gap;
  const tile = p => rows[p.y]?.[p.x];
  if (cells.some(p => !tile(p) || tile(p) === '#')) return null;
  if (rows.some(row => row.includes('*')) && !cells.some(p => p.id === 0 && tile(p) === '*')) return null;
  const start = cells.find(p => on(p, 0, left));
  if (!start) return null;
  const queue = [[start]];
  const seen = new Set([start]);
  for (const path of queue) {
    const tail = path.at(-1);
    if (on(tail, rows[0].length - 1, right)) return path;
    for (const next of cells) {
      if (!seen.has(next) && adjacent(tail, next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}

export function placements(gap, ids) {
  const moves = [];
  for (let rotation = 0; rotation < 4; rotation++) {
    const { width, height } = shape(ids, rotation);
    for (let y = 0; y <= gap.rows.length - height; y++) {
      for (let x = 0; x <= gap.rows[0].length - width; x++) {
        const pose = { rotation, x, y };
        if (bridge(gap, place(ids, pose))) moves.push(pose);
      }
    }
  }
  return moves;
}

// Only the remaining paper matters between crossings: the player can always turn it.
export function safeTears(gaps, ids) {
  if (gaps.length === 1) return ids;
  return ids.filter(id => {
    const rest = without(ids, id);
    return placements(gaps[1], rest).length && safeTears(gaps.slice(1), rest).length;
  });
}

export const corners = ['top left', 'top right', 'bottom left', 'bottom right'];
export const cornerName = ({ x, y }) => corners[2 * y + x];

function initial() {
  return {
    step: 0, phase: 'place', ids: [0, 1, 2, 3], rotation: 0,
    x: 0, y: 0, parked: true, scraps: [], selected: null,
  };
}

export class Delivery {
  constructor(card = postcards[0]) {
    this.card = card;
    this.state = initial();
    this.undoStack = [];
    this.plan();
  }

  get gap() { return this.card.gaps[this.state.step]; }
  get piece() { return shape(this.state.ids, this.state.rotation); }
  get cells() { return place(this.state.ids, this.state); }
  get path() { return this.state.parked ? null : bridge(this.gap, this.cells); }
  get canUndo() { return !!this.undoStack.length || !this.state.parked || !!this.state.rotation; }

  plan() {
    const { ids, step } = this.state;
    this.moves = placements(this.gap, ids);
    this.safe = safeTears(this.card.gaps.slice(step), ids);
  }

  get blocked() {
    if (this.state.phase === 'won' || (this.moves.length && this.safe.length)) return '';
    const { ids } = this.state;
    if (ids.length === 2 && !adjacent(...this.piece.cells)) return 'Diagonal scraps don’t touch.';
    if (!ids.includes(0)) return 'The gold star was torn off.';
    return 'The stars can’t line up with this shape.';
  }

  position(x, y) {
    if (this.state.phase !== 'place') return;
    const { width, height } = this.piece;
    this.state.x = clamp(Math.round(x), 0, this.gap.rows[0].length - width);
    this.state.y = clamp(Math.round(y), 0, this.gap.rows.length - height);
    this.state.parked = false;
  }

  rotate(direction = 1) {
    if (this.state.phase !== 'place') return;
    const s = this.state;
    s.rotation = (s.rotation + direction + 4) % 4;
    if (!s.parked) this.position(s.x, s.y);
  }

  select(id) {
    if (this.state.phase === 'peel' && this.state.ids.includes(id)) this.state.selected = id;
  }

  choose(direction) {
    const ordered = this.piece.cells.sort((a, b) => a.y - b.y || a.x - b.x);
    const i = ordered.findIndex(c => c.id === this.state.selected);
    this.select(ordered[(i + direction + ordered.length) % ordered.length].id);
  }

  move(dx, dy) {
    const s = this.state;
    if (s.phase === 'peel') {
      const cells = this.piece.cells;
      const prev = cells.find(c => c.id === s.selected);
      const next = cells.find(c => on(c, prev.x + dx, prev.y + dy));
      if (next) this.select(next.id);
      else this.choose(dx || dy);
    } else {
      this.position(s.x + dx, s.y + dy);
    }
  }

  advance() {
    const s = this.state;
    if (s.phase === 'won' || this.blocked) return false;
    if (s.phase === 'place') {
      if (!this.path) return false;
      this.state = { ...s, phase: 'cross' };
    } else if (s.phase === 'cross' && s.ids.length > 1) {
      const first = this.piece.cells.find(c => on(c, 0, 0)) ?? this.piece.cells[0];
      this.state = { ...s, phase: 'peel', selected: first.id };
    } else {
      const last = s.ids.length === 1;
      const id = last ? s.ids[0] : s.selected;
      const scrap = { ...this.cells.find(c => c.id === id), rotation: s.rotation };
      this.state = {
        ...s, step: s.step + (last ? 0 : 1), phase: last ? 'won' : 'place',
        scraps: [...s.scraps, scrap], ids: without(s.ids, id),
        parked: true, x: 0, y: 0, selected: null,
      };
      this.plan();
    }
    this.undoStack.push(s);
    return true;
  }

  undo() {
    this.state = this.undoStack.pop() ?? initial();
    this.plan();
  }

  hint() {
    const s = this.state;
    if (this.blocked) return { text: this.blocked + ' Undo the last peel.' };
    if (s.phase === 'won') return { text: 'Four crossings. No stamp left.' };
    if (s.phase === 'cross') return { text: 'Cross to the other bank before peeling.' };
    if (s.phase === 'peel') {
      const id = this.safe.includes(s.selected) ? s.selected : this.safe[0];
      const cell = this.piece.cells.find(c => c.id === id);
      const reason = s.ids.length === 3 ? 'Keep a straight pair.' :
        this.card.gaps.at(-1).rows.includes('*') ? 'Save the star.' : 'Leave this piece behind.';
      return { id, text: 'Peel ' + cornerName(cell) + '. ' + reason };
    }
    if (this.path) return { text: 'Both banks connect. Stick it down.' };
    const cost = p => Math.min(Math.abs(p.rotation - s.rotation), 4 - Math.abs(p.rotation - s.rotation)) * 4 +
      Math.abs(p.x - s.x) + Math.abs(p.y - s.y);
    const pose = this.moves.reduce((a, b) => cost(a) <= cost(b) ? a : b);
    const turn = (pose.rotation - s.rotation + 4) % 4;
    const tip = ['Tap the glowing outline.', 'Rotate right once.', 'Rotate twice.', 'Rotate left once (Q) or right three times.'][turn];
    return { pose, text: tip + (turn && turn !== 3 ? ' Match the outline.' : '') };
  }
}
