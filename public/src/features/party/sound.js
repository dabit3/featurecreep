// Short envelopes rather than sampled voices, with one gain for instant mute.
export class Sounds {
  constructor() {
    this.enabled = false;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        this.enabled = false;
        return;
      }
      this.bus = this.ctx.createGain();
      this.bus.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, Math.round(this.ctx.sampleRate * .35), this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.enabled = !this.enabled;
    this.unlock();
    if (this.bus) this.bus.gain.value = this.enabled ? 1 : 0;
    this.note(740, 880, .14, .08);
  }

  note(start, end, length, volume, delay = 0, type = 'sine') {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx, at = ctx.currentTime + delay, gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + length * .12);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    gain.connect(this.bus);
    const source = type === 'swish' ? ctx.createBufferSource() : ctx.createOscillator();
    const voice = type === 'swish' ? ctx.createBiquadFilter() : source;
    if (type === 'swish') {
      source.buffer = this.noise;
      voice.type = 'bandpass';
      source.connect(voice);
    } else source.type = type;
    voice.frequency.setValueAtTime(start, at);
    voice.frequency.exponentialRampToValueAtTime(end, at + length);
    voice.connect(gain);
    source.start(at);
    source.stop(at + length);
  }

  cut() {
    this.note(5400, 400, .32, .3, 0, 'swish');
    this.note(240, 95, .14, .12, .21, 'triangle');
    this.note(1790, 1680, .26, .036, .21);
  }

  roll(i) {
    this.note(120 + (i % 5) * 46, 64, .105, .08, 0, 'triangle');
    this.note(860, 170, .095, .05, .02, 'swish');
  }

  react({ to, grin }) {
    const pitch = [560, 480, 630][to];
    if (grin) {
      for (let i = 0; i < 3; i++) {
        const f = pitch * [1.12, 1.36, 1][i];
        this.note(f, f * .78, .14, .083, i * .108, 'triangle');
        this.note(f * 2, f * 1.36, .105, .024, i * .108);
      }
    } else {
      this.note(pitch * .48, 95, .48, .09, 0, 'triangle');
      this.note(pitch * .45, 91, .49, .066, 0, 'triangle');
    }
  }

  finish(won) {
    const notes = won ? [523, 659, 784, 1046] : [330, 294, 196];
    notes.forEach((f, i) => this.note(f, f * .98, .47, .07, .09 * i));
  }
}
