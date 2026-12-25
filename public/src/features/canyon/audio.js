export class RelayAudio {
  unlock() {
    if (!this.on || !window.AudioContext) return;
    try {
      if (!this.ctx) this.setup();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // Sound is optional on devices with unavailable audio hardware.
      this.ctx = null;
    }
  }

  setup() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.bed = ctx.createGain();
    this.bed.gain.value = 0;
    this.bed.connect(this.master);
    this.motor = ctx.createOscillator();
    this.motor.type = 'triangle';
    this.motor.connect(this.bed);
    this.motor.start();
    const air = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    air.buffer = buffer;
    air.loop = true;
    this.wind = ctx.createBiquadFilter();
    this.wind.type = 'bandpass';
    this.wind.Q.value = 1.5;
    air.connect(this.wind).connect(this.bed);
    air.start();
  }

  mix(game, paused) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const audible = this.on && !paused;
    this.master.gain.setTargetAtTime(audible ? .46 : 0, now, .006);
    this.bed.gain.setTargetAtTime(audible && game.phase === 'running' ? .072 : 0, now, .04);
    this.motor.frequency.setTargetAtTime(86 + game.charge * .39, now, .06);
    this.wind.frequency.setTargetAtTime(470 + Math.abs(game.vx) + 120 * Math.sin(now * 1.8), now, .09);
  }

  tone(hz, end, duration, volume, delay = 0, type = 'sine') {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const source = ctx.createOscillator();
    const envelope = ctx.createGain();
    source.type = type;
    source.frequency.setValueAtTime(hz, t);
    source.frequency.exponentialRampToValueAtTime(end, t + duration);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + .009);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(envelope).connect(this.master);
    source.start(t);
    source.stop(t + duration + .01);
  }

  play(cue) {
    if (!this.on || !this.ctx) return;
    if (cue === 'on') this.tone(590, 880, .24, .21);
    if (cue === 'jump') {
      this.tone(205, 852, .29, .4, 0, 'triangle');
      this.tone(120, 240, .105, .25);
    }
    if (cue === 'land') this.tone(150, 48, .14, .47, 0, 'triangle');
    if (cue === 'erase') {
      this.tone(1400, 960, .048, .12, 0, 'square');
      this.tone(784, 392, .12, .17, .046, 'triangle');
    }
    if (cue === 'low') this.tone(790, 740, .16, .19);
    if (cue === 'won') {
      [261.63, 329.63, 392, 523.25, 783.99, 1046.5].forEach((hz, i) => {
        this.tone(hz, hz, 1.25, .26, i * .08);
        this.tone(hz * 2, hz * 2.005, .6, .07, i * .08);
      });
    }
    if (['empty', 'dots', 'fall'].includes(cue)) {
      this.tone(392, 196, .27, .26, 0, 'triangle');
      this.tone(220, 55, .65, .35, .19, 'triangle');
    }
  }
}
