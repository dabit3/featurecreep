// All sound leaves through the same gate, including the tail of a ringing bell.
export function classroomAudio() {
  let ctx, gate, air, noise, enabled = false, paused = false;

  function tone(hz, length, volume, wait = 0, type = 'sine') {
    const at = ctx.currentTime + wait;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(gain).connect(gate);
    osc.start(at);
    osc.stop(at + length);
  }

  function switchSound(on, blocked) {
    enabled = on;
    paused = blocked;
    if (!ctx && enabled && window.AudioContext) {
      ctx = new AudioContext();
      gate = ctx.createGain();
      gate.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const room = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      air = ctx.createGain();
      room.buffer = noise;
      room.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      room.connect(filter).connect(air).connect(gate);
      room.start();
    }
    if (!ctx) return;
    const active = enabled && !paused;
    gate.gain.value = active ? .65 : 0;
    air.gain.value = active ? .042 : 0;
    if (active && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function sound(kind, pressure = .3) {
    if (!enabled || paused || !ctx) return;
    if (kind === 'wipe') {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 590 + pressure * 1650;
      filter.Q.value = .95;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.08 + .085 * pressure, now + .025);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .14);
      src.connect(filter).connect(gain).connect(gate);
      src.start(now, Math.random(), .14);
    } else if (kind === 'bell' || kind === 'clear') {
      const base = kind === 'bell' ? 655 : 830;
      for (const [i, harmonic] of [1, 2.05, 2.84, 3.87].entries()) {
        tone(base * harmonic, 1.35, .19 / (i + 1));
        tone(base * harmonic * (kind === 'bell' ? .995 : 1.25), 1.2, .13 / (i + 1), .18);
      }
    } else if (kind === 'warning') {
      tone(426, .18, .13);
      tone(550, .19, .13, .16);
    } else if (kind === 'fail' || kind === 'smear') {
      tone(233, .22, .13, 0, 'triangle');
      tone(165, .36, .17, .11, 'triangle');
    } else if (kind === 'tick') {
      tone(1060, .065, .05, 0, 'triangle');
    } else if (kind === 'rewrite') {
      tone(1400, .1, .035);
      tone(1600, .1, .03, .08);
    } else {
      tone(620, .16, .075);
      if (kind === 'star') tone(930, .22, .08, .07);
    }
  }

  return { switchSound, sound };
}
