// Short, pitched grains for boots and crust; an inharmonic set of partials for brass.
export class ForestSound {
  constructor() {
    this.on = false;
    this.micRequest = 0;
  }

  async start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const rate = this.ctx.sampleRate;
      this.grain = this.ctx.createBuffer(1, rate, rate);
      const channel = this.grain.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = 2 * Math.random() - 1;
      this.mix = this.ctx.createGain();
      this.mix.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  async toggle() {
    this.on = !this.on;
    try {
      await this.start();
      this.mix.gain.value = this.on ? 1 : 0;
      if (this.on) this.cue('drop');
    } catch {
      this.on = false;
    }
    return this.on;
  }

  note(hz, end, duration, level, delay = 0, noise = false) {
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    const envelope = ctx.createGain();
    let pitch = source.frequency;
    if (noise) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      source.buffer = this.grain;
      pitch = filter.frequency;
      source.connect(filter).connect(envelope);
    } else source.connect(envelope);
    pitch.setValueAtTime(hz, start);
    pitch.exponentialRampToValueAtTime(end, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    envelope.connect(this.mix);
    source.start(start);
    source.stop(start + duration);
  }

  cue(name, detail) {
    if (!this.on || !this.ctx) return;
    const tone = (...args) => this.note(...args);
    const rustle = (hz, length, level, delay) => this.note(hz, hz / 2, length, level, delay, true);
    const chime = (notes, delay) => notes.forEach((n, i) => tone(n, n, .7, .07, i * delay));
    switch (name) {
      case 'drop':
        tone(440, detail?.size > 1 ? 210 : 300, .19, .13);
        rustle(2800, .14, .16, .03);
        break;
      case 'step': rustle(480, .17, .095); break;
      case 'coo':
        tone(510, 305, .32, .075);
        tone(315, 410, .55, .11, .25);
        break;
      case 'pinch': tone(230, 760, .25, .105); break;
      case 'magic': chime([784, 988, 1175, 1568], .065); break;
      case 'clap': rustle(1650, .16, .45); rustle(850, .18, .17, .019); break;
      case 'flap':
        rustle(1060, .28, .19);
        tone(detail ? 784 : 330, detail ? 880 : 190, .39, .08);
        break;
      case 'snatch': tone(470, 140, .46, .1); break;
      case 'bite':
      case 'crumb':
        rustle(3200, .14, .18);
        rustle(2200, .23, .16, .07);
        tone(270, 545, .12, .07);
        break;
      case 'bell':
        for (const delay of [.12, .6]) {
          [659, 1313, 1580, 2095, 2984, 3980].forEach((n, i) => {
            tone(n, n * .999, 3.6 - i * .43, .14 / (1 + i), delay);
          });
        }
        break;
      case 'home': chime([392, 494, 587, 784, 988, 1175], .21); break;
    }
  }

  stopMic() {
    this.micRequest++;
    this.stream?.getTracks().forEach(track => track.stop());
    this.source?.disconnect();
    this.source = this.stream = null;
  }

  async listen() {
    const id = ++this.micRequest;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (this.micRequest !== id) {
      stream.getTracks().forEach(track => track.stop());
      return false;
    }
    this.stream = stream;
    this.source = this.ctx.createMediaStreamSource(stream);
    this.meter = this.ctx.createAnalyser();
    this.meter.fftSize = 2048;
    this.source.connect(this.meter);
    this.samples = new Float32Array(this.meter.fftSize);
    this.quiet = .03;
    this.lastPeak = -1;
    return true;
  }

  heardClap(now) {
    if (!this.stream) return false;
    this.meter.getFloatTimeDomainData(this.samples);
    let peak = 0;
    for (const value of this.samples) peak = Math.max(peak, Math.abs(value));
    const hit = peak > Math.max(.23, 4 * this.quiet) && now - this.lastPeak > .32;
    this.quiet += (peak - this.quiet) * .16;
    if (hit) this.lastPeak = now;
    return hit;
  }
}
