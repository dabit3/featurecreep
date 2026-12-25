// A plucked string with a much shorter, slightly sharp second partial.
export class Strings {
  on = false;

  toggle(paused) {
    if (!window.AudioContext) return;
    if (!this.context) {
      try {
        this.context = new AudioContext();
      } catch { return; }
      this.output = this.context.createGain();
      this.output.gain.value = 0;
      this.output.connect(this.context.destination);
    }
    this.on = !this.on;
    if (this.on) this.context.resume().catch(() => {});
    this.mute(paused);
    if (!paused) this.play('launch');
  }

  mute(paused) {
    if (!this.context) return;
    this.output.gain.setTargetAtTime(this.on && !paused ? .52 : 0, this.context.currentTime, .025);
  }

  play(name, row = 0) {
    if (!this.on) return;
    const context = this.context;
    const start = context.currentTime;
    const note = (hz, duration, volume, delay = 0, to = hz) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(hz, start + delay);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + delay + duration);
      const gain = envelope.gain;
      gain.setValueAtTime(0, start + delay);
      gain.linearRampToValueAtTime(volume, start + delay + .009);
      gain.exponentialRampToValueAtTime(.0001, start + delay + duration);
      oscillator.connect(envelope).connect(this.output);
      oscillator.start(start + delay);
      oscillator.stop(start + delay + duration);
    };
    const pluck = (pitch, delay = 0, duration = .95) => {
      note(pitch, duration, .31, delay);
      note(pitch * 2.002, duration * .45, .095, delay);
    };
    const root = [220, 247, 277, 330, 370, 440, 494, 554, 659][row];
    if (name === 'launch') [220, 330, 554].forEach((v, i) => pluck(v, .08 * i));
    if (name === 'lock') pluck(root * 2, 0, .35);
    if (name === 'dive') note(490, .45, .32, 0, 67);
    if (name === 'eye') pluck(root * 3, 0, .32);
    if (name === 'stitch' || name === 'perfect') {
      pluck(root);
      pluck(root * 1.5, .07);
      if (name === 'perfect') pluck(root * 2, .15);
    }
    if (['late', 'early', 'slip'].includes(name)) note(233, .41, .42, 0, 94);
    if (name === 'burn') {
      note(360, .18, .32, 0, 105);
      note(290, .23, .25, .09, 78);
    }
    if (name === 'threaded') note(90, 1.1, .5, 0, 440);
    if (name === 'clear') pluck(880, 0, .65);
    if (name === 'core' || name === 'escape') {
      const notes = name === 'core' ? [220, 165, 131, 110, 82] : [165, 220, 330, 440, 659];
      notes.forEach((pitch, i) => pluck(pitch, i * .185, 2.7));
      note(55, 3.8, .62, .35);
    }
  }
}
