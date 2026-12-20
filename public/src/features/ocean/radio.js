// A pitched motor, filtered spray and short readiness calls. The audio
// context is created only in the Sound button's user gesture.
export class Radio {
  enabled = false;

  toggle() {
    if (!window.AudioContext) return false;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      const bed = (source, cutoff) => {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = cutoff;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start();
        return gain.gain;
      };
      this.motor = ctx.createOscillator();
      this.motor.type = 'triangle';
      this.level = bed(this.motor, 510);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
      const air = ctx.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      this.air = bed(air, 1770);
    }
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx.resume();
      this.call([440, 660]);
    } else {
      this.ctx.suspend();
    }
    return this.enabled;
  }

  call(notes) {
    if (!this.enabled) return;
    notes.forEach((hz, i) => {
      const ctx = this.ctx;
      const beep = ctx.createOscillator();
      const amp = ctx.createGain();
      const t = ctx.currentTime + i * 0.106;
      beep.frequency.value = hz;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.065, t + 0.018);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.49);
      beep.connect(amp).connect(ctx.destination);
      beep.start(t);
      beep.stop(t + 0.5);
    });
  }

  mix(game, pump, paused) {
    if (!this.enabled) return;
    const speed = game?.airborne ? Math.hypot(game.vx, game.vy) : 0;
    const hz = pump ? 74 + game.raft * 0.35 : 56 + speed * 3.5;
    const spray = game?.skimming ? 0.2 : speed ? 0.09 : 0.023;
    const volume = pump ? 0.09 : game?.phase === 'lift' || speed ? 0.057 : 0;
    const t = this.ctx.currentTime;
    this.motor.frequency.setTargetAtTime(hz, t, 0.13);
    this.level.setTargetAtTime(paused ? 0 : volume, t, 0.09);
    this.air.setTargetAtTime(paused ? 0 : spray, t, 0.16);
  }
}
