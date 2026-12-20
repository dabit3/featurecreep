// All sound is generated locally and only started by a user gesture.
export class Radio {
  enabled = false;

  activate() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.output = this.ctx.createGain();
        this.output.gain.value = .36;
        this.output.connect(this.ctx.destination);
        this.motor = this.ctx.createOscillator();
        this.motor.type = 'triangle';
        this.volume = this.ctx.createGain();
        this.volume.gain.value = 0;
        this.motor.connect(this.volume).connect(this.output);
        this.motor.start();
      } catch {
        this.enabled = false;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.enabled = !this.enabled;
    this.activate();
    if (!this.enabled && this.volume) this.volume.gain.value = 0;
    if (this.output) this.output.gain.value = this.enabled ? .36 : 0;
    this.ping();
  }

  pause(paused) {
    if (!this.ctx || !this.enabled) return;
    if (paused) this.ctx.suspend().catch(() => {});
    else this.activate();
  }

  engine(power) {
    if (!this.motor || !this.enabled) return;
    const t = this.ctx.currentTime;
    this.motor.frequency.setTargetAtTime(62 + power * 30, t, .1);
    this.volume.gain.setTargetAtTime(power * .15, t, .12);
  }

  tone(start, end, length, level, delay = 0, type = 'sine') {
    if (!this.output || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + length);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(level, t + Math.min(length * .3, .035));
    envelope.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(envelope).connect(this.output);
    osc.start(t);
    osc.stop(t + length);
  }

  ping(note = 740) { this.tone(note, note * .96, .15, .18); }
  miss() { this.tone(213, 83, .57, .4, 0, 'triangle'); }

  jump() {
    this.tone(43, 515, .77, .55, 0, 'triangle');
    this.tone(88, 1000, .81, .4);
    this.tone(214, 31, 1.29, .55, .4);
  }

  chime() {
    [392, 587, 784, 988].forEach((f, i) => this.tone(f, f, .93, .2, i * .11));
  }
}
