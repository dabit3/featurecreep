export class InkSounds {
  enabled = false;

  toggle() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const channel = this.noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    this.enabled = !this.enabled;
    this.master.gain.value = this.enabled ? .47 : 0;
    if (this.enabled) {
      this.ctx.resume();
      this.tone(554, 659, .18, .14);
    }
  }

  tone(start, end, duration, volume, delay = 0, noise = false) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    const filter = noise ? ctx.createBiquadFilter() : source;
    if (noise) {
      source.buffer = this.noise;
      source.connect(filter);
      filter.type = 'bandpass';
      filter.Q.value = 1.65;
    }
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + duration);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(.0001, t);
    envelope.gain.linearRampToValueAtTime(volume, t + .013);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    filter.connect(envelope).connect(this.master);
    source.start(t, noise ? Math.random() * .16 : 0);
    source.stop(t + duration);
  }

  draw() {
    if (!this.enabled || this.lastNib > this.ctx.currentTime - .048) return;
    this.lastNib = this.ctx.currentTime;
    this.tone(2800 + Math.random() * 2100, 1070, .14, .145, 0, true);
  }

  ripple() {
    if (!this.enabled || this.lastWash > this.ctx.currentTime - .365) return;
    this.lastWash = this.ctx.currentTime;
    this.tone(720, 155, .62, .113, 0, true);
    this.tone(385, 662 + Math.random() * 320, .105, .021, .25);
  }

  refill() {
    for (const [i, f] of [164, 248, 293, 436].entries()) this.tone(f, 1.8 * f, .19, .25, i * .114);
  }

  splash() {
    this.tone(315, 5100, .69, .8, 0, true);
    this.tone(5400, 560, .64, .59, .09, true);
    this.tone(420, 870, .17, .19, .49);
    this.tone(774, 296, .22, .22, .64);
    this.tone(2985, 1340, .29, .4, .68, true);
  }

  arrive() {
    for (const [i, f] of [330, 415, 494, 659, 988].entries()) {
      this.tone(f, f, 1.85, .175, i * .115);
      this.tone(f * 2.006, f * 2, .83, .046, i * .115);
    }
  }
}
