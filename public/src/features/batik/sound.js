// One bank of struck bronze partials and a filtered noise source for the workshop.
export class Workshop {
  enabled = true;
  voices = new Set();

  wake() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      try {
        const ctx = this.ctx = new AudioContext();
        this.bus = ctx.createGain();
        this.bus.gain.value = .45;
        this.bus.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  silence() {
    this.hiss = null;
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }

  play(source, start, duration) {
    this.voices.add(source);
    source.onended = () => this.voices.delete(source);
    source.start(start);
    if (duration) source.stop(start + duration);
  }

  strike(hz, volume = .24, duration = .84, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const at = this.ctx.currentTime + delay;
    for (const [multiple, level, decay] of [[1, 1, 1], [2.02, .28, .65], [3.88, .19, .25]]) {
      const tone = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      const length = duration * decay;
      tone.frequency.value = hz * multiple;
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(volume * level, at + .006);
      amp.gain.exponentialRampToValueAtTime(.0001, at + length);
      tone.connect(amp).connect(this.bus);
      this.play(tone, at, length);
    }
  }

  water(wax) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, at = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.connect(filter).connect(amp).connect(this.bus);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(wax ? 4250 : 320, at);
    filter.Q.value = wax ? 1.4 : .8;
    amp.gain.setValueAtTime(0, at);
    if (wax) {
      this.hiss = { source, amp };
      amp.gain.linearRampToValueAtTime(.19, at + .03);
      amp.gain.linearRampToValueAtTime(.092, at + .18);
      this.play(source, at);
    } else {
      filter.frequency.exponentialRampToValueAtTime(1450, at + .6);
      filter.frequency.exponentialRampToValueAtTime(185, at + 1.65);
      amp.gain.linearRampToValueAtTime(.61, at + .34);
      amp.gain.linearRampToValueAtTime(0, at + 1.7);
      this.play(source, at, 1.7);
    }
  }

  lift() {
    if (!this.hiss) return;
    const { source, amp } = this.hiss;
    const now = this.ctx.currentTime;
    amp.gain.cancelScheduledValues(now);
    amp.gain.setTargetAtTime(0, now, .015);
    source.stop(now + .08);
    this.hiss = null;
  }

  tick(seconds) {
    const accent = seconds <= 3;
    this.strike(accent ? 587 : 294, accent ? .28 : .14, accent ? .59 : .32);
  }

  alert() {
    this.strike(392, .32, .35);
    this.strike(220, .36, .7, .13);
  }

  reveal() {
    [196, 294, 392, 494, 587, 784, 1174].forEach((f, i) => this.strike(f, .23, 2.7, i * .16));
  }
}
