const chimes = {
  start: [523, 659, 784, 1047],
  rescue: [659, 988, 1318],
  rings: [932, 1397, 1568, 1864],
  won: [523, 659, 784, 1047, 988, 1175, 1568],
  lost: [392, 370, 311, 247, 165],
  empty: [330, 220],
};

export class Sound {
  constructor(button) {
    this.button = button;
    this.on = false;
    try { this.on = localStorage.getItem('nova.muted') === 'no'; } catch {}
    if (!window.AudioContext) button.hidden = true;
    this.reflect();
  }

  reflect() {
    this.button.setAttribute('aria-pressed', String(this.on));
    this.button.setAttribute('aria-label', this.on ? 'Mute sound' : 'Turn on sound');
  }

  unlock() {
    if (!this.on || !window.AudioContext) return;
    if (!this.ctx) {
      try {
        const ctx = this.ctx = new AudioContext();
        this.output = ctx.createGain();
        this.output.gain.value = .55;
        this.output.connect(ctx.destination);
      } catch { return; }
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.on = !this.on;
    this.reflect();
    try { localStorage.setItem('nova.muted', this.on ? 'no' : 'yes'); } catch {}
    this.unlock();
    if (this.output) this.output.gain.value = this.on ? .55 : 0;
    this.effect('tether');
  }

  tone(from, to, seconds, volume, type = 'sine', delay = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    voice.type = type;
    voice.frequency.setValueAtTime(from, t);
    voice.frequency.exponentialRampToValueAtTime(to, t + seconds * .82);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume, t + .018);
    amp.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    voice.connect(amp).connect(this.output);
    voice.start(t);
    voice.stop(t + seconds);
  }

  effect(name) {
    if (!this.on || !this.output) return;
    if (chimes[name]) {
      const beat = name === 'lost' ? .19 : .095;
      chimes[name].forEach((hz, i) => {
        this.tone(hz, hz, .66, .15, 'sine', i * beat);
        this.tone(hz * 2, hz * 2, .25, .03, 'triangle', i * beat);
      });
    } else if (name === 'lure' || name === 'alert') {
      const pitch = name === 'lure' ? 750 : 560;
      for (const n of [1, 2, 3]) {
        this.tone(330 * n, pitch * n, .17, .17 / n, 'sine');
        this.tone(pitch * n, pitch * n * .67, .48, .15 / n, 'sine', .085);
      }
    } else if (name === 'nap') {
      for (let i = 0; i < 20; i++) this.tone(107, 85, .115, .08, 'triangle', i * .042);
    } else if (name === 'swat' || name === 'bump') {
      this.tone(195, 45, .35, .46, 'triangle');
      this.tone(450, 207, .21, .17);
    } else if (name === 'box') this.tone(420, 51, 1.4, .29, 'triangle');
    else if (name === 'leap') this.tone(470, 94, .29, .16, 'triangle');
    else if (name === 'zap') this.tone(920, 305, .26, .17, 'triangle');
    else if (name === 'tether') this.tone(330, 784, .35, .16);
  }

  beam(mode, amount = 0) {
    if (!this.output) return;
    const now = this.ctx.currentTime;
    if (this.hum && (mode !== this.hum.mode || !this.on)) {
      this.hum.amp.gain.setTargetAtTime(0, now, .02);
      this.hum.voice.stop(now + .13);
      this.hum = null;
    }
    if (!mode || !this.on) return;
    if (!this.hum) {
      const voice = this.ctx.createOscillator(), amp = this.ctx.createGain();
      voice.type = 'triangle';
      voice.connect(amp).connect(this.output);
      amp.gain.value = 0;
      amp.gain.setTargetAtTime(.055, now, .045);
      voice.start();
      this.hum = { mode, voice, amp };
    }
    const hz = mode === 'tow' ? 156 + 9 * Math.sin(now * 16) : 390 + amount * 146;
    this.hum.voice.frequency.setTargetAtTime(hz, now, .025);
  }
}
