import { SONG_TIME } from './climb.js';

// Happy Birthday, in C. Each pair of pickup notes is a dotted eighth and a
// sixteenth. The last note starts at the deadline, not a beat before it.
const pitches = [67, 67, 69, 67, 72, 71, 67, 67, 69, 67, 74, 72,
  67, 67, 79, 76, 72, 71, 69, 77, 77, 76, 72, 74, 72];
const beats = [0, .75, 1, 2, 3, 4, 6, 6.75, 7, 8, 9, 10,
  12, 12.75, 13, 14, 15, 16, 17, 19, 19.75, 20, 21, 22, 23];
export const notes = pitches.map((pitch, i) => ({ pitch, time: SONG_TIME * beats[i] / beats.at(-1) }));
export const played = time => time === 0 ? 0 : notes.filter(note => note.time <= time).length;

export function drawScore(score) {
  const staff = [11, 16, 21, 26, 31].map(y => '<path d="M0 ' + y + 'H360"/>').join('');
  score.innerHTML = '<g stroke="#ffd891" opacity=".32">' + staff + '</g>' +
    notes.map(({ pitch }, i) => {
      const x = 5 + i * 13 + (i >= 6 ? 10 : 0) + (i >= 12 ? 10 : 0) + (i >= 19 ? 10 : 0);
      const y = 29 - (pitch - 67) * 1.3;
      return '<g class="ce-note" transform="translate(' + x + ' ' + y + ')">' +
        '<ellipse rx="4.4" ry="3.3" transform="rotate(-24)"/>' +
        '<path stroke="currentColor" stroke-width="1.5" d="M3.4 0v-13"/>' +
        ([0, 6, 12, 19].includes(i) ? '<path d="M3 -14h14v3H3Z"/>' : '') + '</g>';
    }).join('') + '<path fill="#ffda86" d="M355 9h1v24h-1zm3 0h2v24h-2z"/>';
  return [...score.querySelectorAll('.ce-note')];
}

export function musicBox() {
  let context;
  let master;
  let enabled = false;

  function chime(pitch, when = 0, duration = .7, volume = .18) {
    if (!enabled) return;
    const t = context.currentTime + when;
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    for (const [partial, level] of [[1, volume], [2.01, volume * .18]]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.value = frequency * partial;
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(level, t + .013);
      envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
      oscillator.connect(envelope).connect(master);
      oscillator.start(t);
      oscillator.stop(t + duration);
    }
  }

  function breath() {
    const buffer = context.createBuffer(1, context.sampleRate * 1.5, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const t = context.currentTime;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 1.4);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(.52, t + .16);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + 1.5);
    noise.connect(filter).connect(envelope).connect(master);
    noise.start();
  }

  function hush() {
    if (!context) return;
    master.disconnect();
    master = context.createGain();
    master.connect(context.destination);
  }

  return {
    toggle() {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return false;
        context = new Audio();
        master = context.createGain();
        master.connect(context.destination);
      }
      enabled = !enabled;
      if (enabled) {
        context.resume().catch(() => {});
        chime(79, 0, .5, .1);
      } else hush();
      return enabled;
    },
    hush,
    note(n) {
      const { pitch } = notes[n];
      chime(pitch, 0, 1.8);
      chime(pitch - 12, 0, 1.4, .045);
    },
    cue(event) {
      if (!enabled) return;
      switch (event) {
        case 'jump': chime(81, 0, .18, .07); break;
        case 'land': chime(55, 0, .19, .1); break;
        case 'pour': chime(76, 0, .3, .1); chime(67, .13, .48, .1); break;
        case 'stage': chime(79); chime(84, .15); break;
        case 'won': [72, 76, 79, 84].forEach((p, i) => chime(p, i * .14, 2)); break;
        case 'blown': breath(); break;
        case 'fall': case 'melted': case 'air': chime(55); chime(48, .2); break;
      }
    },
  };
}
