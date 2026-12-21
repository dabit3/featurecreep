// Short, pitched cues so the player can hear a transfer without looking
// away from the other window. No context is created until sound is enabled.
const tones = {
  lock: [[370, 370, .08], [740, 741, .24, .07]],
  loose: [[320, 155, .15]],
  warp: [[47, 172, .31], [988, 94, .46], [261, 523, .38, .09]],
  phase: [[210, 840, .31], [105, 210, .41], [630, 630, .38, .1]],
  hit: [[145, 38, .34, 0, 'sawtooth'], [65, 30, .43]],
  lost: [[247, 244, .34], [196, 190, .36, .19], [147, 74, .84, .36]],
  won: [330, 494, 659, 988, 1318].map((n, i) => [n, n, .53, i * .11]),
};
export function radio() {
  let ctx;
  let on = false;
  function cue(name, number = 1) {
    if (!on) return;
    const note = [0, 659, 831, 988][number];
    const notes = name === 'gem' ? [[note, note, .34], [note * 2, note * 2, .48, .08]] : tones[name];
    for (const [from, to, duration, delay = 0, type = 'sine'] of notes) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const t = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(.085, t + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration);
    }
  }
  function toggle() {
    if (!window.AudioContext) return;
    ctx ??= new AudioContext();
    on = !on;
    if (on) {
      ctx.resume();
      cue('lock');
    }
  }
  return { cue, toggle, get on() { return on; } };
}
