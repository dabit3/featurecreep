// All sound is synthesized locally, and only after an explicit opt-in.
export class Lullaby {
  toggle() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const noise = buffer.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
      const jet = this.ctx.createBufferSource();
      jet.buffer = buffer;
      jet.loop = true;
      this.filter = this.ctx.createBiquadFilter();
      this.volume = this.ctx.createGain();
      this.volume.gain.value = 0;
      jet.connect(this.filter).connect(this.volume).connect(this.master);
      jet.start();
    }
    this.ctx.resume();
    this.on = !this.on;
    this.master.gain.setTargetAtTime(this.on ? 0.55 : 0, this.ctx.currentTime, 0.01);
    if (this.on) this.notes([523, 784, 1046]);
    return this.on;
  }

  engine(held, noise) {
    if (!this.ctx || (!held && !this.firing)) return;
    this.firing = held;
    this.volume.gain.setTargetAtTime(held ? 0.46 + noise * 0.42 : 0, this.ctx.currentTime, 0.045);
    this.filter.frequency.setTargetAtTime(460 + noise * 1300, this.ctx.currentTime, 0.03);
  }

  notes(frequencies, length = 0.58, fall = 1) {
    if (!this.on) return;
    frequencies.forEach((hz, i) => {
      const tone = this.ctx.createOscillator();
      const level = this.ctx.createGain();
      const start = this.ctx.currentTime + i * 0.115;
      tone.type = hz < 180 ? 'triangle' : 'sine';
      tone.frequency.setValueAtTime(hz, start);
      tone.frequency.exponentialRampToValueAtTime(hz * fall, start + length);
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(0.23, start + 0.016);
      level.gain.exponentialRampToValueAtTime(0.0001, start + length);
      tone.connect(level).connect(this.master);
      tone.start(start);
      tone.stop(start + length);
    });
  }
}
