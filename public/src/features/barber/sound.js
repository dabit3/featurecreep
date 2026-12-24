export class GardenSound {
  enabled = false;

  toggle() {
    if (!this.ctx) {
      if (!window.AudioContext) return;
      const ctx = this.ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    this.enabled = !this.enabled;
    this.quiet(false);
    if (this.enabled) {
      this.ctx.resume().catch(() => {});
      this.play('on');
    }
  }

  quiet(paused) {
    if (this.master) this.master.gain.value = this.enabled && !paused ? .55 : 0;
  }

  voice(hz, volume, length, delay = 0, rustle = false) {
    const c = this.ctx;
    const start = c.currentTime + delay;
    const env = c.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + .005);
    env.gain.exponentialRampToValueAtTime(.0001, start + length);
    env.connect(this.master);
    let source;
    if (rustle) {
      source = c.createBufferSource();
      source.buffer = this.noise;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      source.connect(filter).connect(env);
    } else {
      source = c.createOscillator();
      source.frequency.value = hz;
      source.connect(env);
    }
    source.start(start);
    source.stop(start + length);
  }

  play(event) {
    if (!this.enabled) return;
    switch (event) {
      case 'cut':
        this.voice(6200, .37, .09, 0, true);
        this.voice(2580, .2, .112, .026);
        this.voice(4175, .065, .14, .035);
        for (let i = 0; i < 5; i++) this.voice(1600 + Math.random() * 2400, .16, .19, .052 * i, true);
        break;
      case 'edge':
      case 'burn':
      case 'stranded':
        this.voice(950, .38, .55, 0, true);
        this.voice(2900, .15, .42, .08, true);
        if (event !== 'edge') this.voice(196, .24, .42);
        break;
      case 'complete':
        [523, 659, 784, 1046].forEach((hz, i) => this.voice(hz, .24, .88, .115 * i));
        break;
      case 'bell':
        [262, 524, 785, 1103, 1552].forEach((hz, i) => this.voice(hz, .35 / (i + 1), 3.2 - i * .3));
        break;
      case 'undo':
      case 'on':
        this.voice(784, .19, .31);
        this.voice(event === 'undo' ? 587 : 1046, .16, .44, .09);
        break;
    }
  }
}
