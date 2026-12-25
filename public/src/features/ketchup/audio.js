export class DinerSounds {
  voices = new Set();

  unlock() {
    if (!this.on || !window.AudioContext) return;
    try {
      if (!this.ctx) {
        const ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.gain.value = .55;
        this.master.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch { /* Sound is optional. */ }
  }

  silence() {
    for (const voice of this.voices) {
      voice.disconnect();
      voice.stop();
    }
    this.voices.clear();
  }

  play(name, pitch = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const note = (from, to, level, length, delay = 0, noise = false) => {
      const time = ctx.currentTime + delay;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, time);
      env.gain.linearRampToValueAtTime(level, time + .006);
      env.gain.exponentialRampToValueAtTime(.0001, time + length);
      env.connect(this.master);
      const voice = noise ? ctx.createBufferSource() : ctx.createOscillator();
      let source = voice;
      if (noise) {
        voice.buffer = this.noise;
        source = ctx.createBiquadFilter();
        source.type = 'bandpass';
        source.Q.value = .84;
        voice.connect(source);
      }
      source.frequency.setValueAtTime(from * pitch, time);
      source.frequency.exponentialRampToValueAtTime(to * pitch, time + length * .66);
      source.connect(env);
      this.voices.add(voice);
      voice.onended = () => {
        this.voices.delete(voice);
        voice.disconnect();
        env.disconnect();
      };
      voice.start(time);
      voice.stop(time + length);
    };

    if (['tap', 'glug', 'squirt', 'wave'].includes(name)) {
      note(1400, 280, .58, .104, 0, true);
      note(162, 70, .62, .155);
      note(634, 615, .13, .25, .006);
      note(1251, 1229, .065, .13, .008);
    }
    if (name === 'glug' || name === 'squirt') {
      note(132, 366, .44, .19, .06);
      note(174, 417, .23, .16, .13);
    }
    if (name === 'squirt') {
      note(3260, 470, .45, .46, .061, true);
      note(618, 144, .22, .26, .04);
    }
    if (name === 'wave' || name === 'spill' || name === 'double') {
      const big = name === 'wave';
      note(2720, 195, big ? .9 : .61, big ? 1.4 : .44, .035, true);
      if (big) note(103, 39, .53, 1.25);
      for (let i = 0; i < (big ? 19 : 4); i++) {
        note(103 + (i * 61) % 212, 394 + i * 63, .24, .15, .044 + i * .048);
      }
    }
    if (name === 'won' || name === 'clean') {
      const f = name === 'won' ? 1319 : 880;
      note(f, f, .17, name === 'won' ? 1.3 : .47);
      note(f * 2.63, f * 2.63, .062, .32);
      if (name === 'won') note(f * 1.333, f * 1.333, .14, 1.2, .18);
    }
    if (name === 'missed' || name === 'double') {
      note(275, 244, .32, .4);
      note(196, 126, .34, .6, .18);
    }
  }
}
