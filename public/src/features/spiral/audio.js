export class StairSounds {
  enabled = false;
  paused = false;
  voices = new Set();

  toggle() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      this.ctx = new Audio();
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
    }
    this.enabled = !this.enabled;
    this.sync();
    if (this.enabled) this.play('bell');
    return this.enabled;
  }

  sync() {
    if (!this.ctx) return;
    const live = this.enabled && !this.paused;
    this.output.gain.value = live ? .52 : 0;
    if (!live) {
      for (const source of this.voices) source.stop();
      this.voices.clear();
    }
    if (live) this.ctx.resume().catch(() => {});
    else this.ctx.suspend().catch(() => {});
  }

  tone(shape, hz, end, length, loudness, delay = 0) {
    const at = this.ctx.currentTime + delay;
    const wave = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    wave.type = shape;
    wave.frequency.setValueAtTime(hz, at);
    wave.frequency.exponentialRampToValueAtTime(end, at + length);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.linearRampToValueAtTime(loudness, at + .008);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
    wave.connect(envelope).connect(this.output);
    this.voices.add(wave);
    wave.onended = () => this.voices.delete(wave);
    wave.start(at);
    wave.stop(at + length);
  }

  play(event, pitch = 1) {
    if (!this.enabled || this.paused) return;
    if (event === 'turn') {
      this.tone('triangle', 118 * pitch, 78, .21, .19);
      this.tone('sine', 810 * pitch, 405, .08, .046, .026);
      this.tone('triangle', 205, 290 * pitch, .18, .065, .07);
    } else if (event === 'bell') {
      for (const [n, f] of [659, 988].entries()) {
        this.tone('sine', f, f, .87, .24, .13 * n);
        this.tone('sine', f * 2.02, f * 2, .39, .07, .13 * n);
      }
    } else if (event === 'strain' || event === 'groan') {
      this.tone('triangle', 245, 86, .57, .21);
      this.tone('sawtooth', 96, 49, .28, .058);
    } else if (event === 'thud') {
      this.tone('sine', 147, 35, .49, .8);
      this.tone('triangle', 51, 28, .45, .31);
      this.tone('triangle', 377, 97, .33, .28, .057);
      this.tone('sine', 82, 40, .27, .23, .19);
    } else if (event === 'pop') {
      this.tone('sine', 138, 988, .32, .4);
      [392, 523, 659, 784, 1046, 1319, 1568].forEach((hz, i) => {
        this.tone('triangle', hz, hz * 1.001, .91, .24, .12 + i * .11);
        this.tone('sine', hz / 2, hz / 2, 1.24, .18, .12 + i * .11);
      });
    }
  }
}
