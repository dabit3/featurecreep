export const districts = [
  { name: 'Lantern Quay', scene: 'lagoon', words: ['BRIDGE', 'BOAT'] },
  { name: 'Market Row', scene: 'market', words: ['CART', 'RAMP', 'PLANE'] },
  { name: 'Midnight Pier', scene: 'midnight', words: ['BRIDGE', 'BOAT', 'TRAM', 'RAMP'] },
];

export const clamp = n => Math.max(0, Math.min(1, n));
export const ease = n => n * n * (3 - 2 * n);

const latchAt = 0.4;
const cycle = 0.85;
const travelTime = { BRIDGE: 1.75, CART: 1.55, BOAT: 2.2, RAMP: 1.35, TRAM: 1.95, PLANE: 1.75 };

export class Crossing {
  constructor(index = 0, sound = () => {}) {
    this.index = index;
    this.route = districts[index];
    this.sound = sound;
    this.grabs = 3;
    this.leg = 0;
    this.hero = 0;
    this.moving = false;
    this.time = 0;
    this.started = false;
    this.result = '';
    this.reason = '';
    this.phase = 'ready';
    this.elapsed = 0;
    this.position = this.aim = 0;
    this.travel = 0;
    this.missing = -1;
    this.held = '';
    this.inserted = '';
    this.queued = false;
    this.lastStep = -1;
  }

  get source() { return this.route.words[this.leg]; }
  get goal() { return this.route.words[this.leg + 1]; }
  get right() { return this.inserted + this.goal.slice(1); }
  get slot() { return this.source.length + 3; }
  get built() { return this.right === this.goal; }
  get canCross() {
    if (this.result || this.moving || this.phase === 'slide' || this.phase === 'fall') return false;
    return this.hero === 0 ? this.missing < 0 : this.hero === 1 && this.built;
  }
  get free() { return this.phase === 'ready' && !this.result && !this.built; }
  get pan() { return this.phase === 'slide' ? ease(clamp(this.elapsed / 0.8)) : 0; }

  get extension() {
    if (!['pick', 'place'].includes(this.phase)) return 0;
    return ease(clamp(Math.min(this.elapsed, cycle - this.elapsed) / 0.36));
  }

  setPhase(name) {
    this.phase = name;
    this.elapsed = 0;
  }

  cross() {
    if (!this.canCross) return;
    this.started = this.moving = true;
    this.sound('go');
  }

  steer(direction) {
    const next = this.held ? (direction > 0 ? this.slot : this.missing)
      : Math.max(0, Math.min(this.source.length - 1, this.aim + direction));
    this.select(next);
  }

  select(stop) {
    if (!this.free || stop === this.aim) return;
    if (this.held ? stop !== this.slot && stop !== this.missing :
      !Number.isInteger(stop) || stop < 0 || stop >= this.source.length) return;
    this.aim = stop;
    this.origin = this.position;
    this.queued = false;
    this.travel = this.duration = 0.12 + Math.abs(this.aim - this.position) * 0.054;
    this.sound('move', this.duration);
  }

  press(stop = this.aim) {
    if (!this.free) return;
    this.select(stop);
    if (stop !== this.aim) return;
    this.started = true;
    if (this.travel) {
      this.queued = true;
      return;
    }
    this.setPhase(this.held ? 'place' : 'pick');
    this.sound('motor');
  }

  latch() {
    this.sound('clack');
    if (this.phase === 'pick') {
      this.grabs--;
      this.missing = this.aim;
      this.held = this.source[this.missing];
      if (this.moving && this.hero < 1) {
        this.moving = false;
        this.setPhase('fall');
      }
    } else {
      if (this.aim === this.slot) this.inserted = this.held;
      else this.missing = -1;
      this.held = '';
      if (this.inserted) this.sound(this.built ? 'launch' : 'miss');
    }
  }

  finish(won, reason = '') {
    this.moving = false;
    this.result = won ? 'won' : 'lost';
    this.reason = reason;
    this.setPhase('result');
    this.sound(this.result);
  }

  checkGrabs(reason) {
    if (!this.grabs) this.finish(false, reason + ' No grabs left.');
  }

