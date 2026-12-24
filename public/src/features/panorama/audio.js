export class CameraAudio {
  enabled = false;
  sources = new Set();

  toggle() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * .12, this.ctx.sampleRate);
      const buffer = this.noise.getChannelData(0);
      for (let i = 0; i < buffer.length; i++) buffer[i] = Math.random() * 2 - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.ctx.resume().catch(() => {});
    this.silence(this.paused);
    if (this.enabled) this.note(800, 1020, .1, .18);
  }

  silence(paused) {
    this.paused = paused;
    if (!this.ctx) return;
    this.master.gain.value = this.enabled && !paused ? .45 : 0;
    for (const source of this.sources) source.stop();
    this.sources.clear();
    this.motor = null;
  }

  track(source, time) {
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
    source.start(time);
  }

  note(from, to, duration, volume, delay = 0, noise = false) {
    if (!this.enabled || this.paused) return;
    const start = this.ctx.currentTime + delay;
    const envelope = this.ctx.createGain();
    const source = noise ? this.ctx.createBufferSource() : this.ctx.createOscillator();
    const voice = noise ? this.ctx.createBiquadFilter() : source;
    if (noise) {
      source.buffer = this.noise;
      voice.type = 'bandpass';
      source.connect(voice);
    }
    voice.frequency.setValueAtTime(from, start);
    voice.frequency.exponentialRampToValueAtTime(to, start + duration * .65);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .004);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    voice.connect(envelope).connect(this.master);
    this.track(source, start);
    source.stop(start + duration);
  }

  shutter() {
    this.note(3900, 750, .085, .65, 0, true);
    this.note(240, 85, .08, .25);
    this.note(2100, 4500, .11, .52, .085, true);
  }

  sweep(shot) {
    if (!this.enabled || this.paused) return;
    if (!this.motor) {
      this.motor = this.ctx.createOscillator();
      this.motor.type = 'triangle';
      const level = this.ctx.createGain();
      level.gain.value = .042;
      this.motor.connect(level).connect(this.master);
      this.track(this.motor, this.ctx.currentTime);
      this.step = -1;
    }
    this.motor.frequency.setTargetAtTime(70 + shot.pace * shot.shoot.speed * .28,
      this.ctx.currentTime, .04);
    const step = Math.floor(shot.dog / 28);
    if (shot.speed && step !== this.step) {
      this.step = step;
      this.note(210 + (step % 2) * 65, 86, .09, .15);
      this.note(1150, 380, .065, .22, 0, true);
    }
  }

  develop(won) {
    this.silence(false);
    this.shutter();
    if (won) {
      [523, 659, 784, 1047, 1319].forEach((hz, i) => {
        this.note(hz, hz, .76, .19, .19 + i * .104);
        this.note(hz * 2, hz * 2, .35, .06, .19 + i * .104);
      });
    } else {
      this.note(390, 315, .3, .22, .2);
      this.note(285, 132, .55, .22, .42);
    }
  }
}
