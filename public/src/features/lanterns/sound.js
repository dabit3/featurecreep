export function gardenSound() {
  let ctx;
  let output;
  let noise;
  let enabled = false;
  let quiet = false;
  let nextSpark = 0;
  const voices = new Set();

  function create() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    ctx = new Audio();
    output = ctx.createGain();
    output.gain.value = .55;
    output.connect(ctx.destination);
    noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  function sync() {
    if (!ctx) return;
    const on = enabled && !quiet;
    output.gain.value = on ? .55 : 0;
    if (on) ctx.resume().catch(() => {});
    else {
      for (const voice of voices) voice.stop();
      voices.clear();
      ctx.suspend().catch(() => {});
    }
  }

  function note(hz, finish, volume, seconds, delay = 0, type = 'sine', attack = .006) {
    const at = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + seconds);
    gain.connect(output);
    let source;
    let sound;
    if (type === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = noise;
      sound = ctx.createBiquadFilter();
      sound.type = 'bandpass';
      sound.Q.value = .82;
      source.connect(sound);
    } else {
      source = sound = ctx.createOscillator();
      source.type = type;
    }
    sound.frequency.setValueAtTime(hz, at);
    sound.frequency.exponentialRampToValueAtTime(finish, at + seconds);
    sound.connect(gain);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start(at);
    source.stop(at + seconds);
  }

  function chime(pitch, delay = 0) {
    note(pitch, pitch, .105, 1.04, delay);
    note(pitch * 2.63, pitch * 2.63, .03, .28, delay);
    note(1650, 700, .09, .056, delay, 'noise');
  }

  function play(event, count) {
    if (!enabled || quiet) return;
    if (event === 'strike') {
      nextSpark = 0;
      note(4700, 6800, .35, .17, 0, 'noise');
      note(2700, 210, .43, .49, .08, 'noise', .04);
    } else if (event === 'cup') {
      note(470, 105, .26, .42, 0, 'noise', .07);
      note(520, 390, .075, .36);
    } else if (event === 'light') {
      note(176, 55, .25, .53, 0, 'sine', .042);
      note(390, 103, .6, .67, 0, 'noise', .035);
      note(130 + count * 40, 600 + count * 320, .15 + .047 * count, 1.17, .11, 'noise', .29);
      chime([0, 392, 494, 587, 784][count], .08);
    } else if (event === 'flip') {
      chime(880);
      chime(1174, .112);
      chime(988, .242);
      note(340, 1070, .24, .88, 0, 'noise', .22);
    } else if (event === 'won') {
      [196, 294, 392, 494, 587, 880].forEach((pitch, i) =>
        note(pitch, pitch, .103, 2.45, .19 + .094 * i, 'sine', .145));
    } else if (event === 'blown') {
      note(2200, 131, .36, .64, 0, 'noise', .05);
      note(392, 196, .12, .72);
    } else if (event === 'burned') {
      note(4900, 900, .26, .42, 0, 'noise');
      note(320, 736, .16, .14, .03, 'triangle');
      note(697, 335, .13, .27, .15, 'triangle');
      note(230, 80, .2, .12, .45, 'noise');
    }
  }

  return {
    toggle() {
      if (!ctx) {
        try {
          if (!create()) return false;
        } catch {
          return false;
        }
      }
      enabled = !enabled;
      sync();
      if (enabled && !quiet) chime(659);
      return enabled;
    },
    pause(value) {
      if (quiet === value) return;
      quiet = value;
      sync();
    },
    crackle(match) {
      if (!enabled || quiet || match.phase !== 'playing' || match.time < nextSpark) return;
      const heat = 1 - match.remaining / match.court.duration;
      note(3200, 1500, .031 + .04 * heat, .33, 0, 'noise', .03);
      note(6600, 2300, .045 + .12 * match.risk, .028, .05, 'noise');
      nextSpark = match.time + .08 + Math.random() * .19;
    },
    play,
  };
}
