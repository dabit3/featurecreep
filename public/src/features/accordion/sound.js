// All envelopes run on the audio clock, including the distant answer.
export class Terrace {
  enabled = false;

  start() {
    if (!this.enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) {
      this.enabled = false;
      return;
    }
    if (!this.ctx) {
      const ctx = this.ctx = new Audio();
      const output = this.output = ctx.createGain();
      output.gain.value = .64;
      const limiter = ctx.createDynamicsCompressor();
      limiter.connect(ctx.destination);
      output.connect(limiter);
      for (const time of [.094, .186]) {
        const echo = ctx.createDelay();
        echo.delayTime.value = time;
        const wet = ctx.createGain();
        wet.gain.value = .12;
        output.connect(echo).connect(wet).connect(limiter);
      }
      const partials = [0, 1, .65, .42, .25, .13, .18, .11, .04, .05, .012, .025];
      this.reed = ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
      this.air = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.air.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.reset();
    }
    this.ctx.resume().catch(() => {});
  }

  reset() {
    if (!this.ctx) return;
    this.bus?.disconnect();
    this.bus = this.ctx.createGain();
    this.bus.connect(this.output);
  }

  toggle() {
    this.enabled = !this.enabled;
    this.reset();
    if (this.enabled) this.start();
  }

  play(event, pitch) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const envelope = (source, delay, attack, duration, amplitude, filter) => {
      const volume = ctx.createGain();
      const t = ctx.currentTime + delay;
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(amplitude, t + attack);
      volume.gain.exponentialRampToValueAtTime(.0001, t + duration);
      (filter ? source.connect(filter) : source).connect(volume).connect(this.bus);
      source.start(t);
      source.stop(t + duration + .01);
    };
    const tone = (hz, end, delay, duration, level, type = 'sine', attack = .003) => {
      const osc = ctx.createOscillator();
      if (type === 'reed') osc.setPeriodicWave(this.reed);
      else osc.type = type;
      const start = ctx.currentTime + delay;
      osc.frequency.setValueAtTime(hz, start);
      osc.frequency.exponentialRampToValueAtTime(end, start + duration * .52);
      envelope(osc, delay, attack, duration, level);
    };
    const air = (hz, q, delay, length, level, attack = .004) => {
      const source = ctx.createBufferSource();
      source.buffer = this.air;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = q;
      envelope(source, delay, attack, length, level, filter);
    };
    switch (event) {
      case 'signal':
        for (const [ratio, level] of [[1, .2], [1.008, .15], [.994, .125], [1.5, .08], [2, .095], [.5, .1]]) {
          const hz = pitch * ratio;
          tone(hz * .987, hz, 0, 1.64, level, 'reed', .083);
          tone(hz, hz * 1.003, .54, 1.14, level * .48, 'reed', .097);
        }
        air(2180, 1, 0, .52, .078, .062);
        break;
      case 'slide':
        air(2100, 2, 0, .14, .15);
        tone(560, 383, .025, .089, .048);
        break;
      case 'whistle':
        for (const hz of [1955, 2025, 2475]) {
          tone(hz * .81, hz, 0, .44, .051, 'sine', .046);
        }
        air(4500, 3, 0, .24, .055);
        break;
      case 'strike':
        tone(177, 47, 0, .31, .72);
        air(744, .67, .005, .155, .87);
        air(3770, .7, .028, .11, .43);
        break;
      case 'save':
      case 'blocked':
        tone(237, 93, 0, .23, .45);
        air(1140, .77, 0, .18, .84);
        air(1950, 1, .054, .115, .4);
        break;
      case 'frame':
        for (const hz of [440, 693, 1155, 1837, 2671]) {
          tone(hz, hz * .995, 0, .73, .115);
        }
        air(3220, 1, 0, .17, .65);
        break;
      case 'goal':
      case 'late':
      case 'conceded':
        air(5860, .86, 0, .42, .44, .037);
        air(810, .9, .05, .62, .54, .035);
        break;
      case 'roar':
        air(778, 1.7, .078, 1.95, .63, .23);
        air(1345, 2.8, .14, 1.8, .29, .21);
        for (const hz of [269, 327, 358, 423, 533]) {
          tone(hz, hz * 1.23, .12, 1.36, .022, 'triangle', .31);
        }
        break;
      case 'groan':
        air(537, 2, .04, 1.56, .56, .27);
        for (const hz of [254, 289, 326, 388]) tone(hz, hz * .71, .13, 1.4, .022, 'triangle', .16);
        break;
    }
  }
}