  tick(dt) {
    this.elapsed += dt;
    if (this.result) return;
    if (this.started) this.time += dt;

    // Test the traveler's position at the instant the jaws close, not on button down.
    if (this.moving) {
      const word = this.hero < 1 ? this.source : this.goal;
      const end = Math.floor(this.hero) + 1;
      this.hero = Math.min(end, this.hero + dt / travelTime[word]);
      if (word === 'BRIDGE' && Math.floor(this.hero * 12) !== this.lastStep) {
        this.lastStep = Math.floor(this.hero * 12);
        this.sound('step');
      }
      if (this.hero === end) {
        this.moving = false;
        if (end === 1) this.sound('safe');
        else if (this.leg + 2 === this.route.words.length) this.finish(true);
        else if (!this.grabs) this.finish(false, 'Another canal lies ahead. No grabs left.');
        else this.setPhase('slide');
      }
    }
    if (this.travel) {
      this.travel = Math.max(0, this.travel - dt);
      this.position = this.origin + (this.aim - this.origin) * ease(1 - this.travel / this.duration);
      if (!this.travel && this.queued) {
        this.queued = false;
        this.press();
      }
    }

    const t = this.elapsed;
    if (this.phase === 'pick' || this.phase === 'place') {
      if (t >= latchAt && t - dt < latchAt) this.latch();
      if (t < cycle) return;
      if (this.built && !this.hero) this.finish(false, 'The ' + this.source + ' vanished before you crossed. Cross first!');
      else if (this.inserted && !this.built) this.setPhase('reject');
      else {
        this.setPhase('ready');
        if (!this.held && !this.built) this.checkGrabs('You put the letter back.');
      }
    } else if (this.phase === 'fall' && t >= 0.85) {
      this.finish(false, 'The ' + this.source + ' vanished underfoot. Reach the pier first!');
    } else if (this.phase === 'reject' && t >= 1.15) {
      this.checkGrabs(this.right + ' can’t cross the canal.');
      if (this.result) return;
      this.inserted = '';
      const back = this.missing;
      this.missing = -1;
      this.setPhase('ready');
      this.select(back);
    } else if (this.phase === 'slide' && t >= 0.8) {
      this.hero = 1;
      this.leg++;
      this.missing = -1;
      this.inserted = '';
      this.position = this.aim = 0;
      this.setPhase('ready');
      this.sound('safe');
    }
  }

  advance(seconds) {
    // Substeps keep the latch and the crossing in sync on slower frames.
    while (seconds > 0) {
      if (this.result || this.phase === 'ready' && !this.moving && !this.travel) {
        this.tick(seconds);
        return;
      }
      const dt = Math.min(seconds, 1 / 120);
      this.tick(dt);
      seconds -= dt;
    }
  }

  get instruction() {
    if (this.result) return '';
    if (this.phase === 'fall') return 'The crossing is gone!';
    if (this.phase === 'slide') return 'Next canal…';
    if (this.inserted && !this.built) return this.right === 'GOAT' ?
      'A goat won’t float! Try a different letter.' : this.right + ' won’t get you across. Try again.';
    if (this.hero < 1 && this.missing >= 0) return this.built ? 'The first crossing is gone!' :
      'Put the letter back. You still need the ' + this.source + '!';
    if (this.moving) return this.hero < 1 ? 'Wait for the middle pier…' : 'Across the canal!';
    if (!this.hero) return this.source === 'BRIDGE' ? 'Cross the bridge before stealing its B.' : 'Ride the cart before taking a letter.';
    if (this.built) return { BOAT: 'Boat launched! Cross to the far side.', RAMP: 'Jump the canal! Hit Cross.',
      TRAM: 'All aboard! Take the tram across.', PLANE: 'Ready for takeoff. Fly across!' }[this.goal];
    if (this.held) return this.aim === this.slot ? 'Drop ' + this.held + ' in front of ' + this.right + '.' :
      'Steer right or tap ' + this.right + ' to drop ' + this.held + '.';
    if (this.index === 0) return 'Grab the B in BRIDGE to turn OAT into BOAT.';
    return 'What can you add to ' + this.right + ' to get across?';
  }
}
