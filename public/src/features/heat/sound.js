export class Sound {
  enabled = false;

  toggle() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const c = this.ctx;
      this.bus = c.createGain();
      this.bus.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const wind = c.createBufferSource();
      wind.buffer = this.noise;
      wind.loop = true;
      this.roar = c.createBiquadFilter();
      this.roar.type = 'lowpass';
      this.engine = c.createGain();
      this.engine.gain.value = 0;
      wind.connect(this.roar).connect(this.engine).connect(this.bus);
      wind.start();
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.ctx.resume().catch(() => {});
    else this.engine.gain.setTargetAtTime(0, this.ctx.currentTime, .018);
    this.silence(!this.enabled);
    if (this.enabled) this.note(560, 910, .12, .06);
    return this.enabled;
  }

  silence(mute) {
    if (!this.ctx) return;
    this.bus.gain.setTargetAtTime(this.enabled && !mute ? .74 : 0, this.ctx.currentTime, .018);
  }

  note(hz, to, duration, level, delay = 0, type = 'sine') {
    if (!this.enabled) return;
    const c = this.ctx;
    const start = c.currentTime + delay;
    const gain = c.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + .003);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(this.bus);
    const noise = type === 'noise';
    const source = noise ? c.createBufferSource() : c.createOscillator();
    const filter = noise ? c.createBiquadFilter() : source;
    if (noise) {
      source.buffer = this.noise;
      filter.type = 'bandpass';
      source.connect(filter);
    } else {
      source.type = type;
    }
    filter.frequency.setValueAtTime(hz, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    filter.connect(gain);
    source.start(start);
    source.stop(start + duration);
  }

  update(race) {
    if (!this.enabled) return;
    const t = this.ctx.currentTime;
    const burn = race.engines.reduce((sum, m) => sum + m.thrust, 0) * .25;
    const speed = race.time / race.heat.duration;
    this.roar.frequency.setTargetAtTime(250 * burn + speed * 460 + 45 * Math.sin(t * 9), t, .09);
    this.engine.gain.setTargetAtTime(race.running ? .5 + speed * .17 : 0, t, .1);
    if (race.grip && (!this.last || this.last < t)) {
      const strain = Math.min(1.6, race.load);
      const pitch = 160 + strain * 480;
      this.note(pitch, pitch * 1.23, .116, .027 + strain * .024, 0, 'triangle');
      this.note(1340, 530, .07, .105, 0, 'noise');
      this.last = t + .142 - .067 * strain + Math.random() * .02;
    }
  }

  finish(result) {
    if (result === 'snapped') {
      this.note(3400, 95, .48, .85, 0, 'noise');
      this.note(810, 61, .35, .22, 0, 'triangle');
    } else {
      this.note(6700, 600, .11, .56, 0, 'noise');
      this.note(3900, 300, .15, .55, .08, 'noise');
      this.note(340, 68, .15, .13, .09);
      if (result === 'tie') {
        [440, 554, 659, 880].forEach((n, i) => this.note(n, n, .6, .1, .27 + .088 * i));
      }
    }
  }
}
