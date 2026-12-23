export const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const jobs = ['Ticket', 'Timber', 'Bridge', 'Crane', 'Trestle', 'Steps', 'Express'];
export const width = 1440;
export const dropTime = 0.52;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One grid unit is a pixel in the full-size model. Heights are above the station floor.
const span = (day, low, high, left = 0, right = 0) => ({
  day, x: 166 + day * 172 + left, end: 166 + (day + 1) * 172 - right, low, high,
});
const origin = { day: -1, x: 0, end: 166, low: 0, high: 0 };
const station = { day: 6, x: 1198, end: width, low: 0, high: 0 };
export const weeks = [
  {
    name: 'The Wednesday Bridge', roman: 'I',
    double: [],
    links: [{ from: 1, to: 2 }],
    track: [
      span(0, 0, 0), span(1, 0, 16), span(2, 16, 16),
      span(3, 16, -12), span(4, 14, 14, 32), span(5, 14, 0),
    ],
  },
  {
    name: 'Double-Pinned Thursday', roman: 'II',
    double: [3],
    links: [{ from: 1, to: 2, stamp: 0 }, { from: 3, to: 4, stamp: 2 }],
    track: [
      span(0, 0, 15), span(1, 33, 4, 20), span(2, 4, 4),
      span(3, 32, 32, 32), span(4, 32, 36), span(5, 8, 0, 40),
    ],
  },
  {
    name: 'Leap-Week Express', roman: 'III',
    double: [3, 4],
    links: [
      { from: 1, to: 2, stamp: 0 }, { from: 2, to: 3 },
      { from: 3, to: 4, stamp: 2 }, { from: 4, to: 5, stamp: 3 },
    ],
    track: [
      span(0, 0, -12), span(1, 25, 23, 48), span(2, 10, 10, 48),
      span(3, 45, 35, 44), span(4, 2, 12, 48), span(5, 46, 26, 40, 32),
    ],
  },
];

export const stride = 230;
export const hopSpeed = 415;
export const gravity = 1450;

export function surface(deck, x) {
  return deck.low + (deck.high - deck.low) * (x - deck.x) / (deck.end - deck.x);
}

export function needsHop(a, b) {
  return a.end < b.x || a.high !== b.low;
}

export class Timetable {
  constructor(week = 0, cue = () => {}) {
    this.week = week;
    this.plan = weeks[week];
    this.cue = cue;
    this.history = [];
    this.time = 0;
    this.phase = 'play';
    this.sheets = this.plan.track.map(({ day }) => ({
      pins: this.plan.double.includes(day) ? 2 : 1, side: 0, pulled: null, landed: false,
    }));
    this.player = { x: 92, y: 0, day: -1, facing: 1, speed: 0, vy: 0, walk: 0 };
    this.visited = -1;
    this.stamped = -10;
    this.notice = null;
    this.erased = [];
  }

  deck(day) {
    if (day === -1) return origin;
    if (day === 6) return station;
    if (this.sheets[day]?.landed && !this.erased.includes(day)) return this.plan.track[day];
  }

  // A second pin can keep the day on the wall while its first pin frees the next job.
  pending({ to, stamp }) {
    return this.sheets[to].pins === (this.plan.double.includes(to) ? 2 : 1) ||
      (stamp !== undefined && this.visited < stamp);
  }

  risk(day) {
    return this.sheets[day]?.pins === 1 &&
      this.plan.links.find(link => link.from === day && this.pending(link));
  }

  blocked(day) {
    return this.sheets[day - 1]?.pins === 2;
  }

  instruction({ to, stamp }) {
    if (this.sheets[to].pins === 2) return 'Pull one ' + days[to] + ' pin first.';
    if (this.sheets[to].pins && !this.plan.double.includes(to)) return 'Drop ' + days[to] + ' first.';
    return 'Step on ' + days[stamp] + ' to stamp the plans.';
  }

  pull(day, side = -1) {
    const sheet = this.sheets[day];
    if (this.phase !== 'play' || !sheet?.pins) return;
    if (this.blocked(day)) {
      this.notify('Pull one ' + days[day - 1] + ' pin to unlock ' + days[day] + '.');
      this.cue('latch', day);
      return;
    }
    const { time, sheets, player, visited, stamped } = this;
    this.history.push({
      time, sheets: sheets.map(page => ({ ...page })), player: { ...player }, visited, stamped,
    });
    this.notice = null;
    const broken = this.risk(day);
    sheet.unhooked = sheet.pins === 2 ? side : sheet.side;
    sheet.pins--;
    sheet.pulled = time;
    sheet.side = sheet.pins ? -side : 0;
    this.cue('pop', day);
    if (!broken) return;

    this.phase = 'erased';
    this.player.speed = 0;
    this.repair = this.instruction(broken);
    this.brokenAt = time;
    this.erased.push(broken.to);
    for (const link of this.plan.links) {
      if (this.erased.includes(link.from) && this.pending(link)) this.erased.push(link.to);
    }
    this.cue('erase');
  }

  notify(text) {
    this.notice = { text, until: this.time + 2.3 };
  }

