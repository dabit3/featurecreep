export class Sound {
  toggle() {
    if (!window.AudioContext) return false;
    if (!this.context) {
      const ctx = this.context = new AudioContext();
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.context.resume();
      this.bell();
    } else {
      this.context.suspend();
    }
    return this.enabled;
  }

  play(hz, gain, duration, delay = 0, wave = 'sine', end = hz) {
    if (!this.enabled) return;
    const ctx = this.context;
    const time = ctx.currentTime + delay;
    const amp = ctx.createGain();
    const hiss = wave === 'noise';
    const voice = hiss ? ctx.createBufferSource() : ctx.createOscillator();
    if (hiss) {
      voice.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      voice.connect(filter).connect(amp);
    } else {
      voice.type = wave;
      voice.frequency.setValueAtTime(hz, time);
      voice.frequency.exponentialRampToValueAtTime(end, time + duration);
      voice.connect(amp);
    }
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(gain, time + .009);
    amp.gain.exponentialRampToValueAtTime(.0001, time + duration);
    amp.connect(ctx.destination);
    voice.start(time);
    voice.stop(time + duration);
  }

  bell() {
    this.play(660, .13, 1);
    this.play(995, .08, .62);
    this.play(1744, .045, .29);
  }

  weld(clean) {
    this.play(83, .23, .27, 0, 'triangle', 36);
    this.play(4900, .26, .46, 0, 'noise');
    this.play(1650, .05, .33, .02);
    if (clean) this.play(1318, .07, .54, .13);
  }

  clack() {
    this.play(145, .11, .078, 0, 'triangle', 54);
    this.play(1170, .08, .1, .076, 'noise');
  }

  whistle() {
    for (const f of [370, 441, 560]) this.play(f * .92, .066, 1.5, 0, 'sine', f * 1.09);
    this.play(900, .12, .91, 0, 'noise');
  }

  launch() {
    this.play(168, .21, .95, 0, 'triangle', 29);
    this.play(510, .6, 1, 0, 'noise');
    this.play(240, .07, 1.2, .04, 'sine', 1300);
  }
}
