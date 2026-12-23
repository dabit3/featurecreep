import { clamp } from './skate.js';

export function kitchenSound() {
  let context, master, hiss, sizzle;
  let enabled = false, paused = false;

  function noise(band) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = band;
    const volume = context.createGain();
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(master);
    source.start();
    return volume.gain;
  }

  function tone(start, end, duration, level, delay = 0, type = 'sine') {
    if (!enabled || paused) return;
    const t = context.currentTime + delay;
    const osc = context.createOscillator(), volume = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(level, t + .006);
    volume.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(volume).connect(master);
    osc.start(t);
    osc.stop(t + duration);
  }

  function mix() {
    if (!context) return;
    master.gain.setTargetAtTime(enabled && !paused ? .54 : 0, context.currentTime, .008);
  }

  function toggle() {
    if (!context) {
      if (!window.AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.connect(context.destination);
      hiss = noise(2600);
      sizzle = noise(7900);
    }
    enabled = !enabled;
    if (enabled) context.resume().catch(() => {});
    mix();
    tone(936, 960, .21, .21);
    return enabled;
  }

  function update(run) {
    if (!enabled || paused) return;
    const t = context.currentTime;
    const skate = run.phase === 'skate';
    const air = run.phase === 'flight' ? Math.sin(Math.PI * run.flight) : 0;
    const carve = skate ? .14 + .055 * Math.sin(run.time * 8.5) : .38 * air;
    hiss.setTargetAtTime(carve, t, .045);
    sizzle.setTargetAtTime(skate ? .18 * clamp(run.bite) * Math.random() : 0, t, .025);
  }

  function cue(event) {
    if (event === 'tick') tone(1250, 520, .055, .17, 0, 'triangle');
    if (event === 'cross') {
      tone(790, 920, .22, .24);
      tone(1180, 1210, .29, .13, .065);
    }
    if (event === 'spring') tone(200, 380, .4, .23, 0, 'triangle');
    if (event === 'flight' || event === 'toast') {
      tone(76, 230, .16, .62);
      tone(255, 1120, .39, .43, .028, 'triangle');
      tone(1760, 1735, .52, .18, .145);
    }
    if (event === 'tuck') tone(540, 320, .155, .14);
    if (event === 'landed') {
      for (const note of [2360, 3780, 5112]) tone(note, note, .48, .115);
      [523, 659, 784, 1046, 1319].forEach((note, i) => tone(note, note, .52, .22, .13 + i * .098, 'triangle'));
    }
    if (event === 'lost') {
      tone(329, 138, .46, .28, 0, 'triangle');
      tone(261, 90, .59, .21, .15);
    }
  }

  return { toggle, cue, update, pause(value) { paused = value; mix(); } };
}
