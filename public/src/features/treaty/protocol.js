export const bells = ['Single', 'Double', 'Triple', 'Spaced'];
export const rhythms = [[0], [0, .23], [0, .23, .46], [0, .69]];
export const staff = {
  page: { name: 'Page', kg: 50, cost: 10, cars: 'A' },
  clerk: { name: 'Clerk', kg: 70, cost: 12, cars: 'B' },
  porter: { name: 'Porter', kg: 110, cost: 18, cars: 'AB' },
};
export const firstCode = [2, 3, 1, 4];
export const stopCost = 2;
export const reserve = 86 + 3 * stopCost;
export const brakeCost = 6;
export const holdTime = .5;

export function newCode(previous) {
  const code = [...previous];
  for (let i = code.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [code[i], code[j]] = [code[j], code[i]];
  }
  if (code.every((floor, i) => previous[i] === floor)) code.push(code.shift());
  return code;
}

// One unit of travel is a floor. The final few centimetres are for levelling.
export function travelTime(floors) {
  return floors ? .68 + Math.abs(floors) * .32 : 0;
}

export class Treaty {
  constructor(code = firstCode, cue = () => {}) {
    this.code = code;
    this.cue = cue;
    this.phase = 'lobby';
    this.elapsed = this.time = this.trips = this.stop = this.hold = 0;
    this.duration = Infinity;
    this.limit = this.previousLimit = 120;
    this.required = reserve;
    this.changedAt = -1;
    this.levels = [0, 0];
    this.guest = 'page';
    this.signal = 1;
    this.floor = code[1] === 1 ? 2 : 1;
    this.notes = Array(4).fill(null);
    this.aboard = this.braked = this.holding = this.showNotes = false;
    const last = code[3] === this.floor ? 0 : 3;
    this.calls = [{ signal: 1 }, { floor: this.floor }, { signal: last }];
    this.lastTest = '';
  }

  get call() { return this.calls[this.stop]; }
  get done() { return this.phase === 'won' || this.phase === 'lost'; }
  get canSend() {
    return this.phase === 'lobby' ||
      (this.phase === 'answer' && this.signal !== null && this.floor !== null);
  }
  get canBrake() { return !this.braked && this.limit >= this.required + brakeCost; }
  get progress() { return Math.min(1, this.elapsed / this.duration); }

  accepts(car) {
    if (this.phase === 'lobby') return staff[this.guest].cars.includes(car);
    if (this.phase !== 'answer') return false;
    return car === 'A' ? this.call.signal === undefined : this.call.floor === undefined;
  }

  chooseGuest(guest) {
    if (this.phase !== 'lobby' || !Object.hasOwn(staff, guest)) return;
    this.guest = guest;
    this.lastTest = '';
    this.cue('switch');
  }

  choose(car, index) {
    if (!this.accepts(car) || !Number.isInteger(index) || index < 0 || index > 3) return;
    if (car === 'A') {
      this.signal = index;
      this.ring(index);
    } else {
      this.floor = index + 1;
      this.light(this.floor);
    }
    this.lastTest = '';
  }

  ring(signal) {
    this.chime = { signal, at: this.time };
    this.cue('ring', signal);
  }

  light(floor) {
    this.lamp = { floor, at: this.time };
    this.cue('floor', floor);
  }

  replay() {
    if (this.phase !== 'answer') return;
    if (this.call.signal !== undefined) this.ring(this.call.signal);
    else this.light(this.call.floor);
  }

  enter(phase, duration = Infinity) {
    this.phase = phase;
    this.elapsed = 0;
    this.duration = duration;
    this.holding = false;
    this.hold = 0;
  }

  board() {
    if (this.phase !== 'lobby') return;
    this.aboard = true;
    this.lastTest = '';
    this.signal = this.floor = null;
    this.cue('switch');
    this.enter('boarding', .87);
  }

  send() {
    if (!this.canSend) return;
    if (this.aboard) {
      this.showNotes = false;
      this.depart();
      return;
    }
    const guest = staff[this.guest];
    if (guest.kg > this.limit) {
      this.fail('Overload', `The ${guest.name} weighs ${guest.kg} kg. The limit is only ${this.limit} kg. Try a lighter passenger.`);
      return;
    }
    this.cue('switch');
    this.enter('boarding', .78);
  }

