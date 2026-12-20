// Oscillators, filtered air and a pair of little brass collar bells.
export class Sound {
  enabled = false;

  toggle() {
    if (!window.AudioContext) return;
    this.ctx ??= new AudioContext();
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx.resume();
      this.play('catch');
    } else {
      this.ctx.suspend();
    }
  }

  tone(wave, from, to, duration, volume, delay = 0) {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    let source;
    if (wave === 'noise') {
      const air = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
      const data = air.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      source = ctx.createBufferSource();
      source.buffer = air;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + duration * .74);
      source.connect(gain);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(ctx.destination);
    source.start(start);
    source.stop(start + duration);
  }

  play(event) {
    if (!this.enabled) return;
    if (event === 'hit' || event === 'perfect') {
      this.tone('noise', 2800, 80, .35, .45);
      this.tone('sine', 235, 53, .28, .44);
      this.tone('triangle', 420, 1250, .22, .14);
      if (event === 'perfect') this.tone('sine', 1320, 1320, .36, .12, .08);
    } else if (event === 'drop') {
      this.tone('noise', 740, 1820, .54, .18);
      this.tone('triangle', 370, 164, .32, .09);
    } else if (event === 'catch') {
      this.tone('sine', 1760, 1760, .26, .064);
      this.tone('sine', 2690, 2690, .19, .033, .02);
      this.tone('sine', 2140, 2140, .32, .05, .09);
    } else if (event === 'fake') {
      this.tone('sine', 840, 2420, .33, .12);
      this.tone('sine', 2080, 1100, .28, .09, .18);
    } else if (event === 'impact') {
      this.tone('noise', 1450, 60, 1.1, .68);
      this.tone('sine', 118, 31, 1.4, .55);
    } else if (event === 'saved' || event === 'play') {
      const melody = event === 'play' ? [330, 494, 659] : [392, 494, 587, 784, 988, 1175, 1568];
      melody.forEach((hz, i) => this.tone('triangle', hz, hz, .5, .17, .09 * i));
    }
  }
}
