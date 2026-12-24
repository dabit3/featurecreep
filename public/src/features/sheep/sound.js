// The whole mix goes through one bus. Retire it on silence so no scheduled
// chime, footstep or word from the old run can come back on resume.
export class NightSounds {
  constructor() {
    this.words = fetch(new URL('./art/count.mp3', import.meta.url))
      .then(response => response.ok ? response.arrayBuffer() : null).catch(() => null);
  }

  get audible() {
    return !!this.bus && this.ctx.state === 'running';
  }

  enable() {
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
        this.master = ctx.createGain();
        this.master.gain.value = .82;
        this.master.connect(ctx.destination);
        this.rustle = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.rustle.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.words.then(async bytes => {
          if (bytes) this.voice = await ctx.decodeAudioData(bytes);
        }).catch(() => {}); // The synthesized count still plays offline.
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (!this.bus) {
        this.bus = this.ctx.createGain();
        this.bus.connect(this.master);
      }
    } catch {
      this.quiet();
    }
  }

  quiet() {
    this.bus?.disconnect();
    this.bus = null;
  }

  channel(volume, pan = 0) {
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = pan;
      gain.connect(stereo).connect(this.bus);
    } else {
      gain.connect(this.bus);
    }
    return gain;
  }

  note(hz, end, duration, volume, pan, delay = 0, type = 'sine') {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const source = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
    const amp = this.channel(0, pan);
    let pitch;
    if (type === 'noise') {
      source.buffer = this.rustle;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      source.connect(filter).connect(amp);
      pitch = filter.frequency;
    } else {
      source.type = type;
      source.connect(amp);
      pitch = source.frequency;
    }
    pitch.setValueAtTime(hz, t);
    pitch.exponentialRampToValueAtTime(end, t + duration);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume, t + Math.min(.009, duration / 5));
    amp.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.start(t);
    source.stop(t + duration + .01);
  }

  chime(hz, volume, pan, delay = 0) {
    this.note(hz, hz, .52, volume, pan, delay);
    this.note(hz * 2.01, hz * 2, .22, volume * .47, pan, delay);
    this.note(hz * 3.8, hz * 3.8, .1, volume * .18, pan, delay);
  }

  // One second per number in the recording; the last two seconds are
  // the wake-up line. Keep speech central, distinct from the moving sounds.
  say(index, delay) {
    if (!this.voice) return;
    const word = this.ctx.createBufferSource();
    word.buffer = this.voice;
    word.connect(this.channel(.88));
    word.start(this.ctx.currentTime + delay, index, index === 20 ? 2 : 1);
  }

  hoof(pan) {
    if (!this.bus) return;
    this.note(170, 65, .106, .17, pan, 0, 'triangle');
    this.note(1500, 300, .085, .12, pan, 0, 'noise');
    this.note(210, 100, .077, .105, pan, .072, 'triangle');
  }

  play(event, run) {
    if (!this.bus) return;
    const over = run.pass === 'over';
    const side = over ? -.62 : .62;
    switch (event) {
      case 'creak':
        this.note(310, 670, .16, .068, side, 0, 'triangle');
        this.note(400, 740, .128, .06, side, .05, 'noise');
        break;
      case 'bell':
        if (over) {
          this.chime(1174.66, .34, side);
        } else {
          this.chime(784, .32, side);
          this.chime(587.33, .29, side, .085);
        }
        break;
      case 'jump':
        this.note(480, 3400, .45, .29, -.45, 0, 'noise');
        this.note(233, 932, .31, .12, -.22);
        break;
      case 'land':
        this.note(145, 55, .2, .21, .46);
        this.note(2200, 460, .25, .18, .46, 0, 'noise');
        break;
      case 'duck':
        for (let i = 0; i < 6; i++) {
          this.note(920 + i * 165, 350, .12, .19, .6 - .24 * i, i * .075, 'noise');
          this.note(202, 88, .08, .095, .6 - .24 * i, i * .075);
        }
        break;
      case 'count':
        this.chime([392, 494, 587, 740, 880, 740, 587, 494][run.laps % 8], .095, 0);
        this.say(run.laps, 0);
        break;
      case 'lost':
        this.note(360, 80, .37, .29, 0, 0, 'triangle');
        this.note(900, 100, .14, .37, 0, 0, 'noise');
        this.say(20, .35);
        break;
      case 'won':
        [659, 587, 494, 392, 330, 392, 196].forEach((hz, i) => {
          this.chime(hz, .13, Math.sin(i) * .35, .54 + .42 * i);
          this.note(hz / 2, hz / 2, 1.45, .063, 0, .54 + .42 * i);
        });
    }
  }
}
