// Inharmonic bronze modes, short skin bends and a repeating five-tone line.
const saron = [293, 334, 386, 445, 513, 586, 668];
const line = [0, 2, 3, 2, 1, 4, 3, 1, 2, 5, 4, 3, 6, 4, 2, 0];
const bronze = [[1, 1], [2.76, .34], [5.37, .14], [8.3, .05]];
const gong = [[1, .64], [1.48, .43], [1.501, .42], [2.11, .26], [3.91, .15]];

export class Gamelan {
  enabled = false;

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
    this.silence();
    if (this.enabled) {
      this.context.resume();
      this.strike(386, bronze, .19, .75);
    }
    return this.enabled;
  }

  silence() {
    if (!this.context) return;
    // Retire the ringing voices so they cannot leak through on a quick unmute.
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(0, now, .009);
    if (this.enabled) {
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
  }

  strike(pitch, modes, volume, decay, delay = 0, bend = 1) {
    if (!this.enabled) return;
    const ctx = this.context;
    const t = ctx.currentTime + delay;
    for (const [ratio, energy] of modes) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      const tail = decay / Math.sqrt(ratio);
      tone.frequency.setValueAtTime(pitch * ratio * bend, t);
      tone.frequency.exponentialRampToValueAtTime(pitch * ratio, t + .065);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume * energy, t + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, t + tail);
      tone.connect(gain).connect(this.master);
      tone.start(t);
      tone.stop(t + tail);
    }
  }

  pulse(tick, act) {
    if (!this.enabled) return;
    const beat = tick / 2;
    if (tick % 2 === 0) {
      this.strike(saron[line[(beat + act * 4) % line.length]], bronze, .11, 1.05);
      if (beat % 2 === 0) this.strike(146.5, gong, .082, 1.4); // Kenong
      if (beat % 8 === 0) this.strike(55, gong, .155, 3.9, 0, 1.04);
    }
    if (tick % 4 === 3 || tick % 8 === 0 || (act > 0 && tick % 8 === 5)) {
      this.strike(tick % 2 ? 132 : 84, [[1, 1], [1.7, .3]], .135, .24, 0, 1.68);
    }
  }

  accent(event) {
    if (event === 'dawn' || event === 'clipped') {
      this.strike(102, gong, .14, 1.25, 0, 1.5);
      this.strike(77, gong, .12, 1.6, .16);
    } else {
      const notes = event === 'won' ? [0, 2, 4, 5, 6] : event === 'steal' ? [2, 4, 6] : [0, 3];
      this.strike(73, gong, .125, 2.8);
      notes.forEach((note, i) => this.strike(saron[note], bronze, .13, 1.5, i * .1));
    }
  }
}
