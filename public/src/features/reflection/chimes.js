export class Chimes {
  enabled = false;

  toggle() {
    if (this.enabled) {
      this.enabled = false;
      this.audio.close().catch(() => {});
      this.audio = null;
      return;
    }
    try {
      this.audio = new AudioContext();
    } catch {
      return;
    }
    this.enabled = true;
    this.pause(false);
    this.chord([587, 880]);
  }

  pause(paused) {
    if (!this.audio) return;
    if (paused) this.audio.suspend().catch(() => {});
    else this.audio.resume().catch(() => {});
  }

  note(hz, length = 1, gain = .085, delay = 0, end = hz) {
    if (!this.enabled) return;
    const ctx = this.audio;
    const start = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    voice.frequency.setValueAtTime(hz, start);
    voice.frequency.exponentialRampToValueAtTime(end, start + length);
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(gain, start + .016);
    level.gain.exponentialRampToValueAtTime(.0001, start + length);
    voice.connect(level).connect(ctx.destination);
    voice.start(start);
    voice.stop(start + length);
  }

  chord(notes) {
    notes.forEach((hz, i) => {
      this.note(hz, 1.75, .073, i * .105);
      this.note(hz * 2.012, .5, .024, i * .105);
    });
  }

  splash() {
    if (!this.enabled) return;
    this.note(168, .92, .14, 0, 42);
    const ctx = this.audio;
    const spray = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = spray.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      samples[i] = (Math.random() - .5) * (1 - t) ** 3 * .32;
    }
    const source = ctx.createBufferSource();
    source.buffer = spray;
    const foam = ctx.createBiquadFilter();
    foam.frequency.setValueAtTime(4800, ctx.currentTime);
    foam.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + .73);
    source.connect(foam).connect(ctx.destination);
    source.start();
  }
}
