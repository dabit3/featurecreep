const colors = { bass: '#ffd385', treble: '#a0dfff', trim: '#fff6db', chord: '#f7d68d' };

export class Score {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const ratio = Math.min(3, devicePixelRatio);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.w = w;
    this.h = h;
  }

  draw({ piece, time, cursor }) {
    const { w, h, c } = this;
    const { notes, duration } = piece;
    const margin = Math.min(16, w * .035);
    const xAt = at => margin + at / duration * (w - margin * 2);
    const size = Math.min(h / 12, (xAt(notes[1].at) - margin) * .31);
    const mid = h * .52;

    c.clearRect(0, 0, w, h);
    c.fillStyle = '#dfb77860';
    for (let i = -2; i <= 2; i++) c.fillRect(1, Math.round(mid + i * h / 8), w - 2, 1);
    c.fillRect(0, h * .27, 1, h / 2);
    c.fillRect(w - 3, h * .27, 3, h / 2);
    c.fillRect(w - 7, h * .27, 1, h / 2);
    const playhead = xAt(time);
    if (time > 0) {
      const light = c.createLinearGradient(playhead - 27, 0, playhead, 0);
      light.addColorStop(0, '#ffcf8400');
      light.addColorStop(1, '#ffda8e66');
      c.fillStyle = light;
      c.fillRect(playhead - 27, h * .1, 27, h * .82);
      c.fillStyle = '#fff4c6';
      c.fillRect(playhead - 1, h * .08, 2, h * .85);
      c.beginPath();
      c.moveTo(playhead - 4, h * .04);
      c.lineTo(playhead + 4, h * .04);
      c.lineTo(playhead, h * .16);
      c.fill();
    }

    notes.forEach(({ pitch, register, at }, i) => {
      const current = i === cursor && time > 0;
      const x = xAt(at);
      const y = register === 'chord' ? mid : mid + (57 - pitch) * h / 97;
      const r = size * (current ? 1.26 : 1);
      c.globalAlpha = i < cursor ? .37 : 1;
      c.fillStyle = c.strokeStyle = colors[register];
      c.lineWidth = 1.4;
      if (register === 'chord') {
        c.beginPath();
        c.moveTo(x, y - r * 2.5);
        c.quadraticCurveTo(x, y, x + r * 1.55, y);
        c.quadraticCurveTo(x, y, x, y + r * 2.5);
        c.quadraticCurveTo(x, y, x - r * 1.55, y);
        c.quadraticCurveTo(x, y, x, y - r * 2.5);
        c.fill();
      } else {
        const side = register === 'bass' ? 1 : -1;
        c.beginPath();
        c.ellipse(x, y, r * 1.16, r * .79, -.38, 0, Math.PI * 2);
        if (register === 'trim') {
          c.stroke();
          c.fillRect(x + 2 * r, y, w - margin - x - r * 4, 1.5);
        } else {
          c.fill();
          c.fillRect(x + side * r - .7, y, 1.4, -side * h * .31);
        }
      }
    });
    c.globalAlpha = 1;
  }
}
