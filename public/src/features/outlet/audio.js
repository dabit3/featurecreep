// Each outlet closes with a short relay click followed by the rising chord.
const tones = {
  start: [164, 247, 330, 494], reel: [523, 392, 261], warning: [180, 180],
  snag: [154, 132], dark: [164, 82, 41, 26], won: [440, 554, 659, 880, 1108, 1318],
};

export function makeAudio(button) {
  let context, bus;
  if (!window.AudioContext) button.hidden = true;
  function play(event, count) {
    if (!bus || !bus.gain.value) return;
    const relay = event === 'dock';
    const notes = relay ? [104, 330 * 2 ** ([0, 0, 4, 7, 9, 12][count] / 12)] : tones[event];
    for (const [i, note] of notes.entries()) {
      const t = context.currentTime + i * (relay ? .035 : .092);
      const click = relay && !i;
      const warning = ['snag', 'warning', 'dark'].includes(event);
      const duration = click ? .032 : warning ? .23 : .54;
      const osc = context.createOscillator(), volume = context.createGain();
      osc.type = click ? 'square' : warning ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note * (click ? 8 : warning ? 1.32 : .88), t);
      osc.frequency.exponentialRampToValueAtTime(note, t + (click ? .023 : .078));
      volume.gain.setValueAtTime(.001, t);
      volume.gain.exponentialRampToValueAtTime(click ? .065 : .135, t + .006);
      volume.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(volume).connect(bus);
      osc.start(t);
      osc.stop(t + duration);
    }
  }
  button.addEventListener('click', () => {
    if (!context) {
      context = new AudioContext();
      bus = context.createGain();
      bus.connect(context.destination);
    }
    context.resume();
    const enabled = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Turn off sound' : 'Turn on sound');
    bus.gain.value = enabled ? 1 : 0;
    if (enabled) play('start');
  });
  return play;
}
