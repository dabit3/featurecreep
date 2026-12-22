export class AtriumAudio {
  enabled = false;

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) return this.quiet();
    try {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => {});
      if (!this.noise) {
        const rate = this.context.sampleRate;
        this.noise = this.context.createBuffer(1, Math.ceil(rate / 4), rate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.play('chime', 1);
    } catch {
      this.enabled = false;
    }
  }

  quiet() {
    this.bus?.disconnect();
    this.bus = null;
  }

  play(cue, n) {
    if (!this.enabled) return;
    const ctx = this.context;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.connect(ctx.destination);
    }
    const sound = (hz, duration, level, delay = 0, to = hz, noisy = false) => {
      const t = ctx.currentTime + delay;
      const source = noisy ? ctx.createBufferSource() : ctx.createOscillator();
      const envelope = ctx.createGain();
      if (noisy) {
        source.buffer = this.noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hz;
        source.connect(filter).connect(envelope);
      } else {
        source.frequency.setValueAtTime(hz, t);
        source.frequency.exponentialRampToValueAtTime(to, t + duration);
        source.connect(envelope);
      }
      const { gain } = envelope;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(level, t + Math.min(.009, duration * .06));
      gain.exponentialRampToValueAtTime(.0001, t + duration);
      envelope.connect(this.bus);
      source.start(t);
      source.stop(t + duration);
    };
    const tap = (filter, length, level, delay) => sound(filter, length, level, delay, filter, true);
    if (cue === 'take') {
      tap(4300, .065, .35, 0);
      sound(1160, .085, .13, .01, 253);
      tap(1600, .09, .22, .047);
    } else if (cue === 'steps') {
      for (let i = 0; i <= n; i++) {
        const t = .09 + i * .115;
        sound(143, .115, .09, t, 61);
        tap(780, .15, .22, t);
        tap(1900, .08, .105, t + .038);
      }
    } else if (cue === 'place') {
      const hz = [0, 587, 740, 880, 988, 1175][n];
      tap(3200, .065, .26, 0);
      sound(hz, .57, .125);
      sound(hz * 2.72, .26, .049);
      sound(hz * 1.5, .44, .036, .061);
    } else if (cue === 'push') {
      tap(1400, .11, .4, 0);
      sound(470, .11, .14, .006, 94);
      tap(3000, .09, .31, .085);
      sound(750, .135, .1, .086, 420);
    } else if (cue === 'chime') {
      const hz = [0, 660, 740, 880, 988, 1109, 1320][n];
      sound(hz, .68, .095);
      sound(hz * 1.5, .7, .048, .09);
    } else if (cue === 'clear') {
      [147, 294, 370, 440, 554, 659, 880].forEach((hz, i) => {
        sound(hz, 2, .075, i * .054);
        sound(hz * 1.004, 1.7, .035, i * .054 + .023);
      });
    } else if (cue === 'blocked') {
      sound(294, .55, .14, .2, 220);
      sound(196, .54, .11, .38, 147);
    } else if (cue === 'locked') {
      tap(800, .115, .19, 0);
      sound(202, .16, .08, 0, 141);
    }
  }
}
