// A quiet stream under the spillway, with individual reeds, birds and bells.
export class ValleySound {
  unlock() {
    if (!this.on || !window.AudioContext) return;
    try {
      if (!this.ctx) this.start();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  start() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.stream = ctx.createGain();
    this.stream.gain.value = 0;
    this.stream.connect(this.master);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    for (const hz of [360, 2200]) {
      const water = ctx.createBufferSource();
      water.buffer = buffer;
      water.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      depth.gain.value = hz * .23;
      lfo.frequency.value = hz === 360 ? .35 : .57;
      lfo.connect(depth).connect(filter.frequency);
      lfo.start();
      water.connect(filter).connect(this.stream);
      water.start();
    }
  }

  mix(game, paused) {
    this.audible = this.on && !paused;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.audible ? .57 : 0, t, .005);
    const flow = game.phase === 'running' ? .085 + .012 * game.channels : 0;
    this.stream.gain.setTargetAtTime(flow, t, .05);
  }

  note(hz, end, volume, length, delay = 0, wave = 'sine') {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + length);
    gain.connect(this.master);
    const source = wave === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
    if (wave === 'noise') {
      source.buffer = this.noise;
    } else {
      source.type = wave;
      source.frequency.setValueAtTime(hz, t);
      source.frequency.exponentialRampToValueAtTime(end, t + length);
    }
    if (wave === 'sawtooth' || wave === 'noise') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = wave === 'noise' ? .85 : 2.1;
      filter.frequency.setValueAtTime(wave === 'noise' ? hz : 1050, t);
      filter.frequency.exponentialRampToValueAtTime(wave === 'noise' ? end : 720, t + length);
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    source.start(t);
    source.stop(t + length + .01);
  }

  bell(hz, delay, volume, duration) {
    this.note(hz, hz, volume, duration, delay);
    this.note(hz * 1.009, hz * 1.009, volume * .55, duration, delay);
    this.note(hz * 2.76, hz * 2.76, volume * .32, duration * .43, delay);
  }

  play(name, gate) {
    if (!this.ctx || !this.audible) return;
    const scale = [392, 440, 523, 587, 659, 784];
    if (name === 'open' || name === 'close') {
      const hz = name === 'open' ? 510 : 330;
      this.note(hz * 1.7, hz, .32, .12, 0, 'triangle');
      this.note(hz, hz * .48, .26, .15, .055);
      this.note(2300, 450, .18, .22, .06, 'noise');
    } else if (name === 'shoo' || name === 'sit') {
      this.note(620, 2600, .22, .48, 0, 'noise');
      this.note(365, 181, .46, .25, .01, 'sawtooth');
      if (name === 'shoo') this.note(425, 227, .49, .31, .16, 'sawtooth');
    } else if (name === 'fill') {
      this.bell(2 * scale[gate.full], 0, .075, .64);
    } else if (name === 'warning' || name === 'flood') {
      this.note(170, 48, .36, .7, 0, 'triangle');
      this.note(122, 51, .23, .65, .22);
      this.note(180, 940, .52, name === 'flood' ? 1.8 : .55, 0, 'noise');
    } else if (name === 'dry') {
      [3, 1, 0].forEach((i, n) => this.bell(scale[i] / 2, n * .18, .15, 1.4));
    } else if (name === 'won') {
      scale.forEach((hz, i) => this.bell(hz, i * .095, .13, 1.5));
      [196, 392, 587, 784, 1046].forEach(hz => this.bell(hz, .68, .12, 3.1));
    } else if (name === 'on') this.bell(784, 0, .12, .68);
  }
}
