// Short, synthesized voices. Nothing is created until the player opts in.
export function createScore() {
  let ctx;
  let output;
  let enabled = false;
  let paused = false;
  const voices = new Set();

  function tone(pitches, duration, volume, delay = 0, type = 'sine', attack = 0.01) {
    const note = ctx.createOscillator();
    const envelope = ctx.createGain();
    const start = ctx.currentTime + delay;
    note.type = type;
    note.frequency.setValueAtTime(pitches[0], start);
    pitches.slice(1).forEach((f, i) => {
      note.frequency.exponentialRampToValueAtTime(f, start + (i + 1) * duration / (pitches.length - 1));
    });
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    note.connect(envelope).connect(output);
    voices.add(note);
    note.onended = () => {
      voices.delete(note);
      note.disconnect();
      envelope.disconnect();
    };
    note.start(start);
    note.stop(start + duration);
  }

  function bell(pitch, delay = 0, volume = 0.2) {
    tone([pitch], 1.25, volume, delay);
    tone([pitch * 2.01], 0.75, volume * 0.22, delay);
    tone([pitch * 4.07], 0.24, volume * 0.15, delay);
  }

  function play(sound, alias = 'Echo') {
    if (!enabled || paused) return;
    switch (sound) {
      case 'Squeak':
        tone([721, 1560, 1240, 1880, 1350], 0.22, 0.15, 0, 'triangle', 0.045);
        tone([1120, 1770, 910], 0.14, 0.1, 0.09);
        break;
      case 'Purr':
        for (let i = 0; i < 22; i++) {
          const swell = Math.sin(i * Math.PI / 22);
          tone([85 + 27 * swell, 63], 0.14, 0.25 * swell, i * 0.043, 'triangle', 0.023);
          tone([192, 166], 0.16, 0.08 * swell, i * 0.043);
        }
        break;
      case 'Wail':
        for (const shift of [1, 1.018]) {
          tone([414, 876, 414, 876, 414], 1.6, 0.14, 0, 'sawtooth', 0.12);
          tone([522, 1104, 522, 1104].map(f => f * shift), 1.2, 0.1, 0.35, 'triangle', 0.14);
        }
        break;
      case 'Lullaby':
        [659, 784, 988, 880, 784, 523].forEach((f, i) => bell(f, i * 0.21, 0.15));
        break;
      case 'Name-Hum': {
        // Spell the alias as a little hummed motif, one pitch per letter.
        const pitches = [196, 220, 247, 294, 330, 370];
        [...alias].slice(0, 10).forEach((c, i) => {
          const f = pitches[c.toLowerCase().codePointAt(0) % pitches.length];
          tone([f * 0.94, f, f * 1.012, f], 0.65, 0.13, i * 0.19, 'sine', 0.13);
          tone([f * 1.93, f * 2], 0.54, 0.043, i * 0.19, 'triangle', 0.15);
        });
        break;
      }
      case 'Tick':
        tone([2010, 800], 0.06, 0.11, 0, 'square', 0.002);
        tone([1570, 720], 0.06, 0.09, 0.33, 'square', 0.002);
        break;
      case 'Chime':
        bell(1175);
        bell(1568, 0.13);
        break;
      case 'Footstep':
        tone([173, 48, 40], 0.22, 0.39, 0, 'triangle');
        tone([590, 147], 0.05, 0.11, 0.028, 'triangle', 0.003);
        break;
      case 'peel':
        tone([245, 920], 0.17, 0.12, 0, 'triangle', 0.08);
        tone([1320, 890], 0.09, 0.11, 0.12);
        break;
      case 'Spotted':
        tone([320, 130], 0.7, 0.3, 0, 'triangle');
        tone([302, 108], 0.8, 0.25, 0.15, 'triangle');
        break;
      case 'won':
        [392, 523, 659, 784, 1046].forEach((f, i) => bell(f, i * 0.12));
    }
  }

  function sync() {
    if (!ctx) return;
    if (enabled && !paused) {
      ctx.resume().catch(() => {});
      output.gain.setTargetAtTime(0.46, ctx.currentTime, 0.008);
    } else {
      output.gain.cancelScheduledValues(ctx.currentTime);
      output.gain.setValueAtTime(0, ctx.currentTime);
      for (const voice of voices) voice.stop();
      ctx.suspend().catch(() => {});
    }
  }

  return {
    play,
    toggle() {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return false;
        ctx = new Audio();
        output = ctx.createGain();
        output.connect(ctx.destination);
      }
      enabled = !enabled;
      sync();
      if (enabled) play('Chime');
      return enabled;
    },
    pause(value) {
      if (paused === value) return;
      paused = value;
      sync();
    },
  };
}
