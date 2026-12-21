export const seal = 0.85;

// Shots, their sound beds and the meter share one film clock.
const shots = {
  clock:   { name: 'Ticking clock', length: 2.3, quiet: true },
  chase:   { name: 'Car chase', length: 3.2 },
  whisper: { name: 'A whisper', length: 2.8, quiet: true },
  storm:   { name: 'Thunder', length: 3.1 },
  stare:   { name: 'A long look', length: 2.3, quiet: true },
  blast:   { name: 'Explosion', length: 2.7 },
};
const reels = [
  ['clock', 'chase', 'whisper', 'storm', 'stare', 'blast'],
  ['stare', 'blast', 'clock', 'storm', 'whisper', 'chase'],
];
const clamp = x => Math.min(1, Math.max(0, x));

export class Showing {
  constructor(late = false) {
    this.late = late;
    this.time = this.phaseTime = this.shotTime = this.shotIndex = 0;
    this.phase = 'pull';
    this.progress = this.anger = this.shushes = this.hiss = 0;
    this.held = this.regrip = false;
    this.tension = this.exposure = 0;
    this.events = [];
  }

  get level() { return this.progress < 1 ? 1 : 2; }
  get reel() { return reels[(this.level - 1) ^ Number(this.late)]; }
  get shot() { return this.reel[this.shotIndex]; }
  get scene() { return shots[this.shot]; }
  get duration() { return this.scene.length * (this.late && !this.scene.quiet ? 0.68 : 1); }
  get remaining() { return this.duration - this.shotTime; }
  get coverLength() { return this.late ? 2.05 : 2.85; }
  get covered() { return this.shushes === 2 && this.hiss > 0; }
  get missed() { return this.shushes === 2 && !this.covered && this.level === 1; }
  get done() { return this.phase === 'out' || this.phase === 'won'; }
  get active() { return ['pull', 'seal', 'reach', 'bite'].includes(this.phase); }
  get working() { return this.active && this.held && !this.regrip && !(this.hiss > 0 && this.shushes === 1); }
  get movie() {
    const beat = Math.sin(this.shotTime * 13) * 0.047 + Math.sin(this.shotTime * 5) * 0.055;
    return this.scene.quiet ? 0.15 + beat : Math.max(0.71, Math.min(0.95,
      0.81 + beat + 0.07 * Math.cos(this.shotTime * 3)));
  }
  get noise() {
    if (this.phase === 'seal') return 0.98;
    if (this.phase === 'bite') return 0.69;
    return this.level === 1 ? 0.43 + this.progress * 0.2 : 0.54;
  }
  get safe() { return this.covered || this.movie >= this.noise; }
  get percent() {
    return Math.floor(100 * (this.level === 1 ? this.progress : this.progress - 1) + 1e-6);
  }

  hold(down) {
    this.held = down;
    if (!down) this.regrip = false;
  }

  enter(phase) {
    this.phase = phase;
    this.phaseTime = 0;
    this.events.push(phase);
  }

  warn() {
    this.shushes++;
    this.anger = this.exposure = 0;
    this.hiss = this.shushes === 2 ? this.coverLength : 1.2;
    this.events.push('shush');
    if (this.shushes === 2) this.regrip = this.held;
    if (this.shushes === 3) this.enter('out');
  }

  advance(seconds) {
    // Split at a small bound so a slow frame can't skip a short shush or bite.
    for (let left = seconds; left > 0 && !this.done; left -= 1 / 120) {
      this.step(Math.min(1 / 120, left));
    }
    return this.events.splice(0);
  }