  undo() {
    if (!this.history.length || !['play', 'erased'].includes(this.phase)) return;
    Object.assign(this, this.history.pop());
    this.phase = 'play';
    this.erased = [];
    this.notice = null;
    this.cue('undo');
  }

  jump(axis) {
    const p = this.player;
    if (this.phase !== 'play' || p.day === null) return;
    p.takeoff = p.day;
    p.safeX = p.x;
    p.day = null;
    p.facing = axis || p.facing;
    p.speed = p.facing * stride;
    p.vy = hopSpeed;
    this.notice = null;
    this.cue('hop');
  }

  arrive(deck) {
    const p = this.player;
    p.day = deck.day;
    p.y = surface(deck, p.x);
    p.vy = 0;
    if (p.day > this.visited) {
      this.visited = p.day;
      this.stamped = this.time;
      this.notice = null;
      this.cue('stamp', p.day);
    }
  }

  fly(dt, axis) {
    const p = this.player;
    if (axis) p.facing = axis;
    p.speed = stride * p.facing;
    p.x = clamp(p.x + p.speed * dt, 32, width - 32);
    const last = p.y;
    p.vy -= gravity * dt;
    p.y += p.vy * dt;
    if (p.vy > 0) return;
    for (let day = -1; day <= 6; day++) {
      const deck = this.deck(day);
      if (!deck || p.x < deck.x || p.x > deck.end) continue;
      const y = surface(deck, p.x);
      if (last >= y - 1 && p.y <= y) {
        this.arrive(deck);
        this.cue('land');
        return;
      }
    }
    if (p.y < -140) {
      p.x = p.safeX;
      p.speed = 0;
      this.arrive(this.deck(p.takeoff));
      this.notify('Back on solid paper. Hop from the edge.');
      this.cue('undo');
    }
  }

  walk(dt, axis) {
    const p = this.player;
    if (axis) p.facing = axis;
    p.speed += clamp(axis * stride - p.speed, -dt * 2300, dt * 2300);
    if (!p.speed) return;
    const deck = this.deck(p.day);
    const x = p.x + p.speed * dt;
    p.x = clamp(x, Math.max(32, deck.x), deck.end);
    if (p.x !== x) {
      const right = p.speed > 0;
      const next = this.deck(p.day + (right ? 1 : -1));
      if (!next || (right ? needsHop(deck, next) : needsHop(next, deck))) {
        p.speed = 0;
        return;
      }
      p.x = x;
      this.arrive(next);
    }
    p.y = surface(this.deck(p.day), p.x);
    const step = Math.floor(p.walk / 40);
    p.walk += Math.abs(p.speed) * dt;
    if (Math.floor(p.walk / 40) > step) this.cue('step');
  }

  tick(dt, axis = 0) {
    this.time += dt;
    this.sheets.forEach((sheet, i) => {
      if (sheet.pins || sheet.landed || this.time - sheet.pulled < dropTime) return;
      sheet.landed = true;
      this.cue('thump', i);
    });
    if (this.phase === 'departing' && this.time - this.boarded >= 1.8) this.phase = 'arrived';
    if (this.phase !== 'play') return;
    if (this.player.day === null) this.fly(dt, axis);
    else this.walk(dt, axis);
    if (this.player.day === 6 && this.player.x >= station.x + 57 && this.visited === 6) {
      this.phase = 'departing';
      this.boarded = this.time;
      this.cue('whistle');
    }
  }

  get hint() {
    if (this.phase === 'erased') return 'Undo. ' + this.repair;
    if (this.phase !== 'play') return 'All aboard the Sunday Express!';
    if (this.notice?.until > this.time) return this.notice.text;
    const p = this.player;
    const deck = this.deck(p.day);
    const next = this.deck(p.day + 1);
    if (deck && next && deck.end - p.x < 44 && needsHop(deck, next)) {
      return 'Hop right from the edge to ' + days[next.day] + '.';
    }
    if (this.sheets[0].pins) return 'Pull Monday’s pin. Walk to the Sunday train.';
    if (this.week && this.visited < 0) return 'Walk onto Monday to stamp the bridge plans.';
    for (const [day, sheet] of this.sheets.entries()) {
      if (!sheet.pins) continue;
      let risk = this.risk(day);
      if (risk) {
        while (!this.plan.double.includes(risk.to) && this.risk(risk.to)) risk = this.risk(risk.to);
        if (!this.sheets[risk.to].pins || this.plan.double.includes(risk.to)) return this.instruction(risk);
        return 'Drop ' + days[risk.to] + ' before pulling ' + days[risk.from] + '.';
      }
      if (day === 1) return 'Bridge secured. Pull Tuesday’s pin.';
      if (sheet.pins === 2) return 'Pull one ' + days[day] + ' pin to free ' + days[day + 1] + '.';
      if (this.plan.double.includes(day)) return 'Pull the last ' + days[day] + ' pin.';
      break;
    }
    if (this.sheets.some(s => s.pins)) return 'Drop the remaining days. Watch for gaps!';
    return 'Walk right and hop the gaps to catch the train.';
  }
}
