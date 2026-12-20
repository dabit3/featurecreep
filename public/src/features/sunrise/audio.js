// Two detuned thrusters, with a rising harmonic as the mirror comes into focus.
export function soundtrack() {
  let context, engine, bass, glass;

  function start() {
    if (!window.AudioContext) return false;
    if (!context) {
      context = new AudioContext();
      engine = context.createGain();
      engine.gain.value = 0;
      engine.connect(context.destination);
      bass = context.createOscillator();
      bass.type = 'triangle';
      bass.connect(engine);
      bass.start();
      const twin = context.createOscillator();
      twin.frequency.value = 56;
      twin.connect(engine);
      twin.start();
      glass = context.createGain();
      glass.gain.value = 0;
      glass.connect(context.destination);
      for (const frequency of [329.63, 493.88, 660]) {
        const partial = context.createOscillator();
        partial.frequency.value = frequency;
        partial.connect(glass);
        partial.start();
      }
    }
    context.resume().catch(() => {});
    return true;
  }

  function chord(notes, length = .56, interval = .09) {
    if (!context) return;
    notes.forEach((frequency, i) => {
      const t = context.currentTime + i * interval;
      const source = context.createOscillator();
      const volume = context.createGain();
      source.frequency.value = frequency;
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(.069, t + .026);
      volume.gain.exponentialRampToValueAtTime(.0001, t + length);
      source.connect(volume).connect(context.destination);
      source.start(t);
      source.stop(t + length);
    });
  }

  function update(game, towing) {
    if (!context) return;
    const t = context.currentTime;
    const thrust = towing ? 1 : Math.abs(game.ship.x.speed);
    engine.gain.setTargetAtTime(.028 + thrust * .059, t, .06);
    bass.frequency.setTargetAtTime(52 + thrust * 30 + game.load.lift.position * 10, t, .1);
    glass.gain.setTargetAtTime(game.locked ? .009 + game.progress * .009 : 0, t, .14);
  }

  function idle() {
    if (!context) return;
    engine.gain.setTargetAtTime(0, context.currentTime, .06);
    glass.gain.setTargetAtTime(0, context.currentTime, .1);
  }

  function stop() {
    context?.close().catch(() => {});
    context = null;
  }
  return { start, chord, update, idle, stop };
}
