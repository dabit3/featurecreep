// One short filtered noise bed supplies water and the rush of the wings.
// Disconnecting the whole bus also silences already-scheduled harp notes.
export class MeadowAudio {
  enabled = false;

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.quiet();
      return;
    }
    try {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => {});
      const ctx = this.context;
      if (!this.noise) {
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.note(659, .42);
      this.note(988, .55, .1);
    } catch {
      this.enabled = false;
    }
  }

  quiet() {
    this.bus?.disconnect();
    this.water?.source.stop();
    this.water = null;
    this.bus = null;
  }

  gain() {
    const ctx = this.context;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.gain.value = .55;
      this.bus.connect(ctx.destination);
    }
    const node = ctx.createGain();
    node.gain.value = 0;
    node.connect(this.bus);
    return node;
  }

  note(hz, seconds, delay = 0, end = hz) {
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const tone = ctx.createOscillator();
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(end, start + seconds);
    const envelope = this.gain();
    const { gain } = envelope;
    gain.setValueAtTime(.0001, start);
    gain.linearRampToValueAtTime(.18, start + .014);
    gain.exponentialRampToValueAtTime(.0001, start + seconds);
    tone.connect(envelope);
    tone.start(start);
    tone.stop(start + seconds);
  }

  wash(hz) {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = .9;
    const envelope = this.gain();
    source.connect(filter).connect(envelope);
    source.start();
    return { source, gain: envelope.gain, filter };
  }

  play(effect) {
    if (!this.enabled) return;
    const now = this.context.currentTime;
    if (effect === 'gust') {
      const { source, filter, gain } = this.wash(340);
      filter.frequency.exponentialRampToValueAtTime(1700, now + .24);
      filter.frequency.exponentialRampToValueAtTime(410, now + .68);
      gain.linearRampToValueAtTime(.54, now + .085);
      gain.linearRampToValueAtTime(.14, now + .16);
      gain.linearRampToValueAtTime(.38, now + .235);
      gain.exponentialRampToValueAtTime(.0001, now + .69);
      source.stop(now + .7);
    } else if (effect === 'lens') {
      this.note(1318, .32);
      this.note(1976, .49, .066);
    } else if (effect === 'lost' || effect === 'hit') {
      this.note(440, .22, 0, 96);
      if (effect === 'lost') this.note(263, .42, .19, 69);
    } else if (effect === 'won') {
      [392, 494, 587, 784, 988, 1175, 1568].forEach((f, i) => this.note(f, 1.31, i * .115));
    } else if (effect === 'clear') {
      this.note(880, .44);
      this.note(1175, .55, .11);
    }
  }

  glide(amount) {
    if (!this.enabled || (!this.water && !amount)) return;
    this.water ??= this.wash(950);
    this.water.gain.setTargetAtTime(amount * .18, this.context.currentTime, .075);
  }
}