  depart() {
    const cars = this.aboard ? 'AB' : staff[this.guest].cars;
    const a = cars.includes('A') ? this.code[this.signal] : this.floor;
    const b = cars.includes('B') ? this.floor : a;
    if (cars.includes('A')) this.ring(this.signal);
    if (cars.includes('B')) this.light(this.floor);
    this.move('riding', [a, b]);
  }

  move(phase, targets) {
    this.targets = targets;
    const duration = Math.max(...targets.map((floor, i) => travelTime(floor - this.levels[i])));
    this.enter(phase, duration);
    if (duration) this.cue('motor', duration);
  }

  charge(kg) {
    this.previousLimit = this.limit;
    this.limit -= kg;
    this.changedAt = this.time;
    this.cue('click');
  }

  arrive() {
    this.levels = this.targets;
    const [a, b] = this.levels;
    if (!this.aboard) {
      this.trips++;
      this.charge(staff[this.guest].cost);
      const echo = this.signalFor(b);
      this.notes[this.signalFor(a)] = a;
      this.notes[echo] = b;
      this.light(a);
      this.ring(echo);
      this.lastTest = `${bells[this.signalFor(a)]} = floor ${a}` +
        (a !== b ? ` · ${bells[echo]} = floor ${b}` : '');
      this.enter('reading', 1.75);
      this.cue('doors');
    } else {
      this.required -= stopCost;
      this.charge(stopCost);
      if (a === b) this.matched();
      else {
        this.enter('split', this.canBrake ? 6 : 1.2);
        this.cue('alarm');
      }
    }
  }

  signalFor(floor) { return this.code.indexOf(floor); }

  request() {
    this.enter('answer');
    this.signal = this.call.signal ?? null;
    this.floor = this.call.floor ?? null;
    this.replay();
  }

  matched() {
    this.cue('match');
    this.enter('matched', .85);
  }

  brake(held) {
    if (this.phase !== 'split' || !this.canBrake) return;
    this.holding = held;
    if (!held) this.hold = 0;
  }

  correct() {
    this.braked = true;
    const destination = this.call.floor ?? this.code[this.call.signal];
    this.signal = this.signalFor(destination);
    this.floor = destination;
    this.cue('doors');
    this.move('correcting', [destination, destination]);
  }

  fail(title, reason) {
    this.failure = { title, reason };
    this.enter('lost');
    this.cue('loss');
  }

  advance() {
    switch (this.phase) {
      case 'boarding':
        this.cue('doors');
        this.enter('closing', .52);
        break;
      case 'closing':
        if (this.aboard) this.request();
        else this.depart();
        break;
      case 'riding':
        this.arrive();
        break;
      case 'reading':
        if (this.limit < reserve) {
          this.fail('Limit exhausted', `Only ${this.limit} kg left. Reserve 92 kg for the diplomats and their three stops. Make fewer test trips.`);
          return;
        }
        this.cue('doors');
        this.enter('returning', .46);
        break;
      case 'returning':
        this.move('descending', [0, 0]);
        break;
      case 'descending':
        this.levels = this.targets;
        this.cue('doors');
        this.enter('unloading', .92);
        break;
      case 'unloading':
        this.enter('lobby');
        break;
      case 'matched':
        if (this.stop === 2) {
          this.enter('opening', .8);
          this.cue('doors');
          this.cue('treaty');
        } else {
          this.stop++;
          this.request();
        }
        break;
      case 'split':
        this.cue('doors');
        this.enter('leaving', 1);
        break;
      case 'correcting':
        this.levels = this.targets;
        this.charge(brakeCost);
        this.matched();
        break;
      case 'leaving': {
        const [a, b] = this.levels;
        const why = this.braked ? 'The brake was already used.' :
          !this.canBrake ? 'Not enough spare capacity for the brake.' : 'Hold the brake before the doors open.';
        this.fail('Diplomat lost', `A stopped at ${a}, B at ${b}. A diplomat stepped out. ${why}`);
        break;
      }
      case 'opening':
        this.enter('won');
        break;
    }
  }

  step(dt) {
    // Advance to each boundary so a late frame can't skip a bell or charge twice.
    while (dt > 0) {
      const left = Math.min(dt, this.duration - this.elapsed, this.holding ? holdTime - this.hold : Infinity);
      this.elapsed += left;
      this.time += left;
      dt -= left;
      if (this.holding) this.hold += left;
      if (this.hold >= holdTime) this.correct();
      else if (this.elapsed >= this.duration) this.advance();
    }
  }
}
