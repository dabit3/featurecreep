// A tiny pit orchestra. No context, samples or network until opt-in.
export function gelateriaSound() {
  let ctx, master, on = false, suspended = false;
  function volume() {
    if (!ctx) return;
    master.gain.setTargetAtTime(on && !suspended ? .36 : 0, ctx.currentTime, .006);
  }
  function note(hz, duration, level, delay = 0, type = 'sine', end = hz) {
    if (!on || suspended) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + .007);
    env.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + duration);
  }
  function clink() {
    note(1620, .38, .22);
    note(2525, .22, .12, .008);
    note(3880, .15, .06, .02);
  }
  return {
    toggle() {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return null;
        ctx = new Audio();
        master = ctx.createGain();
        master.connect(ctx.destination);
      }
      on = !on;
      if (on) ctx.resume().catch(() => {});
      volume();
      if (on) clink();
      return on;
    },
    suspend(value) { suspended = value; volume(); },
    clink,
    carve() {
      note(590, .3, .18, 0, 'triangle', 124);
      note(120, .36, .23, .12, 'triangle', 360);
      note(953, .28, .13, .32, 'sine', 1360);
    },
    steps(tunnel) {
      for (let i = 0; i < 4; i++) {
        const t = i * .108;
        note(i % 2 ? 390 : 320, .085, .27, t, 'triangle', 100);
        if (tunnel) {
          note(207, .31, .17, t + .04, 'sine', 148);
          note(560, .19, .066, t + .124);
        }
      }
    },
    birthday() {
      [523, 523, 587, 523, 698, 659].forEach((hz, i) => {
        const t = .35 + i * .16;
        note(hz, .33, .18, t, 'triangle', hz * 1.008);
        note(hz * 2, .47, .07, t);
      });
    },
  };
}
