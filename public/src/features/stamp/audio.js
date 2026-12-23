export class Rain {
  enabled = false;

  init() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = .32;
    this.master.connect(ctx.destination);
    const buffer = this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    for (let drop = 0; drop < 84; drop++) {
      const offset = Math.floor(Math.random() * (samples.length - 2400));
      const pitch = .035 + Math.random() * .28;
      for (let i = 0; i < 2400; i++) {
        samples[offset + i] += .42 * Math.sin(i * pitch * (1 + i / 2200)) * Math.exp(-i / 470);
      }
    }
    const rain = this.hiss(2450);
    const level = ctx.createGain();
    level.gain.value = .21;
    rain.filter.connect(level).connect(this.master);
    rain.source.loop = true;
    rain.source.start();
  }

  hiss(frequency, type = 'lowpass') {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter);
    return { source, filter };
  }

  toggle() {
    if (!this.ctx) this.init();
    this.enabled = !this.enabled;
    this.sync(false);
    if (this.enabled) this.play('rotate');
    return this.enabled;
  }

  sync(paused) {
    if (!this.ctx) return;
    if (paused || !this.enabled) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  burst(frequency, delay, duration, level, tone = '') {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + Math.min(.01, duration * .2));
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(this.master);
    if (tone) {
      const note = ctx.createOscillator();
      note.type = tone;
      note.frequency.value = frequency;
      note.connect(gain);
      note.start(start);
      note.stop(start + duration);
    } else {
      const { source, filter } = this.hiss(frequency, 'bandpass');
      filter.connect(gain);
      source.start(start, Math.random() * 2);
      source.stop(start + duration);
    }
  }

  play(action) {
    if (!this.enabled) return;
    switch (action) {
      case 'rotate':
        this.burst(2300, 0, .13, .45);
        break;
      case 'stick':
        this.burst(930, 0, .24, 1.35);
        this.burst(143, .02, .21, .68, 'sine');
        this.burst(4200, .04, .11, .35);
        break;
      case 'cross':
        for (let n = 0; n < 7; n++) {
          this.burst(570 + 180 * (n % 2), n * .155, .38, .39);
          this.burst(349 + 19 * n, n * .155, .29, .036, 'sine');
        }
        break;
      case 'peel':
        for (let n = 0; n < 19; n++) {
          this.burst(1400 + Math.random() * 5000, n * .015, .09, .41 + Math.random() * .48);
        }
        this.burst(770, .23, .135, .9);
        break;
      case 'win':
        this.burst(460, 0, .23, 1.3);
        this.burst(86, .02, .46, 1, 'sine');
        [293.66, 369.99, 440, 587.33].forEach((hz, i) => this.burst(hz, .075 * i, .87, .29, 'triangle'));
        break;
    }
  }
}
