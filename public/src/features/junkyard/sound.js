// Mechanical resonance under a filtered jet. The same noise buffer drives
// short, pitched bursts of escaping gas and metal-on-metal impacts.
export class Sound {
  enabled = false;

  start() {
    if (!this.enabled || !window.AudioContext) return;
    if (this.ctx) {
      this.ctx.resume().catch(() => {});
      return;
    }
    const c = this.ctx = new AudioContext();
    this.bus = c.createGain();
    this.bus.gain.value = .56;
    this.bus.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const turbine = c.createBufferSource();
    turbine.buffer = this.noise;
    turbine.loop = true;
    this.jet = c.createBiquadFilter();
    this.motor = c.createGain();
    this.motor.gain.value = 0;
    this.rotor = c.createOscillator();
    const hum = c.createGain();
    hum.gain.value = .28;
    this.rotor.connect(hum).connect(this.motor);
    turbine.connect(this.jet).connect(this.motor).connect(this.bus);
    this.rotor.start();
    turbine.start();
  }

  toggle() {
    this.enabled = !this.enabled;
    this.start();
    if (this.bus) this.bus.gain.setTargetAtTime(this.enabled ? .56 : 0, this.ctx.currentTime, .012);
    if (this.enabled) this.play('nut');
  }

  thrust(power) {
    if (!this.ctx || this.power === power) return;
    this.power = power;
    const t = this.ctx.currentTime;
    this.motor.gain.setTargetAtTime(.24 * power, t, .064);
    this.jet.frequency.setTargetAtTime(150 + 800 * power, t, .08);
    this.rotor.frequency.setTargetAtTime(38 + 53 * power, t, .1);
  }

  tone(freq, end, length, level, delay = 0, hiss = false) {
    const c = this.ctx, start = c.currentTime + delay;
    const source = hiss ? c.createBufferSource() : c.createOscillator();
    const gain = c.createGain();
    const voice = hiss ? c.createBiquadFilter() : source;
    if (hiss) {
      source.buffer = this.noise;
      voice.type = 'bandpass';
      source.connect(voice);
    }
    voice.frequency.setValueAtTime(freq, start);
    voice.frequency.exponentialRampToValueAtTime(end, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + .007);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    voice.connect(gain).connect(this.bus);
    source.start(start);
    source.stop(start + length);
  }

  play(type) {
    if (!this.ctx || !this.enabled) return;
    if (type === 'loop') {
      this.tone(1280, 60, .44, .25, 0, true);
      for (let i = 0; i < 5; i++) this.tone(680 - i * 110, 300 - i * 50, .18, .12, i * .05);
      this.tone(90, 880, .42, .12, .24);
    } else if (type === 'nut') {
      this.tone(878, 890, .21, .17);
      this.tone(1318, 1318, .27, .11, .06);
    } else if (type === 'clear' || type === 'hit' || type === 'bump') {
      const k = type === 'clear' ? 1.8 : type === 'hit' ? 1 : .68;
      this.tone(155, 31, .3 * k, .53);
      this.tone(1680, 110, .24 * k, .67, .01, true);
      this.tone(376, 320, .26, .08, .045);
      if (type === 'clear') this.tone(250, 35, .68, .44, .17, true);
    } else if (type === 'vent') {
      this.tone(4100, 320, .69, .42, 0, true);
    } else if (type === 'tick') {
      this.tone(533, 444, .1, .14);
    } else if (type === 'won') {
      [330, 494, 660, 831, 988].forEach((n, i) => this.tone(n, n, .79, .15, i * .124));
    } else if (type === 'launch') {
      this.tone(60, 170, .63, .31);
      this.tone(150, 1460, .57, .32, 0, true);
    }
  }
}
