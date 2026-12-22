const tunes = {
  go: [392, 523],
  safe: [659, 784],
  launch: [523, 659, 784, 1047],
  miss: [311, 220],
  won: [523, 659, 784, 1047, 784, 1047, 1319, 1568],
  lost: [392, 311, 247, 196],
};

export class Mechanism {
  enabled = false;

  toggle() {
    if (!window.AudioContext) return false;
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx ??= new AudioContext();
      this.ctx.resume().catch(() => {});
    }
    this.clear();
    this.play('safe');
    return this.enabled;
  }

  clear() {
    if (!this.ctx) return;
    this.bus?.disconnect();
    this.bus = this.ctx.createGain();
    this.bus.connect(this.ctx.destination);
  }

  play(name, length) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const note = (type, from, to, duration, volume, delay = 0) => {
      const at = ctx.currentTime + delay;
      const source = ctx.createOscillator();
      const volumeNode = ctx.createGain();
      source.type = type;
      source.frequency.setValueAtTime(from, at);
      source.frequency.exponentialRampToValueAtTime(to, at + duration);
      volumeNode.gain.setValueAtTime(0, at);
      volumeNode.gain.linearRampToValueAtTime(volume, at + 0.005);
      volumeNode.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      source.connect(volumeNode).connect(this.bus);
      source.start(at);
      source.stop(at + duration);
    };
    if (name === 'move' || name === 'motor') {
      const duration = length || 0.42;
      for (const delay of length ? [0] : [0, 0.43]) {
        note('sawtooth', delay ? 330 : 175, delay ? 165 : 320, duration, 0.016, delay);
        for (let i = 0; i < duration; i += 0.055) note('triangle', 510, 145, 0.035, 0.055, delay + i);
      }
    } else if (name === 'step') {
      note('triangle', 140, 60, 0.085, 0.14);
    } else if (name === 'clack') {
      note('square', 730, 65, 0.055, 0.08);
      note('triangle', 216, 48, 0.14, 0.36, 0.023);
      note('sine', 1950, 1920, 0.2, 0.066, 0.016);
    } else {
      tunes[name].forEach((hz, i) => {
        note('sine', hz, hz, 0.52, 0.135, i * 0.105);
        note('sine', hz * 2.007, hz * 2, 0.23, 0.044, i * 0.105);
      });
    }
  }
}
