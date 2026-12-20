import { HZ } from './flight.js';

// The engine and tyre noise share one continuous filtered noise bed.
export function flightAudio() {
  let ctx, filter, air, turbine, engine, enabled = false;
  function init() {
    ctx = new AudioContext();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    air = ctx.createGain();
    air.gain.value = 0;
    noise.connect(filter).connect(air).connect(ctx.destination);
    noise.start();
    turbine = ctx.createOscillator();
    turbine.type = 'triangle';
    engine = ctx.createGain();
    engine.gain.value = 0;
    turbine.connect(engine).connect(ctx.destination);
    turbine.start();
  }
  function chirp(from, to, duration, gain, delay = 0) {
    if (!enabled) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }
  function quiet() {
    if (!ctx) return;
    air.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    engine.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
  }
  return {
    toggle() {
      if (!ctx) init();
      enabled = !enabled;
      if (enabled) {
        ctx.resume();
        chirp(480, 940, 0.19, 0.09);
      } else {
        quiet();
        ctx.suspend();
      }
      return enabled;
    },
    quiet,
    update(s, last) {
      if (!enabled) return;
      if (s.result) {
        quiet();
        if (s.result === 'landed') {
          [440, 554, 659, s.load >= 99 ? 1320 : 880].forEach((hz, i) =>
            chirp(hz, hz, 0.58, 0.09, i * 0.105));
        } else chirp(s.result === 'cooked' ? 920 : 180, 34, 0.95, 0.21);
        return;
      }
      const t = ctx.currentTime;
      const power = s.speed / s.strip.speed;
      const thrust = s.lifting || s.entry > 0;
      filter.frequency.setTargetAtTime(460 + s.entry * 2200 + (s.locked ? 1900 : thrust ? 910 : 0), t, 0.085);
      air.gain.setTargetAtTime(power * (thrust || s.skid ? 0.33 : 0.15), t, 0.08);
      turbine.frequency.setTargetAtTime(45 + power * (thrust ? 84 : 32) + s.entry * 160, t, 0.16);
      engine.gain.setTargetAtTime(power * (thrust ? 0.085 : 0.046), t, 0.1);
      if (s.contact && !last.contact) {
        chirp(132, 32, 0.38, 0.31);
        chirp(1220, 240, 0.12 + s.skid / HZ, 0.05);
      } else if (s.locked && !last.locked) chirp(710, 230, 0.19, 0.12);
      else if (s.load >= 95 && Math.floor(s.load) > Math.floor(last.load)) {
        chirp(640 + (Math.floor(s.load) - 95) * 93, 820, 0.17, 0.1);
        if (s.load >= 99) chirp(1110, 1110, 0.18, 0.1, 0.14);
      }
    },
  };
}
