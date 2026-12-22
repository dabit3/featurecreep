export class Breakers {
  enabled = false;

  setup() {
    const ctx = this.ctx = new AudioContext();
    const buffer = this.foam = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.out = ctx.createDynamicsCompressor();
    this.out.connect(ctx.destination);
    const wash = ctx.createGain();
    wash.gain.value = .088;
    wash.connect(this.out);
    const surf = this.noise(620, .65);
    surf.connect(wash);
    const tide = ctx.createOscillator();
    tide.frequency.value = .153;
    const swell = ctx.createGain();
    swell.gain.value = .056;
    tide.connect(swell).connect(wash.gain);
    tide.start();
    this.wind = this.noise(345, 2.5);
    this.air = ctx.createGain();
    this.air.gain.value = 0;
    this.wind.connect(this.air).connect(this.out);
    this.clear();
  }

  noise(hz, q) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.foam;
    source.loop = true;
    const wave = this.ctx.createBiquadFilter();
    wave.type = 'bandpass';
    wave.frequency.value = hz;
    wave.Q.value = q;
    source.connect(wave);
    source.start();
    return wave;
  }

  clear() {
    if (!this.ctx) return;
    this.bus?.disconnect();
    this.bus = this.ctx.createGain();
    this.bus.connect(this.out);
    this.breeze(0);
  }

  toggle() {
    if (!this.ctx) {
      try {
        this.setup();
      } catch {
        this.ctx?.close().catch(() => {});
        this.ctx = null;
        return false;
      }
    }
    this.enabled = !this.enabled;
    this.clear();
    this.pause(false);
    this.play('refill');
    return this.enabled;
  }

  pause(paused) {
    if (!this.ctx) return;
    if (paused || !this.enabled) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  breeze(force) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.air.gain.setTargetAtTime(force * .31, now, .09);
    this.wind.frequency.setTargetAtTime(275 + force * 440, now, .13);
  }

  note(from, to, gain, length, delay = 0, noise = false) {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    const envelope = ctx.createGain();
    let tone = source;
    if (noise) {
      source.buffer = this.foam;
      tone = ctx.createBiquadFilter();
      tone.type = 'bandpass';
      tone.Q.value = .8;
      source.connect(tone);
    }
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + length);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + .007);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
    tone.connect(envelope).connect(this.bus);
    source.start(start);
    source.stop(start + length);
  }

  play(type) {
    if (!this.enabled) return;
    if (type === 'rain') {
      this.note(5600, 1600, .14, .46, 0, true);
      for (let i = 0; i < 13; i++) {
        this.note(700 + Math.random() * 800, 330, .025, .044, Math.random() * .28);
      }
    } else if (type === 'bind' || type === 'stop') {
      this.note(415, 830, .12, .2);
      this.note(1250, 3500, .27, .26, 0, true);
    } else if (type === 'refill' || type === 'condense') {
      this.note(440, 1319, .065, .17);
      this.note(988, 1480, .04, .11, .073);
    } else if (type === 'pat' || type === 'built') {
      for (let i = 0; i < (type === 'pat' ? 3 : 1); i++) {
        this.note(248, 93, .16, .14, i * .19);
        this.note(850, 290, .22, .14, i * .19, true);
      }
    } else if (type === 'fall' || type === 'crumble') {
      this.note(1470, 180, .34, .71, 0, true);
      for (let i = 0; i < 10; i++) {
        this.note(750 + Math.random() * 1600, 315, .21, .16, Math.random() * .38, true);
      }
    } else if (type === 'warning' || type === 'gust') {
      for (let i = 0; i < (type === 'gust' ? 4 : 2); i++) {
        this.note(3100, 350, .25, .116, i * .14, true);
        this.note(360, 105, .063, .09, i * .14);
      }
    } else if (type === 'win' || type === 'loss') {
      const tune = type === 'win' ? [523, 659, 784, 1047, 1319, 1568] : [392, 330, 247];
      tune.forEach((hz, i) => {
        this.note(hz, hz, .13, 1.45, i * .145);
        this.note(hz * 2.01, hz * 2, .026, .54, i * .145);
      });
    }
  }
}
