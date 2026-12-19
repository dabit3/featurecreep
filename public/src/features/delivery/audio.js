const tones = {
  start: [[220, 330, .12], [440, 880, .33, .1]],
  press: [[180, 460, .2]],
  vent: [[195, 85, .14]],
  stamp: [[700, 1050, .16], [1320, 1568, .26, .085]],
  crack: [[145, 30, .4], [97, 41, .3, .09]],
  warning: [[622, 622, .11], [622, 622, .11, .18]],
  dock: [[155, 311, .26], [466, 466, .45, .16]],
  warp: [[82, 930, .87], [123, 1395, .88, .06]],
  delivered: [[523, 523, .2], [659, 659, .2, .11], [784, 784, .23, .22], [1047, 1047, .52, .34]],
};

export function radio() {
  let audio;
  let on = false;

  function play(name) {
    if (!on) return;
    for (const [start, end, length, delay = 0] of tones[name]) {
      const t = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = name === 'crack' || name === 'warp' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(start, t);
      osc.frequency.exponentialRampToValueAtTime(end, t + length);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(name === 'crack' ? .21 : .085, t + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length);
    }
  }

  return {
    play,
    toggle() {
      if (!window.AudioContext) return false;
      audio ??= new AudioContext();
      on = !on;
      if (on) {
        audio.resume();
        play('stamp');
      } else audio.suspend();
      return on;
    },
  };
}