  step(dt) {
    this.time += dt;
    this.phaseTime += dt;
    if (this.phase !== 'open' && this.phase !== 'swallow') {
      this.shotTime += dt;
      if (this.shotTime >= this.duration) {
        this.shotTime -= this.duration;
        this.shotIndex = (this.shotIndex + 1) % this.reel.length;
        this.events.push('cut');
      }
    }
    const wasCovered = this.covered;
    this.hiss = Math.max(0, this.hiss - dt);
    if (wasCovered && this.missed) {
      this.progress = Math.min(this.progress, seal);
      this.regrip = false;
      this.events.push('miss');
    }
    this.tension += (Number(this.working) - this.tension) * (1 - Math.exp(-dt * 15));
    if (this.phase === 'open' && this.phaseTime >= 1.9) {
      this.shotTime = this.shotIndex = this.hiss = 0;
      this.enter('reach');
      this.events.push('cut');
    } else if (this.phase === 'lift' && this.phaseTime >= 0.56) {
      this.enter('bite');
    } else if (this.phase === 'swallow' && this.phaseTime >= 1.25) {
      this.enter('won');
    }
    if (!this.working) {
      this.exposure = 0;
      this.anger = Math.max(0, this.anger - dt * 0.34);
      return;
    }
    if (!this.safe) {
      this.exposure += dt;
      const excess = this.noise - this.movie;
      this.anger += dt * (this.phase === 'seal' ? 0.83 : 0.49 + 0.93 * excess) * (this.late ? 1.22 : 1);
      if (this.anger >= 1) {
        this.warn();
        return;
      }
    } else {
      this.exposure = 0;
      this.anger = Math.max(0, this.anger - dt * 0.2);
    }

    if (this.phase === 'pull') {
      this.progress = Math.min(seal, this.progress + dt * (this.safe ? 0.153 : 0.077));
      if (this.progress >= seal) this.enter('seal');
    } else if (this.phase === 'seal' && this.covered) {
      this.progress = Math.min(1, this.progress + dt * 0.19);
      if (this.progress >= 1) {
        this.regrip = true;
        this.hiss = 0;
        this.enter('open');
      }
    } else if (this.phase === 'reach') {
      this.progress = Math.min(1.4, this.progress + dt * 0.235);
      if (this.progress >= 1.4) {
        this.regrip = true;
        this.enter('lift');
      }
    } else if (this.phase === 'bite') {
      const last = this.progress;
      this.progress = Math.min(2, this.progress + dt * 0.26);
      for (const mark of [1.49, 1.69, 1.86]) {
        if (last < mark && this.progress >= mark) {
          this.events.push('crunch');
          if (!this.safe) {
            this.anger += 0.36;
            if (this.anger >= 1) return this.warn();
          }
        }
      }
      if (this.progress >= 2) this.enter('swallow');
    }
  }
}

export function direction(game) {
  const { phase, held, safe, working, shushes, remaining } = game;
  if (phase === 'open') return ['Bag open!', 'Level 2  ·  Eat one chip', 'go'];
  if (phase === 'lift') return ['Just one…', 'Release before you bite', 'wait'];
  if (phase === 'swallow') return ['Gulp!', 'Nobody heard that… right?', 'go'];
  if (game.missed) return ['Missed the cover', 'Retry, or risk a third shush', 'danger'];
  if (game.hiss > 0 && shushes === 1) {
    return ['First warning', phase === 'seal' ? 'Tug again when he stops' : 'Save his next shush for 85%', 'wait'];
  }
  if (game.covered) {
    if (game.regrip) return ['Release now!', 'Grip again under his shush', 'cover'];
    return [phase === 'seal' ? 'Hold to rip!' : 'Hold to pull!', 'His shush masks the rip', 'cover'];
  }
  if (phase === 'seal') {
    return [shushes ? 'Hold for shush #2' : 'Hold to annoy him', 'Only his second shush can hide the rip', 'bait'];
  }
  const action = phase === 'pull' ? 'pull' : phase === 'reach' ? 'reach in' :
    game.progress < 1.49 ? 'bite' : 'chew';
  if (game.regrip) return ['Release to bite', 'Wait for a loud moment', 'wait'];
  if (!safe) return [held ? 'Let go!' : 'Wait for noise',
    held ? 'He can hear you' : 'Hold to ' + action + ' when it gets loud', held ? 'danger' : 'wait'];
  if (remaining < 0.32) return ['Let go!', 'Quiet scene coming', 'wait'];
  return ['Hold to ' + action, working ? 'The movie is covering you' : 'Loud enough now', 'go'];
}
