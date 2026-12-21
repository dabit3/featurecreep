export const voyage = 75;
export const signingTime = 2.25;
export const names = ['Star', 'Heart', 'Moon', 'Fish', 'Bolt', 'Flower', 'Anchor', 'Shell', 'Quill'];
export const firstRoute = [2, 0, 5, 1, 6, 3, 7, 4];

export function shuffleRoute() {
  const route = [...firstRoute];
  for (let i = route.length - 1; i; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [route[i], route[j]] = [route[j], route[i]];
  }
  return route;
}

export class MailRun {
  constructor(route = firstRoute, emit = () => {}) {
    this.route = route;
    this.emit = emit;
    this.time = 0;
    this.note = 0;
    this.lastBeat = 0;
    this.nextBeat = 3.5;
    this.turn = null;
    this.signed = null;
    this.result = null;
    this.arms = route.map(box => ({ box, memory: null, partner: null, state: 'held' }));
  }

  get posted() {
    return this.arms.filter(a => a.state !== 'held').length + Number(this.result === 'won');
  }

  get safe() {
    return this.arms.filter(a => a.state === 'stamped').length;
  }

  get signing() {
    return this.signed !== null && this.time < this.signed + signingTime;
  }

  get progress() {
    return (this.time - this.lastBeat) / (this.nextBeat - this.lastBeat);
  }

  letter(id) {
    if (id === 7 && this.signed !== null && !this.signing && this.result !== 'won') return 8;
    const arm = this.arms[id];
    return arm.state === 'held' ? arm.box : null;
  }

  hook(id, other) {
    const a = this.arms[id];
    const b = this.arms[other];
    if (this.result || !a || !b || a === b || a.partner !== null || b.partner !== null) return;
    a.partner = other;
    b.partner = id;
    this.emit({ type: 'hook', id, other });
  }

  unhook(id) {
    const other = this.arms[id].partner;
    if (this.result || other === null) return;
    this.arms[other].partner = this.arms[id].partner = null;
    this.emit({ type: 'unhook', id, other });
  }

  post(id, box) {
    const arm = this.arms[id];
    if (this.result || !arm || arm.partner !== null || !names[box]) return;
    const letter = this.letter(id);
    if (letter === null) return;
    arm.memory = box;
    if (letter !== box) {
      this.emit({ type: 'miss', id, box, letter });
      return;
    }
    if (letter === 8) this.result = 'won';
    else arm.state = 'posted';
    this.emit({ type: 'post', id, box });
    if (this.result) this.emit({ type: 'won' });
  }

  beat() {
    this.note++;
    this.lastBeat = this.time;
    const reverse = this.turn !== null;
    this.emit({ type: 'note', note: this.note, reverse });
    for (const [id, arm] of this.arms.entries()) {
      if (arm.partner !== null) {
        // A skipped ebb note gives the clerk time to collect the letter.
        if (reverse && arm.state === 'posted') {
          arm.state = 'stamped';
          this.emit({ type: 'stamp', id, box: arm.box });
        }
      } else if (arm.memory !== null) {
        if (reverse && arm.state === 'posted') {
          arm.state = 'held';
          this.emit({ type: 'remove', id, box: arm.memory });
        } else {
          this.emit({ type: 'echo', id, box: arm.memory, reverse });
        }
      }
    }
    for (const [id, arm] of this.arms.entries()) {
      if (arm.partner !== null && id < arm.partner) this.emit({ type: 'release', id, other: arm.partner });
      arm.partner = null;
    }
    if (!reverse && (this.note === 5 || this.posted === 8)) {
      this.turn = this.time;
      this.emit({ type: 'turn' });
    }
    if (this.safe === 8 && this.signed === null) {
      this.signed = this.time;
      this.arms[7].memory = null;
      this.emit({ type: 'sign' });
    }
    this.nextBeat += !reverse && this.turn !== null ? 6 : reverse ? 4.5 : 3.5;
  }

  step(seconds) {
    if (this.result || seconds <= 0) return;
    const end = Math.min(voyage, this.time + seconds);
    while (this.nextBeat <= end && this.nextBeat < voyage) {
      this.time = this.nextBeat;
      this.beat();
    }
    this.time = end;
    if (end === voyage) {
      this.result = 'lost';
      this.emit({ type: 'lost' });
    }
  }
}

// All commands are single presses. A shifted digit need not be released
// as the same character, and physical QWERTY positions are never assumed.
export function command(event) {
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (/^[1-8]$/.test(key)) return { arm: Number(key) - 1 };
  if (/^[a-i]$/.test(key)) return { box: key.charCodeAt(0) - 97 };
  return { key };
}
