export class Sound {
  enabled = false;

  toggle() {
    this.audio ??= new AudioContext();
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.audio.resume();
      this.tone(440, 840, .16);
    } else {
      this.audio.suspend();
    }
    return this.enabled;
  }

  tone(start, end, duration, gain = .06, delay = 0, wave = 'sine') {
    const ctx = this.audio;
    const osc = ctx.createOscillator();
    const volume = ctx.createGain();
    const at = ctx.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(start, at);
    osc.frequency.exponentialRampToValueAtTime(end, at + duration);
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(gain, at + .009);
    volume.gain.exponentialRampToValueAtTime(.0001, at + duration);
    osc.connect(volume).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration);
  }

  play(event) {
    if (!this.enabled) return;
    switch (event) {
      case 'start': this.tone(110, 450, .43, .08, 0, 'triangle'); break;
      case 'lift':
      case 'next':
        this.tone(320, 1100, .62);
        this.tone(210, 445, .79, .07, .07);
        break;
      case 'tick': this.tone(690, 680, .07, .04); break;
      case 'ready': this.tone(1060, 1530, .18, .095); break;
      case 'thrust':
        this.tone(470, 44, .44, .105, 0, 'triangle');
        this.tone(890, 210, .22, .04);
        break;
      case 'click':
        this.tone(1820, 105, .057, .07, 0, 'square');
        this.tone(2140, 75, .046, .047, .069, 'square');
        break;
      case 'pass':
        [523, 659, 784, 1047].forEach((note, i) => this.tone(note, note, .46, .068, i * .092));
        break;
      case 'miss': this.tone(277, 103, .47, .08, 0, 'triangle'); break;
    }
  }
}
