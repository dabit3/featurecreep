// Only create an audio context on the pilot's first explicit unmute.
export class Cabin {
  toggle() {
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        this.jet = ctx.createGain();
        this.jet.gain.value = 0;
        const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const samples = hiss.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = 470;
        noise.buffer = hiss;
        noise.loop = true;
        noise.connect(filter).connect(this.jet).connect(this.master);
        noise.start();
      }
      this.enabled = !this.enabled;
      this.master.gain.value = this.enabled ? .65 : 0;
      if (this.enabled) {
        this.ctx.resume().catch(() => {});
        this.chirp(523, 784, .14);
      } else {
        this.ctx.suspend().catch(() => {});
      }
    } catch {
      this.enabled = false;
    }
    return this.enabled;
  }

  burn(on) {
    if (!this.jet || this.burning === on) return;
    this.burning = on;
    this.jet.gain.setTargetAtTime(on ? .69 : 0, this.ctx.currentTime, .047);
  }

  chirp(from, to, duration = .09, wait = 0) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + wait;
    const note = ctx.createOscillator();
    const volume = ctx.createGain();
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + duration);
    volume.gain.setValueAtTime(.001, start);
    volume.gain.exponentialRampToValueAtTime(.115, start + .009);
    volume.gain.exponentialRampToValueAtTime(.001, start + duration);
    note.connect(volume).connect(this.master);
    note.start(start);
    note.stop(start + duration);
  }

  end(won) {
    this.burn(false);
    if (!won) this.chirp(180, 33, .7);
    else [392, 523, 659, 784].forEach((f, i) => this.chirp(f, f, .58, i * .15));
  }
}
