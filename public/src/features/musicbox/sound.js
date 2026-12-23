// The escapement is scheduled on the audio clock, not requestAnimationFrame.
// Suspending that clock also freezes the decay and any future plucks.
export function instrument() {
  let ctx, output, surf;
  let enabled = false;

  function hush() {
    if (!output) return;
    output.disconnect();
    output = null;
  }

  function bus() {
    if (!output) {
      output = ctx.createGain();
      output.gain.value = .68;
      output.connect(ctx.destination);
    }
    return output;
  }

  function ring(hz, when, volume, duration, attack = .003) {
    const tone = ctx.createOscillator();
    const envelope = ctx.createGain();
    tone.frequency.value = hz;
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(volume, when + attack);
    envelope.gain.exponentialRampToValueAtTime(.00001, when + duration);
    tone.connect(envelope).connect(bus());
    tone.start(when);
    tone.stop(when + duration);
  }

  function sea(when, tide) {
    if (!surf) {
      surf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = surf.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const waves = ctx.createBufferSource();
    waves.buffer = surf;
    const foam = ctx.createBiquadFilter();
    foam.type = 'bandpass';
    foam.frequency.setValueAtTime(230, when);
    foam.frequency.linearRampToValueAtTime(460 + tide * 4, when + .54);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(.055, when + .36);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + 1.9);
    waves.connect(foam).connect(envelope).connect(bus());
    waves.start(when);
  }

  function strike({ note, tide, impact }, when) {
    const hz = [523.25, 587.33, 659.26, 698.46, 783.99, 880, 987.77, 1046.5][note];
    ring(hz, when, .22, 2.9);
    ring(hz * 1.0024, when + .002, .065, 1.9);
    ring(hz * 2.015, when, .052, .92);
    ring(hz * 3.99, when, .024, .42);
    ring(hz * 5.38, when, .045, .18);
    ring(hz * 6.78, when, .016, .07);
    ring(132, when, .07, .07);
    if (tide != null) sea(when, tide);
    if (impact) ring(94, when + .14, .11, .62);
  }

  return {
    get enabled() { return enabled; },
    toggle() {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return false;
        ctx = new Audio({ latencyHint: 'interactive' });
      }
      enabled = !enabled;
      if (enabled) {
        ctx.resume().catch(() => {});
        ring(1568, ctx.currentTime, .075, .85);
      } else {
        hush();
      }
      return true;
    },
    play(frame) {
      if (enabled) strike(frame, ctx.currentTime);
    },
    schedule(song, elapsed) {
      if (!enabled) return;
      hush();
      const now = ctx.currentTime;
      if (elapsed < 0) {
        for (let k = 0; k < 7; k++) {
          const at = now + k * .064;
          ring(484 + k * 61, at, .09, .086);
          ring(2680 + (k % 2) * 300, at, .036, .054);
        }
      }
      for (const frame of song.frames.slice(1)) {
        if (frame.at >= elapsed) strike(frame, now + (frame.at - elapsed) / 1000);
      }
    },
    bell() {
      if (!enabled) return;
      for (const ratio of [1, 2.01, 2.96, 4.18]) {
        ring(1046.5 * ratio, ctx.currentTime, .145 / ratio, 3 / ratio);
        ring(1568 * ratio, ctx.currentTime + .17, .1 / ratio, 3.2 / ratio);
      }
    },
    pause(paused) {
      if (!ctx) return;
      if (paused) ctx.suspend().catch(() => {});
      else if (enabled) ctx.resume().catch(() => {});
    },
    hush,
  };
}
