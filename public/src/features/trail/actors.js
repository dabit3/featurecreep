import { contact } from './light.js';

export class Actors {
  constructor(c, art) {
    this.c = c;
    this.art = art;
  }

  hike(p, height, dir, feet, t, away, flip, wave = 0) {
    const c = this.c;
    const atlas = this.art.hiker;
    const cell = atlas.width / 6;
    const idle = 24 + Math.max(0, Math.floor((t % 4 - 3.5) * 12));
    const walking = Math.floor(feet * 6) % 12 + (away ? 12 : 0);
    const index = wave > 0 ? 30 + Math.min(5, Math.floor(wave * 11)) : feet ? walking : idle;
    const sx = (index % 6) * cell, sy = Math.floor(index / 6) * cell;
    const size = height / .81;
    if (!this.shadow) {
      this.shadow = document.createElement('canvas');
      this.shadow.width = atlas.width / 2;
      this.shadow.height = atlas.height / 2;
      const s = this.shadow.getContext('2d');
      s.drawImage(atlas, 0, 0, this.shadow.width, this.shadow.height);
      s.globalCompositeOperation = 'source-in';
      s.fillStyle = '#201b16';
      s.fillRect(0, 0, this.shadow.width, this.shadow.height);
    }
    c.save();
    c.translate(p.x, p.y);
    c.scale(dir * size / cell, size / cell);
    const dx = -cell / 2;
    const dy = -276;
    c.save();
    c.transform(1, 0, (flip ? .52 : -.52) * dir, -.21, 0, 0);
    c.globalAlpha = .33;
    c.drawImage(this.shadow, sx / 2, sy / 2, cell / 2, cell / 2, dx, dy, cell, cell);
    c.restore();
    contact(c, 0, 0, cell * .37, cell * .073);
    contact(c, -16, 16, cell * .17, cell * .05, .92);
    if (!feet) c.scale(1, 1 + .006 * Math.sin(3 * t));
    c.drawImage(atlas, sx, sy, cell, cell, dx, dy, cell, cell);
    c.restore();
  }

  bird(p, size, dir, row, frame, angle = 0, pivot = 160) {
    const c = this.c;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(angle);
    c.scale(dir * size / 320, size / 320);
    c.drawImage(this.art.birds, frame * 320, row * 320, 320, 320, -160, -pivot, 320, 320);
    c.restore();
  }

  perch(p, size, dir, t, peck = false) {
    contact(this.c, p.x, p.y, size * .49, size * .09);
    const feeding = peck || Math.sin(t * 2.1) > .969;
    this.bird(p, size, dir, 2, feeding ? 1 : 0, .04 * Math.sin(t * 3.3), 283);
  }

  crumb(p, size, step) {
    this.bird(p, size, 1, 2, 2 + (step - 1) % 3, Math.cos(step * 4.1) * .25);
  }
}
