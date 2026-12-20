// Short, synthesized foley: the paper crackles proportionally to the pull,
// and wheel impacts are spaced in rail distance rather than in frame time.
export class Carriage {
  constructor() {
    this.enabled = false;
    this.lastTick = -1;
    this.lastRustle = 0;
  }

  toggle() {
    if (!this.context) {
      if (!window.AudioContext) return;
      const ctx = this.context = new AudioContext();
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const noise = this.noise.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = 2 * Math.random() - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.context.resume();
      this.chime(659);
    } else this.context.suspend();
  }

  sound(frequency, length, volume, { delay = 0, end, noise } = {}) {
    if (!this.enabled) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    gain.connect(ctx.destination);
    if (noise) {
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      source.connect(filter).connect(gain);
    } else {
      source.frequency.setValueAtTime(frequency, start);
      if (end) source.frequency.exponentialRampToValueAtTime(end, start + length);
      source.connect(gain);
    }
    source.start(start);
    source.stop(start + length);
  }

  chime(hz, delay = 0) {
    this.sound(hz, .7, .09, { delay });
    this.sound(hz * 2.01, .36, .024, { delay });
    this.sound(hz * 3.15, .12, .019, { delay });
  }

  cue(event) {
    if (!this.enabled) return;
    if (event === 'latch' || event === 'crease') {
      this.sound(1850, .28, .3, { noise: true });
      this.sound(230, .14, .1, { end: 85 });
    } else if (event === 'ice') {
      [300, 440, 370, 260].forEach((v, i) => this.sound(v, .19, .1, { end: v / 2, delay: i * .08 }));
    } else if (event === 'ride') {
      for (const hz of [330, 440, 554]) this.sound(hz, .75, .045, { end: hz * 1.03 });
    } else if (event === 'green') {
      this.chime(988);
    } else if (event === 'unload' || event === 'won') {
      const tones = event === 'won' ? [440, 554, 659, 880] : [659, 880];
      tones.forEach((v, i) => this.chime(v, i * .13));
    } else if (event === 'reverse' || event === 'late') {
      this.sound(294, .48, .09, { end: 146 });
    } else if (event === 'turn') {
      this.sound(1700, .55, .18, { noise: true });
    }
  }

  follow(s) {
    if (!this.enabled) return;
    if (s.phase === 'ride' && this.lastTick !== Math.floor(s.progress * 32)) {
      this.lastTick = Math.floor(s.progress * 32);
      this.sound(135, .105, .059, { end: 70 });
      this.sound(900, .09, .1, { noise: true, delay: .05 });
    }
    if (s.phase === 'fold' && s.pin !== this.lastPin && s.elapsed > this.lastRustle + .06) {
      this.lastPin = s.pin;
      this.lastRustle = s.elapsed;
      this.sound(1300 + Math.random() * 2500, .13, .07, { noise: true });
    }
  }
}
