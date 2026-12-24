// One filtered noise bed for the glass, plus short envelopes on individual drops.
export class RainRadio {
  muted = true;
  audible = false;

  toggle() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      this.ctx = new Audio();
      this.volume = this.ctx.createGain();
      this.volume.gain.value = 0;
      this.volume.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.patter = this.hiss(1800, .13);
      this.swish = this.hiss(520, 0);
      this.nextDrop = this.nextBubble = 0;
    }
    this.muted = !this.muted;
    if (!this.muted) this.ctx.resume().catch(() => {});
  }

  hiss(frequency, level, decay = 0) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = !decay;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = .55;
    const amp = ctx.createGain();
    amp.gain.value = level;
    source.connect(filter).connect(amp).connect(this.volume);
    source.start();
    if (decay) {
      amp.gain.setTargetAtTime(0, ctx.currentTime, decay / 4);
      source.stop(ctx.currentTime + decay);
    }
    return amp.gain;
  }

  note(from, to, length, level, delay = 0) {
    const ctx = this.ctx;
    const time = ctx.currentTime + delay;
    const wave = ctx.createOscillator();
    const amp = ctx.createGain();
    wave.frequency.setValueAtTime(from, time);
    wave.frequency.exponentialRampToValueAtTime(to, time + length);
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(level, time + .008);
    amp.gain.exponentialRampToValueAtTime(.0001, time + length);
    wave.connect(amp).connect(this.volume);
    wave.start(time);
    wave.stop(time + length);
  }

  play(event, n) {
    if (!this.audible) return;
    if (event === 'land') {
      const pitch = [660, 784, 880, 988, 1175][n - 1];
      this.note(pitch * .8, pitch * 1.17, .13, .21);
      this.note(pitch * 1.32, pitch * 1.5, .25, .16, .1);
      if (n === 5) this.note(1568, 2093, .44, .14, .23);
    } else if (event === 'sweep') {
      this.hiss(770, .48, .42);
      this.note(390, 127, .19, .075);
    } else if (event === 'flood') {
      this.hiss(2300, .9, 1);
      this.hiss(380, 1.1, 1.5);
      this.note(150, 46, .7, .18);
    } else if (event === 'warning' || event === 'slip') {
      this.note(445, 240, .23, .13);
      this.note(384, 195, .23, .11, .18);
    }
  }

  tune(active, run) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const on = active && !this.muted;
    if (on !== this.audible) {
      this.audible = on;
      this.volume.gain.setTargetAtTime(on ? .65 : 0, now, .012);
    }
    if (!on) return;
    const water = run?.water ?? 0;
    this.patter.setTargetAtTime(.13 + (run?.wind ?? 0) * .1, now, .18);
    this.swish.setTargetAtTime(Math.min(.46, Math.abs(run?.speed ?? 0) * .65), now, .06);
    if (now > this.nextDrop) {
      const f = 900 + Math.random() * 1900;
      this.note(f, f * .67, .04 + Math.random() * .06, .018 + Math.random() * .035);
      this.nextDrop = now + .025 + Math.random() * .13;
    }
    if (water > .12 && now > this.nextBubble) {
      const f = 100 + 210 * water + 34 * Math.random();
      this.note(f, f * 1.8, .16, .105 * water);
      this.nextBubble = now + .52 - .43 * water;
    }
  }
}
