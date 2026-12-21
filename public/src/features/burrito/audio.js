import { clamp } from './flight.js';

// A low turbine, a band of turbulent air, and a much less expensive appliance.
export class Kitchen {
  enabled = false;

  toggle() {
    if (!this.context) {
      if (!window.AudioContext) return;
      const ctx = this.context = new AudioContext();
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.engine = ctx.createOscillator();
      this.engine.type = 'triangle';
      this.thrum = ctx.createGain();
      this.thrum.gain.value = 0;
      this.engine.connect(this.thrum).connect(this.master);
      this.engine.start();
      const air = ctx.createBufferSource();
      air.buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = air.buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      air.loop = true;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'bandpass';
      this.hiss = ctx.createGain();
      this.hiss.gain.value = 0;
      air.connect(this.filter).connect(this.hiss).connect(this.master);
      air.start();
    }
    this.enabled = !this.enabled;
    const ctx = this.context;
    ctx.resume().catch(() => {});
    this.master.gain.setTargetAtTime(this.enabled ? .62 : 0, ctx.currentTime, .01);
    if (this.enabled) this.note(720, .14, .15);
  }

  note(hz, duration, volume, delay = 0, end = hz, wave = 'sine') {
    if (!this.enabled) return;
    const ctx = this.context, start = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), envelope = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .004);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    osc.connect(envelope).connect(this.master);
    osc.start(start);
    osc.stop(start + duration);
  }

  throttle(flight, thrust) {
    if (!this.context) return;
    const t = this.context.currentTime;
    const run = this.enabled && flight?.phase === 'flying';
    this.thrum.gain.setTargetAtTime(run ? .066 + .036 * thrust : 0, t, .055);
    this.hiss.gain.setTargetAtTime(run ? .16 * clamp(flight.heat, .1, 2) : 0, t, .075);
    if (!run) return;
    this.engine.frequency.setTargetAtTime(27 + flight.speed * 6 + thrust * 18, t, .09);
    this.filter.frequency.setTargetAtTime(300 + 1050 * clamp(flight.heat) + 520 * thrust, t, .12);
  }

  result(phase) {
    this.throttle(null);
    if (phase === 'served') {
      // The spring releasing, then the slightly inharmonic modes of a steel bell.
      this.note(236, .06, .22, 0, 69, 'triangle');
      for (const [hz, duration, gain] of [
        [1318, 2.6, .31], [1323, 1.7, .12], [2629, 1.1, .11],
        [3654, .76, .08], [5278, .4, .048], [7160, .14, .018],
      ]) this.note(hz, duration, gain, .044);
    } else if (phase === 'burnt') {
      this.note(178, .46, .21, 0, 46, 'sawtooth');
      this.note(97, .65, .16, .12, 33, 'triangle');
    } else {
      [988, 740, 493, 247].forEach((hz, i) => this.note(hz, .43, .18, .12 * i, hz * .93));
    }
  }
}
