// One short loop of filtered noise supplies both the rolling grain and chips.
export class CabinetSound {
  enabled = false;
  moving = false;

  setup() {
    const ctx = this.ctx = new AudioContext();
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (.73 + .25 * Math.sin(87 * i / ctx.sampleRate));
    }
    const roll = this.roll = ctx.createBufferSource();
    const body = ctx.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 230;
    body.Q.value = .8;
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    roll.buffer = this.noise;
    roll.loop = true;
    roll.connect(body).connect(this.level).connect(this.out);
    roll.start();
  }

  toggle() {
    if (!this.ctx) this.setup();
    this.enabled = !this.enabled;
    if (this.enabled) this.ctx.resume();
    this.suspend(false);
    if (this.enabled) this.bell(740, .32);
  }

  suspend(paused) {
    if (!this.ctx) return;
    this.out.gain.value = this.enabled && !paused ? .65 : 0;
    if (paused || !this.enabled) this.rolling(0);
  }

  rolling(speed) {
    if (!this.ctx || (!speed && !this.moving)) return;
    this.moving = !!speed;
    const t = this.ctx.currentTime;
    this.level.gain.setTargetAtTime(Math.min(.23, speed / 2450), t, .035);
    this.roll.playbackRate.setTargetAtTime(.48 + speed / 620, t, .04);
  }

  note(from, to, duration, level, delay = 0, type = 'sine') {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const gain = ctx.createGain();
    const source = from ? ctx.createOscillator() : ctx.createBufferSource();
    if (from) {
      source.type = type;
      source.frequency.setValueAtTime(from, t);
      source.frequency.exponentialRampToValueAtTime(to, t + duration);
    } else source.buffer = this.noise;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + .003);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(gain).connect(this.out);
    source.start(t);
    source.stop(t + duration);
  }

  bell(f, length, delay = 0) {
    this.note(f, f, length, .18, delay);
    this.note(f * 2.03, f * 2.03, length * .42, .086, delay);
    this.note(f * 3.7, f * 3.7, length * .18, .033, delay);
  }

  play(type) {
    if (!this.enabled) return;
    switch (type) {
      case 'peck':
        for (const delay of [.05, .123, .19]) {
          this.note(670 - delay * 1320, 174, .085, .32, delay, 'triangle');
          this.note(0, 0, .045, .08, delay);
        }
        this.note(0, 0, .21, .065, .2);
        break;
      case 'rail':
      case 'locked':
        if (this.ctx.currentTime - this.lastKnock < .055) break;
        this.lastKnock = this.ctx.currentTime;
        this.note(230, 97, .09, .18, 0, 'triangle');
        break;
      case 'launch':
      case 'eject':
        this.note(158, 640, .21, .2, 0, 'triangle');
        this.note(70, 43, .19, .3);
        this.note(0, 0, .085, .07);
        break;
      case 'catch':
        this.note(384, 86, .18, .33);
        this.bell(528, .36, .09);
        break;
      case 'bank':
      case 'bump':
      case 'star':
        this.note(387, 117, .115, .35, 0, 'triangle');
        this.bell(type === 'star' ? 880 : 1175, .53);
        if (type === 'bank') this.bell(1568, .6, .11);
        break;
      case 'lost':
        this.note(214, 71, .56, .2, 0, 'triangle');
        break;
      case 'won':
        [523, 659, 784, 1046, 1568].forEach((f, i) => this.bell(f, 1.25, i * .115));
        break;
    }
  }
}
