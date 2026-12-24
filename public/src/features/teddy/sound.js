export class ArcadeAudio {
  enabled = false;
  paused = false;
  sources = new Set();

  toggle() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      this.context = new Audio();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
      const rate = this.context.sampleRate;
      this.noise = this.context.createBuffer(1, rate, rate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < rate; ++i) samples[i] = 2 * Math.random() - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.context.resume().catch(() => {});
    this.pause(this.paused);
    this.note(587, 880, .18, .18);
  }

  pause(paused) {
    this.paused = paused;
    if (!this.context) return;
    const audible = this.enabled && !paused;
    this.master.gain.value = audible ? .62 : 0;
    if (!audible) {
      for (const source of this.sources) source.stop();
      this.sources.clear();
    }
  }

  note(hz, end, length, volume, delay = 0, type = 'sine', attack = .006) {
    if (!this.enabled || this.paused) return;
    const ctx = this.context;
    const t = ctx.currentTime + delay;
    const envelope = ctx.createGain();
    const noise = type === 'noise';
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    const voice = noise ? ctx.createBiquadFilter() : source;
    if (noise) {
      source.buffer = this.noise;
      source.loop = true;
      source.connect(voice);
      voice.type = 'bandpass';
    } else {
      voice.type = type;
    }
    voice.frequency.setValueAtTime(hz, t);
    voice.frequency.exponentialRampToValueAtTime(end, t + length);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + length);
    voice.connect(envelope).connect(this.master);
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
    source.start(t);
    source.stop(t + length);
  }

  play(phase) {
    switch (phase) {
      case 'lower':
        for (const [pitch, delay] of [[1580, 0], [2150, .075], [1180, .17]]) {
          this.note(pitch, pitch * .99, .36, .14, delay);
          this.note(pitch * 2.29, pitch * 2.22, .19, .045, delay);
        }
        this.note(210, 95, .96, .07, .25, 'triangle', .55);
        this.note(530, 220, .92, .1, .25, 'noise', .53);
        break;
      case 'lift':
        this.note(160, 72, .15, .22, 0, 'triangle');
        this.note(94, 232, 1.16, .07, 0, 'triangle', .69);
        this.note(310, 820, 1.22, .08, 0, 'noise', .61);
        break;
      case 'opening':
        this.note(2800, 780, .19, .42, 0, 'noise');
        this.note(850, 272, .15, .1, .05, 'triangle');
        this.note(1640, 1800, .13, .075, .08);
        break;
      case 'swing':
        this.note(580, 1110, .13, .17, 0, 'triangle', .046);
        this.note(1030, 690, .16, .12, .09);
        break;
      case 'whoosh':
        this.note(240, 960, .54, .31, 0, 'noise', .17);
        break;
      case 'clear':
        this.note(1046, 1046, .24, .075);
        this.note(1318, 1318, .28, .07, .055);
        break;
      case 'bounce':
        this.note(416, 290, .31, .14, 0, 'triangle');
        this.note(1410, 1250, .19, .08);
        break;
      case 'miss':
        this.note(121, 60, .3, .26);
        this.note(391, 330, .35, .085, .05);
        this.note(261, 245, .48, .075, .24);
        break;
      case 'drop':
        this.note(192, 55, .4, .32, .19);
        this.note(370, 120, .39, .48, .18, 'noise');
        this.note(270, 88, .22, .14, .47, 'triangle');
        break;
      case 'won':
        [392, 493.88, 587.33, 784, 987.77, 1174.66, 880, 784].forEach((hz, i) => {
          this.note(hz, hz, 1.8, .11, i * .166, 'sine', .025);
          this.note(hz * 2.01, hz * 2, .75, .034, i * .166);
        });
        this.note(196, 196, 3.2, .09, 0, 'triangle', .5);
        this.note(293.66, 293.66, 2.7, .07, .58, 'triangle', .34);
        break;
    }
  }
}
