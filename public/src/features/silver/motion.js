// One clock for the shoes, stamps, sound cues, and the officials' calls.
export function timings(jump, bib, reduced) {
  const rival = bib < 3;
  const foul = jump.mark === null;
  const stepTime = rival ? 98 : 177000 / jump.speed;
  const lift = reduced ? 0 : (jump.steps.length - 1) * stepTime;
  const drive = reduced || foul ? 0 : rival ? 54 : 100;
  const touch = lift + drive + (reduced || foul ? 0 : rival ? 565 : 960);
  const end = touch + (reduced ? 290 : rival ? 255 : foul ? 960 : 680);
  return { lift, drive, touch, end, reduced };
}

export function pose(jump, time, timing) {
  const { steps, landing, toe } = jump;
  const { lift, drive, touch, reduced } = timing;
  const last = steps.length - 1;
  if (time < lift) {
    const beat = time / lift * last;
    const step = Math.min(last - 1, Math.floor(beat));
    const t = beat - step;
    const x = steps[step] + (steps[step + 1] - steps[step]) * t;
    const pull = step === last - 1 ? 24 * t : 0;
    return { x, step, frame: 1 + (step % 2) * 6 + Math.floor(t * 6), air: 0, offset: 36 + pull };
  }
  if (time < lift + drive) {
    const stance = Math.floor((time - lift) / drive * 3);
    return { x: toe, step: last, frame: 13 + stance, offset: [60, 15, -27][stance], air: 0 };
  }
  if (time < touch) {
    const t = (time - lift - drive) / (touch - lift - drive);
    return {
      x: toe + (landing - toe) * t, step: last,
      frame: 16 + Math.floor(t * 10), air: 4 * t * (1 - t),
      offset: -27 + 145 * t, hip: 140 - 83 * t,
    };
  }
  const foul = jump.mark === null;
  const slide = reduced ? 1 : Math.min(1, (time - touch) / 280);
  return {
    x: foul ? toe : landing, step: last, air: 0, slide,
    offset: foul ? 60 : 118 - slide * 40,
    frame: foul ? 13 : slide === 1 ? 29 : slide >= 150 / 280 ? 28 : slide >= 65 / 280 ? 27 : 26,
  };
}
