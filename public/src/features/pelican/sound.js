// All cues have a visible counterpart. Nothing is allocated until opt-in.
export class PierSounds {
  enabled = false;

  toggle() {
    if (this.enabled) {
      this.enabled = false;
      this.silence();
      return;
    }
    this.ctx ??= new AudioContext();
    this.ctx.resume();
    this.enabled = true;
    this.play('bell');
  }

  silence() {
    this.bus?.disconnect();
    this.bus = null;
  }

  play(cue) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.gain.value = .55;
      this.bus.connect(ctx.destination);
    }
    const now = ctx.currentTime;
    const envelope = (node, t, life, volume) => {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, t + life);
      node.connect(gain).connect(this.bus);
    };
    const tone = (delay, hz, end, life, volume = .16, type = 'sine') => {
      const o = ctx.createOscillator(), at = now + delay;
      o.type = type;
      o.frequency.setValueAtTime(hz, at);
      o.frequency.exponentialRampToValueAtTime(end, at + life * .8);
      envelope(o, at, life, volume);
      o.start(at);
      o.stop(at + life);
    };
    const noise = (delay, hz, life, volume) => {
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * life), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const filter = ctx.createBiquadFilter(), source = ctx.createBufferSource();
      source.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      source.connect(filter);
      envelope(filter, now + delay, life, volume);
      source.start(now + delay);
    };
    const ding = (at, hz) => {
      tone(at, hz, hz, .62, .21);
      tone(at, hz * 2.01, hz * 2, .38, .065);
      tone(at, hz * 3.9, hz * 3.9, .14, .028);
    };
    switch (cue) {
      case 'press':
        tone(0, 490, 1080, .09, .1, 'triangle');
        tone(.045, 1030, 335, .12, .08);
        break;
      case 'lift':
        tone(0, 335, 760, .09, .065);
        break;
      case 'keys':
        [2160, 3712, 2650, 4190, 2080, 3220].forEach((f, i) => {
          tone(i * .054, f, f * .99, .26, .105);
          noise(i * .054, 5900, .06, .27);
        });
        break;
      case 'watch':
        for (let i = 0; i < 4; i++) {
          tone(i * .31, i % 2 ? 1220 : 1770, 740, .061, .22);
          noise(i * .31, 3900, .04, .5);
        }
        break;
      case 'shell':
        for (const at of [0, .14]) {
          noise(at, 1350, .062, .78);
          tone(at, 850, 470, .105, .26, 'triangle');
          tone(at, 1790, 1690, .12, .085);
        }
        break;
      case 'sandal':
        noise(0, 590, .21, .7);
        tone(0, 260, 85, .19, .35);
        break;
      case 'camera':
        noise(0, 520, .2, .93);
        noise(.12, 2300, .1, .58);
        tone(.15, 1730, 1680, .13, .1);
        break;
      case 'glasses':
        tone(0, 1690, 1150, .085, .22, 'triangle');
        noise(.06, 2470, .075, .42);
        break;
      case 'duck':
        tone(0, 690, 1240, .17, .18, 'triangle');
        tone(.112, 1320, 470, .22, .23, 'triangle');
        break;
      case 'crab':
        for (const at of [0, .08, .35, .43]) noise(at, 3500, .082, .77);
        break;
      case 'tin':
        [692, 971, 1930, 2902].forEach(f => tone(0, f, f * .993, .58, .095));
        break;
      case 'quiver':
        for (let i = 0; i < 8; i++) {
          tone(i * .048, 320 + i * 33, 180, .06, .21, 'triangle');
          noise(i * .048, 1500, .043, .25);
        }
        break;
      case 'laugh':
        for (const [i, f] of [390, 470, 410, 510, 308].entries()) {
          const at = i * .145;
          tone(at, f, f * .5, .21, .29, 'triangle');
          tone(at, f * 1.96, f, .18, .11);
          noise(at, 810, .15, .26);
        }
        noise(.66, 410, 1.16, .98);
        noise(.76, 2750, .86, .58);
        for (let i = 0; i < 8; i++) tone(.69 + i * .06, 221 + i * 47, 980, .13, .086);
        break;
      case 'won':
        [659, 831, 988, 1319].forEach((f, i) => ding(.12 * i, f));
        break;
      case 'bell':
        ding(0, 988);
        ding(.105, 1319);
    }
  }
}
