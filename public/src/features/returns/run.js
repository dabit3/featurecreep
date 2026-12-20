export const floors = [
  {
    name: 'Grand Lobby', room: 'atrium', express: 2.1,
    map: [
      '...E...',
      '...#...',
      '#######',
      '#.....#',
      '#.###.#',
      '#######',
      '...S...',
    ],
  },
  {
    name: 'Silk & Satin', room: 'silk', express: 4,
    map: [
      '.E.....',
      '.##....',
      '..#.###',
      '..#.#.#',
      '###.#.#',
      '#...#.#',
      '#####.#',
      '......S',
    ],
  },
  {
    name: 'Tea Room', room: 'tea', express: 3.4,
    map: [
      '...E...',
      '...####',
      '......#',
      '..#####',
      '#####..',
      '#......',
      '#####..',
      '...#...',
      '...S...',
    ],
  },
  {
    name: 'Clockwork', room: 'clock', express: 3.55,
    map: [
      '......E',
      '##.####',
      '.#.#...',
      '.#.####',
      '.##...#',
      '..#.###',
      '..#.#..',
      '#####..',
      'S......',
    ],
  },
  {
    name: 'Fine China', room: 'china', express: 4.2,
    map: [
      '.E.......',
      '.##.#####',
      '..#.#...#',
      '..###.#.#',
      '......#.#',
      '#######.#',
      '#.....#.#',
      '###...###',
      '..##S....',
    ],
  },
  {
    name: 'Roof Garden', room: 'garden', express: 4.6,
    map: [
      '....E....',
      '#####.###',
      '#.....#.#',
      '###.###.#',
      '..#.#...#',
      '..###.###',
      '......#..',
      '#######..',
      '#...#....',
      'S...###..',
    ],
  },
];

export const directions = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export const gap = '.', footprint = 'S', lift = 'E';
export const stepTime = .18, slapTime = .25, claimTime = 2.4;

export class Run {
  constructor(floor) {
    this.floor = floor;
    this.width = floor.map[0].length;
    this.height = floor.map.length;
    this.cells = [...floor.map.join('')];
    this.position = this.cells.indexOf(footprint);
    this.exit = this.cells.indexOf(lift);
    this.status = 'ready';
    this.time = 0;
    this.steps = 0;
    this.returns = 0;
    this.shortcuts = 0;
    this.bridges = new Set();
    this.carrying = false;
    this.deadline = null;
    this.hop = null;
    this.events = [];
    this.stop();
  }

  get target() {
    return this.hop?.to ?? this.position;
  }

  get landingZones() {
    if (!this.carrying) return [];
    return Object.keys(directions).map(dir => this.neighbor(this.target, dir))
      .filter(i => this.cells[i] === gap);
  }

  neighbor(index, direction) {
    const [dx, dy] = directions[direction];
    const x = index % this.width + dx;
    const y = Math.floor(index / this.width) + dy;
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return -1;
    return y * this.width + x;
  }

  stop() {
    this.held = null;
    this.buffer = [];
    this.line = null;
  }

  press(direction, held = false) {
    this.line = null;
    this.held = held ? direction : null;
    if (!this.hop) this.depart(direction);
    else if (this.buffer.length < 2) this.buffer.push(direction);
  }

  // A click can request a straight run, never a route around a corner.
  aim(index) {
    const dx = index % this.width - this.target % this.width;
    const dy = Math.floor(index / this.width) - Math.floor(this.target / this.width);
    if ((dx && dy) || (!dx && !dy)) return null;
    return dx ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }

  walkTo(index) {
    this.stop();
    const direction = this.aim(index);
    if (!direction) return;
    this.line = { direction, end: index };
    if (!this.hop) this.depart(direction);
  }

  emit(kind, cell = this.position) {
    this.events.push({ kind, cell, time: this.time });
  }

  depart(direction) {
    if (this.status !== 'ready' && this.status !== 'running') return;
    const to = this.neighbor(this.position, direction);
    const slap = this.cells[to] === gap;
    if (to < 0 || (slap && !this.carrying)) {
      this.stop();
      this.emit(slap ? 'missing' : 'edge', to);
      return;
    }
    if (this.deadline !== null) {
      this.cells[this.position] = gap;
      this.bridges.delete(this.position);
      this.deadline = null;
      this.emit('remove');
    }
    this.status = 'running';
    if (slap) this.carrying = false;
    this.hop = {
      from: this.position, to, direction, slap,
      start: this.time, duration: slap ? slapTime : stepTime,
    };
    if (to === this.line?.end) this.line = null;
  }

  land() {
    this.position = this.hop.to;
    this.hop = null;
    this.steps++;
    const surface = this.cells[this.position];
    if (surface === lift) {
      this.status = 'won';
      this.carrying = false;
      this.emit('win');
      this.stop();
      return;
    }
    if (surface === footprint) {
      this.returns++;
      if (!this.buffer.length) this.held = null;
      this.emit(this.carrying ? 'full' : 'take');
      this.carrying = true;
      this.deadline = this.time + claimTime;
    } else {
      this.cells[this.position] = footprint;
      if (surface === gap) {
        this.shortcuts++;
        this.bridges.add(this.position);
      }
      this.emit(surface === gap ? 'slap' : 'land');
      if (surface === gap && !Object.keys(directions).some(dir => {
        const cell = this.neighbor(this.position, dir);
        return cell >= 0 && this.cells[cell] !== gap;
      })) {
        this.status = 'stranded';
        this.emit('stranded');
        this.stop();
        return;
      }
    }
    const next = this.buffer.shift() ?? this.line?.direction ?? this.held;
    if (next) this.depart(next);
  }

  // Resolve landings at their exact time even when a frame spans several hops.
  advance(seconds) {
    if (this.status !== 'running') return;
    const end = this.time + seconds;
    while (this.hop && this.hop.start + this.hop.duration <= end + 1e-9) {
      this.time = this.hop.start + this.hop.duration;
      this.land();
      if (this.status !== 'running') return;
    }
    if (this.deadline !== null && this.deadline <= end) {
      this.time = this.deadline;
      this.deadline = null;
      this.carrying = false;
      this.cells[this.position] = gap;
      this.bridges.delete(this.position);
      this.status = 'fell';
      this.emit('remove');
      this.emit('fall');
      this.stop();
    } else {
      this.time = Math.max(this.time, end);
    }
  }
}
