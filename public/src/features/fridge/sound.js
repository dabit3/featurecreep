export class KitchenSound {
  enabled = false;
  paused = false;
  voices = new Set();

  toggle() {
    if (!this.ctx) {
      if (!window.AudioContext) return;
      this.ctx = new AudioContext();
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const channel = this.noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) this.ctx.resume();
    this.pause(this.paused);
    this.play('jiggle');
  }

  pause(paused) {
    this.paused = paused;
    if (!this.ctx) return;
    this.output.gain.value = this.enabled && !paused ? .44 : 0;
    if (!this.enabled || paused) {
      for (const source of this.voices) source.stop();
      this.voices.clear();
    }
  }

  voice(type, from, to, volume, length, delay = 0) {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    gain.connect(this.output);
    let source, pitch;
    if (type === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      pitch = filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, start + length);
    this.voices.add(source);
    source.onended = () => this.voices.delete(source);
    source.start(start);
    source.stop(start + length);
  }

  play(event, info) {
    if (!this.enabled || this.paused) return;
    switch (event) {
      case 'slide':
      case 'bump':
      case 'jiggle': {
        const count = Math.min(4, info?.moving?.size ?? 1);
        const volume = .16 + (info?.energy ?? .7) * .27;
        for (let i = 0; i < count; i++) {
          this.voice('triangle', 1250 - i * 108, 430, volume, .049, i * .021);
          this.voice('noise', 5400, 1100, volume * .9, .043, i * .021);
        }
        this.voice('sine', event === 'bump' ? 145 : 310, 84, volume, .12);
        break;
      }
      case 'pack':
      case 'check':
        this.voice('noise', 2350, 5800, .29, .085);
        this.voice('noise', 5900, 1900, .42, .18, .065);
        this.voice('sine', 880, 870, .24, .22, .1);
        this.voice('sine', 1318, 1318, .19, .28, .19);
        break;
      case 'leap':
        this.voice('triangle', 630, 1380, .17, .22);
        this.voice('sine', 1190, 460, .24, .31, .086);
        this.voice('noise', 800, 6200, .3, .23, .19);
        break;
      case 'strike':
        this.voice('noise', 1500, 90, .61, .25);
        this.voice('sine', 153, 48, .65, .37);
        if (info.hit) this.voice('triangle', 480, 145, .27, .49, .09);
        break;
      case 'lost':
      case 'won':
        (event === 'won' ? [523, 659, 784, 1047] : [392, 294, 196]).forEach((note, i) => {
          this.voice('triangle', note, note, .25, .61, .13 * i + .25);
        });
    }
  }
}
