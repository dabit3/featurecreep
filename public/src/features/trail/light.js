const tau = 2 * Math.PI;

export function glow(c, x, y, radius, color) {
  const ramp = c.createRadialGradient(x, y, 0, x, y, radius);
  ramp.addColorStop(0, color);
  ramp.addColorStop(1, 'transparent');
  c.fillStyle = ramp;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function contact(c, x, y, width, height, strength = 1) {
  c.save();
  c.translate(x, y);
  c.scale(width, height);
  c.globalAlpha *= strength;
  glow(c, 0, 0, 1, '#231408ee');
  c.restore();
}

export class Light {
  constructor(sun) {
    this.sun = sun;
    this.lastLight = -1;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.shade = document.createElement('canvas');
    this.shade.width = 640;
    this.shade.height = 400;
    const c = this.shade.getContext('2d');
    // Diffuse shadows of groups of needles; move the canopy, not the path.
    for (let b = 0; b < 26; b++) {
      const x = Math.random() * 660;
      const y = Math.random() * 420;
      for (let i = 0; i < 24; i++) {
        const d = Math.random() * 56;
        const angle = i * 2.4;
        c.save();
        c.translate(x + d * Math.cos(angle), y + d * Math.sin(angle));
        c.rotate(angle + .5);
        c.scale(1, .42);
        glow(c, 0, 0, 9 + Math.random() * 25, '#161d176e');
        c.restore();
      }
    }
    this.sparks = [];
  }

  burst(x, y, size, color = '#ffe392') {
    if (this.reduced.matches) return;
    for (let i = 0; i < 18; i++) {
      const a = tau * i / 18;
      const r = size * (.25 + Math.random());
      this.sparks.push({
        x, y, color, age: 0, size: size * (.02 + .025 * Math.random()),
        dx: Math.cos(a) * r, dy: Math.sin(a) * r - size * .38, g: size * 1.75,
      });
    }
  }

  // The soft, slow canopy needs far fewer pixels and updates than the actors.
  canopy(t, scene, flip, tall) {
    if (this.scene === scene && Math.abs(t - this.lastLight) < 1 / 15) return;
    this.scene = scene;
    this.lastLight = t;
    const c = this.sun.getContext('2d');
    const w = tall ? 300 : 540;
    const h = tall ? 540 : 300;
    if (this.sun.width !== w) {
      this.sun.width = w;
      this.sun.height = h;
    }
    c.clearRect(0, 0, w, h);
    if (scene === 'won') return;
    c.save();
    if (flip) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.globalAlpha = .24;
    c.drawImage(this.shade, w * (-.09 + .024 * Math.sin(t * .85)),
      h * (-.09 + .018 * Math.sin(t)), w * 1.2, h * 1.2);
    c.globalCompositeOperation = 'lighter';
    if (scene !== 'frost') {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(w * (.05 + .075 * i), -h * .1);
        c.rotate(-.37 - .045 * i + Math.sin(t * .31 + i) * .025);
        c.scale(.065 + .015 * Math.cos(i * 4), 1);
        c.globalAlpha = .075 + .045 * Math.sin(t * .6 + i);
        glow(c, 0, 0, h, '#ffce77');
        c.restore();
      }
    }
    c.restore();
  }

  paint(c, w, h, t, dt, scene, flip) {
    if (this.reduced.matches) return;
    this.canopy(t, scene, flip, w <= h);
    const indoor = scene === 'won';
    const snow = scene === 'frost';
    c.save();
    const scale = Math.min(w, h) / 600;
    const count = snow ? 108 : 52;
    c.fillStyle = snow ? '#e7f9ff' : '#ffe08d';
    for (let i = 1; i < count; i++) {
      const u = (i * .754877 + t * .005) % 1;
      const x = (u + Math.cos(t * .45 + i) * .045) * w;
      const y = ((i * .2385 + (snow ? t * .067 : t * .013)) % 1) * h;
      const r = (.55 + (i % 7) * .33) * scale;
      c.globalAlpha = (.38 + .34 * Math.sin(i * 14 + t * 1.65)) * (indoor ? .45 : 1);
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fill();
    }
    c.restore();
    this.sparks = this.sparks.filter(p => p.age < .73);
    c.save();
    for (const p of this.sparks) {
      p.age += dt;
      const a = p.age;
      c.globalAlpha = Math.max(0, 1 - a / .73);
      const x = p.x + p.dx * a;
      const y = p.y + (p.dy + p.g * a) * a;
      c.fillStyle = p.color;
      c.beginPath();
      c.ellipse(x, y, p.size, p.size * .53, a * 9, 0, tau);
      c.fill();
    }
    c.restore();
  }
}
