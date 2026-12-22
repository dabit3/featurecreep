export class MailSounds {
  enabled = false;

  start() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.noise = ctx.createBuffer(1, ctx.sampleRate * .5, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.master = ctx.createDynamicsCompressor();
      this.master.connect(ctx.destination);
      this.clear();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  clear() {
    if (!this.ctx) return;
    this.out?.disconnect();
    this.out = this.ctx.createGain();
    this.out.connect(this.master);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.start();
      this.play('pin');
    } else this.clear();
    return this.enabled;
  }

  tone(from, to, length, volume, delay = 0, type = 'sine') {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + .005);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + length);
    envelope.connect(this.out);
    let source;
    let pitch;
    if (type === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      pitch = band.frequency;
      source.connect(band).connect(envelope);
    } else {
      source = ctx.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(envelope);
    }
    pitch.setValueAtTime(from, t);
    pitch.exponentialRampToValueAtTime(to, t + length);
    source.start(t);
    source.stop(t + length);
  }

  play(name, i = 0) {
    if (!this.enabled || !this.ctx) return;
    const tone = this.tone.bind(this);
    if (['perfect', 'pin', 'miss', 'delivered'].includes(name)) {
      tone(152, 44, .25, .42);
      tone(1900, 380, .12, .28, 0, 'noise');
      tone(476, 226, .08, .11, .02, 'triangle');
    }
    if (name === 'pin' || name === 'perfect') {
      const note = [523, 659, 784][i];
      tone(note, note, .56, .14, .045);
      if (name === 'perfect') tone(note * 2, note * 2, .47, .09, .105);
    } else if (name === 'miss') {
      tone(234, 111, .37, .15, .04, 'triangle');
    } else if (name === 'peel' || name === 'throw') {
      tone(440, 6200, .42, .15, 0, 'noise');
      tone(1300, 320, .15, .13, .1, 'noise');
    } else if (name === 'step') {
      tone(125 + Math.random() * 46, 68, .074, .095);
      tone(2700, 840, .07, .07, 0, 'noise');
    } else if (name === 'tick') {
      tone(1020, 760, .1, .1, 0, 'triangle');
      // Short, uneven brass hinge squeaks in the last seconds.
      for (let j = 0; j < 3; j++) tone(510 + j * 80, 370, .145, .025, .045 * j, 'triangle');
    } else if (name === 'closed' || name === 'stranded') {
      tone(640, 100, .24, .25, 0, 'noise');
      tone(340, 80, .35, .26, 0, 'triangle');
      tone(220, 165, .9, .12, .2);
    } else if (name === 'delivered' || name === 'start') {
      const notes = name === 'start' ? [440, 659] : [523, 659, 784, 1046, 1568];
      notes.forEach((hz, j) => {
        tone(hz, hz, .72, .11, .1 * j);
        tone(hz * 2.01, hz * 2, .34, .035, .1 * j);
      });
    }
  }
}
