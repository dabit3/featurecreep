export class Soundscape {
  enabled = false;
  tooth = 0;

  init() {
    const ctx = this.ctx = new AudioContext();
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;

    const surf = ctx.createBufferSource();
    surf.buffer = this.noise;
    surf.loop = true;
    this.water = ctx.createBiquadFilter();
    const level = ctx.createGain();
    level.gain.value = .09;
    surf.connect(this.water).connect(level).connect(ctx.destination);
    surf.start();
  }

  toggle() {
    if (!window.AudioContext) return;
    if (!this.ctx) this.init();
    this.enabled = !this.enabled;
    this.pause(false);
    if (this.enabled) this.pluck(660);
  }

  pause(paused) {
    if (!this.ctx) return;
    if (!this.enabled || paused) this.ctx.suspend();
    else this.ctx.resume();
  }

  sweep(type, low, high, volume, duration, delay = 0) {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const level = ctx.createGain();
    let source;
    let pitch;
    if (type === 'foam') {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      pitch = band.frequency;
      source.connect(band).connect(level);
    } else {
      source = ctx.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(level);
    }
    pitch.setValueAtTime(low, start);
    pitch.exponentialRampToValueAtTime(high, start + duration * .7);
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(volume, start + Math.min(.012, duration * .1));
    level.gain.exponentialRampToValueAtTime(.0001, start + duration);
    level.connect(ctx.destination);
    source.start(start);
    source.stop(start + duration);
  }

  pluck(hz, delay = 0) {
    this.sweep('sine', hz * 1.025, hz, .142, .66, delay);
    this.sweep('triangle', hz * 2, hz * 2, .046, .21, delay);
  }

  update(game, time) {
    if (!this.enabled) return;
    const deep = ['reel', 'focus', 'photo', 'broken'].includes(game.phase);
    const cutoff = (deep ? 260 : 940) * (1 + Math.sin(time * 1.2) * .35);
    this.water.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, .15);
    const tooth = Math.floor(game.turns * 4);
    if (game.phase === 'reel' && tooth !== this.tooth && game.pulling) {
      this.sweep('foam', 5000, 1800, .19, .05);
      this.sweep('triangle', 520 + 770 * game.tension, 340, .065, .045);
    }
    this.tooth = tooth;
  }

  play(event) {
    if (!this.enabled) return;
    switch (event) {
      case 'cast':
        this.sweep('foam', 530, 5600, .42, .56, .22);
        this.sweep('triangle', 390, 1490, .064, .57, .28);
        break;
      case 'bite':
        this.sweep('sine', 190, 50, .35, .4);
        this.pluck(780, .09);
        break;
      case 'splash':
      case 'flip':
      case 'throw':
        this.sweep('foam', 2600, 110, .57, 1.1);
        for (let i = 0; i < 8; i++) {
          const f = 220 + Math.random() * 660;
          this.sweep('sine', f, f * 2, .065, .09, Math.random() * .6);
        }
        break;
      case 'danger':
      case 'warning':
        this.sweep('triangle', 214, 124, .18, .28);
        this.sweep('triangle', 280, 164, .18, .33, .15);
        break;
      case 'yank':
      case 'broken':
        this.sweep('foam', 7400, 380, .64, .22);
        this.sweep('triangle', 650, 51, .21, .37);
        if (event === 'broken') this.sweep('sine', 255, 85, .16, 1.1, .24);
        break;
      case 'dodge':
        this.pluck(523);
        this.pluck(784, .09);
        break;
      case 'focus':
      case 'released':
        [392, 494, 587, 784].forEach((freq, i) => this.pluck(freq, i * .095));
        break;
      case 'photo':
        this.sweep('foam', 7200, 900, .6, .105);
        this.sweep('foam', 1300, 2400, .42, .16, .079);
        this.sweep('sine', 350, 90, .16, .12, .085);
        break;
    }
  }
}
