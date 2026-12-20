import { clamp, orbit, MAX_SPEED, PIVOT, REACH } from './flight.js';

const TAU = Math.PI * 2;
const TRAIL_LIFETIME = .23;

export async function loadArt() {
  const images = {};
  await Promise.all(['buddy', 'turn', 'chase', 'ship', 'rock'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

function sprite(c, sheet, cols, rows, frame, width, cx = .5, cy = .5) {
  const w = sheet.width / cols, h = sheet.height / rows;
  const height = width * h / w;
  c.drawImage(sheet, frame % cols * w, Math.floor(frame / cols) * h, w, h,
    -cx * width, -cy * height, width, height);
}

function oval(c, x, y, w, h, color, thickness = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  if (thickness) {
    c.lineWidth = thickness;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

function bloom(c, x, y, radius, color, halo) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(.39, halo);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function ball(c, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  bloom(c, 0, 0, 2.6 * r, '#fff25bc4', '#d6ff2742');
  const felt = c.createRadialGradient(.38 * r, -.46 * r, 0, 0, 0, r);
  felt.addColorStop(0, '#fffec3');
  felt.addColorStop(.57, '#e6fc55');
  felt.addColorStop(.93, '#96b322');
  felt.addColorStop(1, '#b7e9bc');
  oval(c, 0, 0, r, r, felt);
  c.lineWidth = r * .105;
  c.strokeStyle = '#fffdf1';
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(-r * .7, -r * .7);
    c.bezierCurveTo(0, -r * .22, 0, r * .22, -r * .7, r * .7);
    c.stroke();
    c.rotate(Math.PI);
  }
  c.restore();
}

export class Scene {
  reduce = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.art = art;
    if (!this.c) throw new Error('Canvas unavailable');
  }

  get reduced() { return this.reduce.matches; }

  reset() {
    this.burst = null;
    this.trail = [];
    this.last = this.gait = this.spin = 0;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2800000 / (width * height)));
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.w = Math.min(width, height * 2.3);
    this.h = height * .845;
    this.screenHeight = height;
    this.left = (width - this.w) * .5;
    this.top = height * .055;
    this.c.setTransform(dpr, 0, 0, dpr, this.left * dpr, this.top * dpr);
    this.c.lineCap = this.c.lineJoin = 'round';
    this.dog = Math.min(this.h * .57, this.w * .79);
    this.ship = Math.min(this.h * .196, this.w * .173);
    this.rock = Math.min(this.dog * .29, this.w * .172, this.h * .152);
    this.trail = [];
  }

  toLane(x) {
    return (x - this.canvas.getBoundingClientRect().left - this.left) / this.w;
  }

  react(event, time) {
    if (event.name !== 'drop') this.trail.length = 0;
    if (event.name === 'catch' || event.name === 'drop') return;
    this.burst = { ...event, time };
  }

  draw(f, after = 0) {
    const { c, w, h } = this;
    const dt = f.elapsed - this.last;
    this.last = f.elapsed;
    this.gait += dt * (16 + f.speed * 4);
    if (f.stage !== 'bring') this.spin += dt * (19 + f.speed * 4);
    const motion = !this.reduced;
    const { dog, rock, ball: decoy } = f.paths();
    const elapsed = f.elapsed + after;
    const since = this.burst ? elapsed - this.burst.time : Infinity;
    const shock = motion ? Math.max(0, 1 - since * 5) ** 2 : 0;
    c.clearRect(-this.left, -this.top, w + 2 * this.left + 1, this.screenHeight + 1);
    c.save();
    if (shock) c.translate(0, Math.sin(since * 74) * shock * this.ship * .045);
    this.lane(f);
    this.buddy(f, dog);
    this.interceptor(f, shock);
    if (this.burst?.name !== 'impact') this.asteroid(f, rock);
    if (decoy) ball(c, decoy.x * w, decoy.y * h, this.rock * .27 * decoy.size, motion ? f.age * 4 : 0);
    if (since < 1) this.feedback(since);
    c.restore();
  }

  lane(f) {
    const { c, w, h } = this;
    c.save();
    c.beginPath();
    c.moveTo(.04 * w, orbit(.04) * h);
    c.quadraticCurveTo(.5 * w, (2 * orbit(.5) - orbit(.04)) * h, .96 * w, orbit(.96) * h);
    c.lineWidth = 1.5;
    c.strokeStyle = '#93ddff63';
    c.stroke();
    if (f.stage === 'bring' || f.stage === 'fall') {
      const target = f.aligned ? '#92ffea' : '#ffd059';
      const r = Math.min(this.rock * .54, w * .061);
      const x = f.aim * w;
      const y = orbit(f.aim) * h;
      const pulse = this.reduced ? 0 : Math.sin(f.elapsed * 8);
      if (f.stage === 'fall') {
        for (let i = 1; i < 13; i++) {
          const t = i / 13;
          if (t <= f.progress) continue;
          const p = f.incoming(t);
          oval(c, p.x * w, p.y * h, 2.2, 2.2, target + 'c0');
        }
      }
      bloom(c, x, y, r * 1.8, target + '70', target + '36');
      const radius = r * (1 + .065 * pulse);
      oval(c, x, y, radius, radius * .42, '#091530ad', 6);
      oval(c, x, y, radius, radius * .42, target, 3);
      oval(c, x, y, r * .18, r * .1, target);
      if (!f.aligned) {
        const tip = y - (.83 + .12 * pulse) * r;
        c.beginPath();
        c.moveTo(x - .3 * r, tip - .2 * r);
        c.lineTo(x, tip);
        c.lineTo(x + .3 * r, tip - .2 * r);
        c.lineWidth = 4;
        c.strokeStyle = target;
        c.stroke();
      }
    }
    c.restore();
  }

  buddy(f, dog) {
    const { c, w, h, art } = this;
    const size = this.dog * dog.size;
    c.save();
    c.translate(w * dog.x, h * dog.y);
    c.rotate(dog.tilt);
    if (f.stage === 'fake') {
      // Keep the muzzle on the flight path as Buddy turns to and from profile.
      const t = f.progress;
      const facing = (t < PIVOT ? 1 : -1) * f.side;
      const profile = Math.min(t, Math.abs(t - PIVOT), 1 - t) / .08;
      const room = (facing > 0 ? dog.x : 1 - dog.x) * w;
      const width = Math.min(size * 1.25, room / (.33 + .48 * clamp(profile)));
      c.scale(-facing, 1);
      if (profile < 1) {
        const frame = Math.floor(profile * 9);
        const yaw = frame / 8;
        sprite(c, art.turn, 3, 3, frame, width, .5 - .31 * yaw, .45 - .087 * yaw);
      } else {
        const stride = this.reduced ? 0 : Math.floor(this.gait * 1.08) % 24;
        sprite(c, art.chase, 6, 4, stride, width, .15, .32);
      }
    } else {
      const pose = this.reduced ? 0 : Math.floor(this.gait) % 40;
      sprite(c, art.buddy, 8, 5, pose, size, .515, .47);
    }
    c.restore();
  }

  interceptor(f, shock) {
    const { c, w, h, ship } = this;
    const bank = f.vx / MAX_SPEED;
    const x = w * f.x;
    const y = h * orbit(f.x) + this.rock * .39;
    const reach = REACH * w;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan(.42 * (f.x - .5) * h / w));
    c.translate(0, ship * shock * .13);
    c.save();
    c.translate(0, ship * .42);
    c.rotate(bank * .32);
    const power = this.reduced ? .5 : .5 + Math.sin(f.elapsed * 51) * .12 + Math.abs(bank) * .38;
    const frame = Math.round(6 + bank * 6);
    const roll = (frame - 6) * Math.PI / 30;
    for (const side of [-1, 1]) {
      // Project each nozzle through the same six-degree banks as the baked ship.
      const px = ship * (.1037 * side * Math.cos(roll) - .0043 * Math.sin(roll));
      const py = ship * (.38176 + .06222 * side * Math.sin(roll) + .00258 * Math.cos(roll));
      const jet = ship * power * .66;
      const plume = c.createLinearGradient(px, py, px, py + jet);
      plume.addColorStop(0, '#efffff');
      plume.addColorStop(.26, '#77faff');
      plume.addColorStop(1, '#15a0ff00');
      c.fillStyle = plume;
      c.beginPath();
      c.moveTo(px - .063 * ship, py);
      c.lineTo(px, py + jet);
      c.lineTo(px + .063 * ship, py);
      c.fill();
      bloom(c, px, py + ship * .11, ship * .27, '#a6ffffd9', '#128cff77');
    }
    sprite(c, this.art.ship, 4, 4, frame, ship);
    c.restore();

    const ready = f.aligned && (f.stage === 'bring' || f.stage === 'fall');
    const color = ready ? '#67ffcc' : '#67dfff';
    const height = this.ship * .25;
    const field = c.createLinearGradient(0, 0, 0, height * 1.75);
    field.addColorStop(0, color + 'c7');
    field.addColorStop(.33, color + '41');
    field.addColorStop(1, '#327bfc00');
    c.beginPath();
    c.moveTo(-reach, height);
    c.quadraticCurveTo(0, -height, reach, height);
    c.lineTo(reach * .72, height * 1.95);
    c.lineTo(-reach * .72, height * 1.95);
    c.fillStyle = field;
    c.fill();
    c.beginPath();
    c.moveTo(-reach, height);
    c.quadraticCurveTo(0, -height, reach, height);
    c.lineWidth = 9;
    c.strokeStyle = color + '4a';
    c.stroke();
    c.lineWidth = ready ? 4.5 : 3;
    c.strokeStyle = color;
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = '#f5ffff';
    c.stroke();
    for (const end of [-reach, reach]) oval(c, end, height, 3, 3, '#ddffff');
    c.restore();
  }

  asteroid(f, p) {
    const { c, w, h, trail } = this;
    const x = p.x * w, y = p.y * h, size = this.rock * p.size;
    const held = f.stage === 'bring';
    const flying = !held && (f.stage !== 'fake' || f.progress < .35);
    if (flying && !this.reduced) {
      while (trail.length && f.elapsed - trail[0].time >= TRAIL_LIFETIME) trail.shift();
      if (!trail.length || f.elapsed - trail.at(-1).time > .008) trail.push({ x, y, time: f.elapsed });
      if (trail.length > 1) {
        const start = trail[0];
        const g = c.createLinearGradient(start.x, start.y, x, y);
        g.addColorStop(0, '#ff4c0a00');
        g.addColorStop(.65, '#ff842150');
        g.addColorStop(1, '#ffd467f0');
        c.strokeStyle = g;
        c.lineWidth = size * .58;
        c.beginPath();
        for (const point of trail) c.lineTo(point.x, point.y);
        c.stroke();
        for (const [i, point] of trail.entries()) {
          const life = 1 - (f.elapsed - point.time) / TRAIL_LIFETIME;
          const dx = Math.sin(i * 13.6) * size * (.66 - .31 * life);
          oval(c, point.x + dx, point.y, 1.7 * life, 2.7 * life, '#ffbf67');
        }
      }
    }
    c.save();
    c.translate(x, y);
    const grip = held ? 1 : f.stage === 'fall' ? clamp(1 - f.progress * 12)
      : f.stage === 'away' || f.stage === 'fake' ? clamp((f.progress - .92) * 12.5) : 0;
    if (grip) {
      c.globalAlpha = grip;
      bloom(c, 0, size * .09, size * .76, '#0e0815', '#200b0ae3');
      c.globalAlpha = 1;
    }
    bloom(c, 0, 0, size * (flying && !grip ? 1.14 : .72), '#ffecbd', flying && !grip ? '#ff71188c' : '#ff822c36');
    // The upper lip overlaps the rock as the jaws close around it.
    if (grip) {
      const lip = size * (-.56 + grip * .39);
      c.beginPath();
      c.moveTo(-.55 * size, -.55 * size);
      c.bezierCurveTo(-.14 * size, lip, .15 * size, lip, .55 * size, -.6 * size);
      c.lineTo(.55 * size, .55 * size);
      c.lineTo(-.55 * size, .55 * size);
      c.clip();
    }
    const frame = this.reduced ? 0 : Math.floor(this.spin) % 48;
    sprite(c, this.art.rock, 8, 6, frame, size);
    if (grip) {
      c.globalAlpha = grip;
      bloom(c, 0, -.44 * size, .43 * size, '#190908ed', '#3b140b8f');
    }
    c.restore();
  }

  feedback(age) {
    const { c, ship, burst } = this;
    const { x, y, name } = burst;
    const impact = name === 'impact';
    const saved = name === 'saved';
    const perfect = name === 'perfect';
    const color = impact ? '#ff702d' : perfect || saved ? '#ffcf3c' : '#83faff';
    c.save();
    c.translate(x * this.w, y * this.h);
    if (!this.reduced) {
      const s = ship * (impact ? 3 : saved ? 2 : 1);
      const t = 1 - (1 - age) ** 3;
      c.globalAlpha = (1 - age) ** (impact || saved ? 1 : 2);
      c.globalCompositeOperation = 'lighter';
      bloom(c, 0, 0, s * (.75 + t), '#fff4c8', color + '78');
      oval(c, 0, 0, s * t * 1.14, s * t * .64, color + 'b0', 2);
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4;
        const dx = Math.sin(a), dy = Math.cos(a);
        const radius = s * (.21 + (i % 13 + 3) / 11 * t);
        const length = s * (.012 + .086 * (1 - t));
        c.strokeStyle = i % 3 ? color : '#ffefe2';
        c.lineWidth = (i % 3 + 1) * (1 - age);
        c.beginPath();
        c.moveTo(dx * radius, dy * radius * .78);
        c.lineTo(dx * (radius + length), dy * (radius + length) * .78);
        c.stroke();
      }
    }
    if (perfect || name === 'hit') {
      c.globalAlpha = clamp((1 - age) * 3);
      c.globalCompositeOperation = 'source-over';
      const fontSize = clamp(ship * .28, 18, 40);
      const label = perfect ? 'Perfect!' : 'Bounce!';
      const offset = clamp(x * this.w, fontSize * 2.4, this.w - fontSize * 2.4) - x * this.w;
      c.translate(offset, -ship * (.44 + (this.reduced ? 0 : age * .45)));
      c.rotate(-.09);
      c.font = fontSize + 'px Fugaz, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = perfect ? '#ffe565' : '#f6ffff';
      c.strokeStyle = '#0a203a';
      c.lineWidth = fontSize * .19;
      c.strokeText(label, 0, 0);
      c.fillText(label, 0, 0);
    }
    c.restore();
  }
}
