export class ObservatoryAudio {
  on = false;

  unlock() {
    if (!this.on || !window.AudioContext) return;
    if (!this.context) {
      try {
        const ctx = this.context = new AudioContext();
        this.master = ctx.createGain();
        this.master.gain.value = .55;
        this.master.connect(ctx.destination);
        this.voices = ctx.createGain();
        this.voices.connect(this.master);
        this.engine = ctx.createOscillator();
        this.level = ctx.createGain();
        this.engine.type = 'triangle';
        this.engine.frequency.value = 54;
        this.level.gain.value = 0;
        this.engine.connect(this.level).connect(this.master);
        this.engine.start();
        this.noise = ctx.createBuffer(1, ctx.sampleRate * .32, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
      } catch {
        this.on = false;
        return;
      }
    }
    this.context.resume().catch(() => {});
  }

  silence() {
    if (!this.master) return;
    this.level.gain.cancelScheduledValues(0);
    this.level.gain.value = 0;
    // Discard queued notes too, so a quick resume cannot replay the bell.
    this.voices.disconnect();
    this.voices = this.context.createGain();
    this.voices.connect(this.master);
  }

  thrust(speed, pulling) {
    if (!this.on || !this.master) return;
    const t = this.context.currentTime;
    this.level.gain.setTargetAtTime(.08 * speed + (pulling ? .024 : 0), t, .045);
    this.engine.frequency.setTargetAtTime(54 + speed * 47 + (pulling ? 14 : 0), t, .07);
  }

  play(cue) {
    if (!this.on || !this.master) return;
    const ctx = this.context;
    const note = (hz, delay, length, volume, endHz = hz, type = 'sine') => {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz, start);
      osc.frequency.exponentialRampToValueAtTime(endHz, start + length);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, start + length);
      osc.connect(gain).connect(this.voices);
      osc.start(start);
      osc.stop(start + length);
    };
    const paper = (delay, cut, volume) => {
      const start = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = this.noise;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(cut, start);
      filter.frequency.exponentialRampToValueAtTime(cut / 3, start + .16);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + .023);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .26);
      source.connect(filter).connect(gain).connect(this.voices);
      source.start(start);
    };
    switch (cue) {
      case 'latch':
        note(294, 0, .21, .16, 588, 'triangle');
        note(880, .072, .48, .14);
        break;
      case 'release': note(560, 0, .3, .16, 186); break;
      case 'miss': note(157, 0, .14, .13, 113, 'triangle'); break;
      case 'rustle':
        paper(0, 3400, .36);
        paper(.102, 5100, .24);
        paper(.212, 3900, .21);
        break;
      case 'stamp':
        note(156, 0, .24, .55, 38, 'triangle');
        paper(0, 1000, .65);
        [587, 740, 880, 1175].forEach((hz, i) => note(hz, .065 + .05 * i, .75, .14));
        break;
      case 'bell':
        [330, 663, 874, 1403, 1876].forEach((hz, i) => {
          note(hz, 0, 1.65, .32 / (1 + i));
          note(hz, .52, 1.8, .22 / (1 + i));
        });
        break;
      case 'won':
        [587, 880, 1175, 1480, 1760].forEach((hz, i) => note(hz, .3 + .095 * i, 1.25, .17));
        break;
      case 'lost':
        paper(0, 830, .42);
        [293, 220, 146].forEach((hz, i) => note(hz, i * .19, .87, .3, hz * .93, 'triangle'));
        break;
      case 'on': note(740, 0, .45, .15); break;
    }
  }
}
