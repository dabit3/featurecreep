const scale = [262, 330, 392, 294, 349, 440];

export class Speaker {
  enabled = false;

  toggle() {
    if (!window.AudioContext) return;
    this.ctx ??= new AudioContext();
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx.resume();
      this.note(440, 880, .13);
    } else this.ctx.suspend();
  }

  note(from, to, duration, delay = 0, type = 'sine', volume = .09) {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const voice = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(from, t);
    voice.frequency.exponentialRampToValueAtTime(to, t + duration * .8);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + .006);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    voice.connect(envelope).connect(this.ctx.destination);
    voice.start(t);
    voice.stop(t + duration);
  }

  play({ kind, ink }) {
    if (!this.enabled) return;
    const tone = scale[ink] || 524;
    if (kind === 'jump') this.note(195, 790, .23, 0, 'triangle');
    if (kind === 'land') this.note(151, 48, .12);
    if (kind === 'steal') {
      this.note(tone / 2, tone * 5, .37, 0, 'triangle', .15);
      this.note(tone * 3, tone * 2, .3, .14);
    }
    if (kind === 'build' || kind === 'restored') {
      const win = kind === 'restored';
      const chord = win ? [1, 1.25, 1.5, 2, 2.5, 3, 4] : [1, 1.5, 2, 3];
      chord.forEach((ratio, i) => this.note(tone * ratio, tone * ratio, win ? 1.1 : .38, i * (win ? .1 : .055)));
    }
    if (kind === 'fall' || kind === 'bump') this.note(205, 42, .33, 0, 'sawtooth', .04);
    if (kind === 'deleted') {
      this.note(330, 28, .92, 0, 'sawtooth', .065);
      this.note(122, 23, 1.45, 0, 'triangle', .14);
    }
  }
}
