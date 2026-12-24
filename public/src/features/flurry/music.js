// One output for both the music box and the little mechanical noises in the globe.
export class MusicBox {
  constructor() {
    this.voices = new Set();
  }

  unlock() {
    try {
      if (!this.context) {
        const ctx = this.context = new AudioContext();
        this.output = ctx.createGain();
        this.output.gain.value = 0.52;
        this.output.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
      }
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  hush() {
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  note(hz, volume, duration, delay = 0, timbre = 'sine', end = hz) {
    const ctx = this.context;
    const t = ctx.currentTime + delay;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + Math.min(0.01, duration / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    env.connect(this.output);

    const noise = timbre === 'snow';
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    let pitch;
    if (noise) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.3;
      pitch = filter.frequency;
      source.buffer = this.noise;
      source.connect(filter).connect(env);
    } else {
      source.type = timbre;
      pitch = source.frequency;
      source.connect(env);
    }
    pitch.setValueAtTime(hz, t);
    pitch.exponentialRampToValueAtTime(end, t + duration);
    source.onended = () => this.voices.delete(source);
    this.voices.add(source);
    source.start(t);
    source.stop(t + duration + 0.015);
  }

  bell(hz, t) {
    this.note(hz, 0.19, 0.95, t);
    this.note(hz * 2.01, 0.072, 0.45, t);
    this.note(hz * 4.12, 0.022, 0.3, t);
    this.note(8100, 0.06, 0.11, t, 'snow');
  }

  play(effect, roof = 1) {
    if (!this.output) return;
    switch (effect) {
      case 'shake':
        this.note(580 + 150 * roof, 0.24, 0.47, 0, 'snow', 3700);
        this.note(1900, 0.075, 0.45, 0.07, 'snow', 250);
        this.note(460 + roof * 77, 0.045, 0.18, 0.055, 'sine', 930 + roof * 100);
        break;
      case 'brush':
        this.note(5500, 0.3, 0.48, 0, 'snow', 200);
        break;
      case 'exact':
        this.bell([659, 784, 988][roof], 0);
        this.bell([988, 1175, 1319][roof], 0.13);
        break;
      case 'creak':
      case 'tipped':
        for (let i = 0; i < 6; i++) {
          this.note(280 - i * 20, 0.1, 0.125, i * 0.05, 'triangle', 390 - i * 30);
        }
        if (effect === 'tipped') {
          [118, 305, 140, 220, 97].forEach((hz, i) => {
            const t = 0.39 + i * 0.082;
            this.note(hz, 0.43, 0.24, t, 'triangle', hz / 2);
            this.note(480, 0.44, 0.3, t, 'snow', 120);
          });
        }
        break;
      case 'writing':
        for (let i = 0; i < 5; i++) this.note(6000, 0.06, 0.18, i * 0.13, 'snow', 2300);
        break;
      case 'filed':
        this.note(3900, 0.21, 0.25, 0, 'snow', 800);
        this.note(137, 0.62, 0.35, 0.18, 'triangle', 45);
        this.note(1100, 0.42, 0.16, 0.18, 'snow', 230);
        this.note(435, 0.12, 0.1, 0.24, 'triangle', 235);
        break;
      case 'on':
      case 'shift':
      case 'won': {
        const tune = effect === 'won' ? [523, 659, 784, 1047, 988, 784, 880, 988, 1047, 1319, 1568, 2093]
          : effect === 'shift' ? [523, 659, 784, 1047] : [784, 1047];
        tune.forEach((hz, i) => this.bell(hz, i * 0.155 + (effect === 'on' ? 0 : 0.32)));
        break;
      }
    }
  }
}
