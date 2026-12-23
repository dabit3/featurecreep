// Station numbers stay put while their individual slips advance.
const tasks = {
  bread:    [0, 'Bread',    'Lay the sourdough'],
  jar:      [1, 'Jar',      'Open the mustard', true],
  mustard:  [1, 'Mustard',  'Spread mustard', true],
  pickles:  [2, 'Pickles',  'Pile on pickles', true],
  kraut:    [2, 'Kraut',    'Squeeze the kraut', true],
  tomato:   [2, 'Tomato',   'Stack tomatoes', true],
  oil:      [2, 'Oil',      'Drizzle olive oil', true],
  cheddar:  [3, 'Cheddar',  'Stack cheddar'],
  pastrami: [3, 'Pastrami', 'Fold pastrami'],
  swiss:    [3, 'Swiss',    'Add Swiss cheese'],
  lettuce:  [4, 'Lettuce',  'Add lettuce'],
  dressing: [4, 'Sauce',    'Pour the dressing', true],
  middle:   [4, 'Middle',   'Add middle bread'],
  top:      [5, 'Top',      'Cap with toast'],
  knife:    [5, 'Plate',    'Slice & plate', true],
};

function brief(name, seconds, clearance, fillings) {
  const steps = ['bread', 'jar', 'mustard', ...fillings, 'top', 'knife'].map(id => {
    const [station, label, action, messy = false] = tasks[id];
    return { id, station, label, action, messy, art: id === 'middle' ? 'bread' : id };
  });
  return { name, seconds, clearance, steps };
}

export const shifts = [
  brief('The Cubicle Club', 46, 1.8, ['pickles', 'cheddar', 'lettuce']),
  brief('The Dripping Reuben', 40, 1.3, ['kraut', 'pickles', 'dressing', 'pastrami', 'swiss']),
  brief('The Executive Dagwood', 36, 0.95, ['tomato', 'pickles', 'oil', 'pastrami', 'cheddar', 'middle', 'lettuce']),
];
export const jewels = ['emerald', 'ruby', 'sapphire'];
export const signing = [7.2, 2.6, 1, 0.5];
export const pryTime = 1.5;
export const rush = 1.4;
export const workTime = 0.75;

export class Shift {
  constructor(index, sound = () => {}) {
    this.index = index;
    this.brief = shifts[index];
    this.sound = sound;
    this.remaining = this.brief.seconds;
    this.started = false;
    this.phase = 'idle';
    this.done = [];
    this.station = 0;
    this.rings = [];
    this.prying = null;
    this.progress = 0;
    this.held = false;
    this.reach = 0;
  }

  get over() { return ['won', 'quit', 'time'].includes(this.phase); }
  get tooFancy() { return this.rings.length >= 2; }
  get refused() { return this.phase === 'approved' && this.tooFancy && this.step.messy; }
  get signTime() { return signing[this.rings.length]; }
  get step() { return this.at(this.station); }
  get next() { return this.brief.steps.find(step => !this.done.includes(step)); }
  get canUndo() { return !this.over && !this.prying && (this.phase !== 'idle' || !!this.done.length); }

  at(station) {
    return this.brief.steps.find(step => step.station === station && !this.done.includes(step));
  }

  available(step) {
    if (!step || this.over) return false;
    if (this.index === 2) return this.next === step;
    // The jar may be opened first. Fillings can be shuffled between spread and toast.
    if (step.id === 'jar' || step.id === 'bread') return true;
    if (step.station === 1 || step.station === 5) return this.next === step;
    return this.done.some(item => item.id === 'mustard');
  }

  select(station) {
    if (this.phase !== 'idle' || !this.at(station)) return false;
    this.station = station;
    return true;
  }

  ring(id) {
    if (this.over || this.prying || this.phase === 'making' ||
        (this.phase === 'approved' && this.held) || !jewels.includes(id)) return;
    this.started = true;
    if (this.rings.includes(id)) {
      this.cancelHold();
      this.prying = { id, elapsed: 0 };
      this.sound('pry');
    } else {
      this.rings.push(id);
      this.sound('ring');
      if (this.refused) this.sound('refuse');
    }
  }

  press() {
    if (this.over || this.prying || this.held) return;
    if (this.refused) return this.ring(this.rings.at(-1));
    if (this.phase === 'approved') return this.make();
    if (this.phase === 'idle') {
      if (!this.available(this.step)) return;
      this.started = true;
      this.phase = 'signing';
      this.sound('file');
    }
    if (this.phase === 'signing') this.held = true;
  }

  release() {
    if (this.held && this.phase === 'approved') this.make();
    this.cancelHold();
  }

  cancelHold() {
    this.held = false;
    this.reach = 0;
  }

  make() {
    this.phase = 'making';
    this.progress = 0;
    this.sound(this.step.id);
  }

  undo() {
    if (!this.canUndo) return;
    this.cancelHold();
    if (this.phase === 'idle') this.station = this.done.pop().station;
    this.phase = 'idle';
    this.progress = 0;
    this.sound('file');
  }

  finish(result) {
    if (this.over) return;
    this.cancelHold();
    this.prying = null;
    this.phase = result;
    this.sound(result);
  }

  // Consume real time up to the next boundary, not one transition per frame.
  // A late frame can include a stamp AND the entire hand-clearance window.
  advance(seconds) {
    if (!this.started) return;
    while (seconds > 0 && !this.over) {
      const signing = this.phase === 'signing';
      const making = this.phase === 'making';
      const crossing = this.phase === 'approved' && this.held;
      const duration = signing ? this.signTime / (this.held ? rush : 1) : workTime;
      const boundary = this.prying ? pryTime - this.prying.elapsed
        : crossing ? (1 - this.reach) * this.brief.clearance
        : signing || making ? (1 - this.progress) * duration : Infinity;
      const dt = Math.min(seconds, this.remaining, boundary);
      seconds -= dt;
      this.remaining -= dt;
      if (this.remaining < 1e-9) {
        this.remaining = 0;
        return this.finish('time');
      }
      if (this.prying) this.prying.elapsed += dt;
      else if (crossing) this.reach += dt / this.brief.clearance;
      else if (signing || making) this.progress += dt / duration;
      if (dt + 1e-9 < boundary) break;
      if (this.prying) {
        this.rings.splice(this.rings.indexOf(this.prying.id), 1);
        this.prying = null;
        this.sound('ring');
      } else if (crossing) {
        this.finish('quit');
      } else if (signing) {
        this.phase = 'approved';
        this.progress = 1;
        this.sound('stamp');
        if (this.refused) {
          this.cancelHold();
          this.sound('refuse');
        }
      } else if (making) {
        this.done.push(this.step);
        this.progress = 0;
        if (!this.next) return this.finish('won');
        this.station = this.next.station;
        this.phase = 'idle';
      }
    }
  }
}
