const scale = [293.66, 369.99, 440, 554.37, 659.25, 880];

export class Harp {
  constructor() {
    this.voices = new Set();
    this.enabled = false;
  }

  enable() {
    if (!window.AudioContext) return;
    if (!this.context) {
      try { this.context = new AudioContext(); } catch { return; }
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    this.enabled = true;
    this.master.gain.value = .42;
  }

  quiet() {
    this.enabled = false;
    if (!this.context) return;
    this.master.gain.value = 0;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  note(hz, volume, duration, { delay = 0, end = hz, attack = .006, type = 'sine', pan = 0 } = {}) {
    if (!this.enabled) return;
    const ctx = this.context;
    const at = ctx.currentTime + delay;
    const wave = ctx.createOscillator();
    const envelope = ctx.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(hz, at);
    wave.frequency.exponentialRampToValueAtTime(end, at + duration);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    wave.connect(envelope);
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      envelope.connect(stereo).connect(this.master);
    } else envelope.connect(this.master);
    wave.onended = () => this.voices.delete(wave);
    this.voices.add(wave);
    wave.start(at);
    wave.stop(at + duration);
  }

  glass(tier, delay = 0) {
    const pitch = scale[Math.min(5, tier)];
    for (const [ratio, amplitude, tail] of [[1, .25, 1.2], [2.01, .088, .88], [3.98, .047, .47], [5.41, .018, .24]]) {
      this.note(pitch * ratio, amplitude, tail, { delay });
    }
  }

  play(event, tier, gravity) {
    if (!this.enabled) return;
    if (event === 'land') {
      this.note(196, .23, .16, { end: 65 });
      this.note(scale[tier], .09, .42);
    } else if (event === 'merge') {
      this.glass(tier);
      const pan = Math.sign(gravity) * .5;
      this.note(147, .12, 1.05, { attack: .25, end: pan > 0 ? 220 : 98, pan });
      this.note(221, .07, .88, { attack: .2, end: pan > 0 ? 330 : 147, pan });
    } else if (event === 'warning') {
      this.note(82, .29, .9, { end: 62, attack: .09, type: 'triangle' });
      this.note(83, .21, .83, { end: 64.5, attack: .09 });
      this.note(321, .046, .35, { end: 188, attack: .06, type: 'triangle' });
    } else if (event === 'lost') {
      this.note(147, .42, .92, { end: 35, type: 'triangle' });
      for (let i = 0; i < 28; i++) {
        const f = 810 + Math.random() * 4200;
        this.note(f, .07, .14 + Math.random() * .4, {
          end: f * .9, delay: Math.random() * .46, pan: Math.random() * 2 - 1,
        });
      }
    } else if (event === 'won') {
      scale.forEach((_, i) => this.glass(i, .105 * i));
    } else if (event === 'saved') this.glass(3, .16);
  }
}
