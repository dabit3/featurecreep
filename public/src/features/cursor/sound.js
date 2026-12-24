const notes = [523, 587, 659, 784, 880, 988, 1047];

export class BenchSound {
  muted = true;
  voices = new Set();
  nextTick = 0;

  toggle() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
      } catch {
        return false;
      }
    }
    this.muted = !this.muted;
    this.master.gain.value = this.muted ? 0 : .55;
    if (this.muted) this.quiet();
    else {
      this.wake();
      this.tone(659, 784, .12, .18);
    }
    return true;
  }

  wake() {
    if (!this.muted && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  quiet() {
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.nextTick = 0;
  }

  play(source, duration, level, delay = 0, attack = .006) {
    const env = this.ctx.createGain();
    const t = this.ctx.currentTime + delay;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + attack);
    env.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(env).connect(this.master);
    this.voices.add(source);
    source.onended = () => this.voices.delete(source);
    source.start(t);
    source.stop(t + duration);
  }

  tone(from, to, duration, level, delay = 0, wave = 'sine', attack) {
    const osc = this.ctx.createOscillator();
    const t = this.ctx.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    this.play(osc, duration, level, delay, attack);
  }

  staticBurst(duration, level) {
    const rate = this.ctx.sampleRate;
    const source = this.ctx.createBufferSource();
    source.buffer = this.ctx.createBuffer(1, duration * rate, rate);
    const samples = source.buffer.getChannelData(0);
    let sample = 0;
    for (let i = 0; i < samples.length; i++) {
      sample = sample * .65 + (Math.random() - .5) * .7;
      samples[i] = sample;
    }
    this.play(source, duration, level);
  }

  proximity(distance) {
    if (this.muted || distance > 72 || this.ctx.currentTime < this.nextTick) return;
    const level = 1 - distance / 72;
    const period = .52 - .4 * level;
    this.tone(82, 73, period * 1.6, .05 + .1 * level, 0, 'triangle', .04);
    this.tone(640 + level * 300, 370, .04, .04 + level * .08);
    this.nextTick = this.ctx.currentTime + period;
  }

  event(action, count) {
    if (this.muted) return;
    if (action === 'star') {
      const f = notes[count - 1];
      this.tone(f, f, .55, .26);
      this.tone(f * 2, f * 2, .2, .115, .012);
      this.tone(f / 8, f / 2, .42, .22, .03, 'triangle', .12);
    } else if (action === 'shed') {
      this.staticBurst(.075, .62);
      this.tone(1700, 860, .045, .22, 0, 'triangle');
      this.tone(210, 58, .26, .32, .038);
    } else if (action === 'hit') {
      this.quiet();
      this.staticBurst(.7, .85);
      this.tone(154, 31, .91, .6, 0, 'triangle');
      this.tone(420, 55, .44, .19, .025, 'sawtooth');
    } else if (action === 'win') {
      [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 1.2, .18, .14 + i * .08));
    } else if (action === 'undo') {
      this.tone(660, 330, .19, .2);
    }
  }
}
