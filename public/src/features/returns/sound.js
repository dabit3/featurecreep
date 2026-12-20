// A small brass desk bell and the short, dry knocks of wood against marble.
export class Counter {
  toggle() {
    if (!window.AudioContext) return false;
    this.ctx ??= new AudioContext();
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx.resume();
      this.play('ring');
    } else {
      this.ctx.suspend();
    }
    return this.enabled;
  }

  play(action) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const tone = (hz, volume, duration, delay = 0, endHz = hz) => {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(endHz, t + duration);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + .003);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration);
    };
    const bell = (pitch, delay) => {
      tone(pitch, .062, .92, delay);
      tone(pitch * 1.003, .042, .75, delay);
      tone(pitch * 2.68, .017, .33, delay);
    };
    switch (action) {
      case 'win':
        bell(783, .19);
        bell(1046, .4);
        break;
      case 'ring':
        bell(1046, 0);
        break;
      case 'land':
        tone(430 + Math.random() * 44, .044, .09, 0, 125);
        tone(1200, .016, .052);
        break;
      case 'take':
      case 'full':
        tone(266, .13, .15, .065, 48);
        tone(550, .05, .087, .07, 95);
        bell(1320, .1);
        break;
      case 'slap':
        tone(154, .145, .2, 0, 38);
        tone(1550, .04, .19);
        tone(660, .056, .22, .043);
        break;
      case 'fall':
      case 'stranded':
        tone(410, .08, .65, 0, 84);
        break;
      case 'missing':
      case 'edge':
        tone(180, .055, .115, 0, 140);
        break;
    }
  }
}
