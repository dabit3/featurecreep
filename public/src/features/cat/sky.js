import { clamp, colors, distance, homeward, orbitPoint } from './orbit.js';
import { Paint, aqua, disk, glow, gold, label, loop, red, spark, stroke, tau } from './paint.js';

const accents = { lost: red, swat: gold, bump: gold, rescue: aqua, lure: '#ff81ac', won: aqua };

export class Sky {
  constructor(canvas, lights, art) {
    this.canvas = canvas;
    this.lights = lights;
    this.ctx = canvas.getContext('2d');
    this.art = new Paint(this.ctx, art);
    this.fx = [];
    this.stars = Array.from({ length: 105 }, (_, i) => ({
      x: Math.random(), y: .085 + Math.random() * .81, phase: Math.random() * tau,
      size: i < 16 ? 4 + Math.random() * 7 : .7 + Math.random() * 1.2,
    }));
    this.resize();
  }

  resize(playing = false) {
    const w = this.w = this.canvas.clientWidth;
    const h = this.h = this.canvas.clientHeight;
    this.tall = w <= h * .95;
    const area = w * h;
    this.fullDpr = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(2600000 / area));
    // The moving title art fills half the screen. Budget it separately
    // from the static lighting, lettering and full-resolution gameplay.
    this.dpr = playing ? this.fullDpr : Math.min(this.fullDpr, Math.max(1, Math.sqrt(1350000 / area)));
    const width = Math.round(w * this.dpr), height = Math.round(h * this.dpr);
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const top = this.tall ? h * .314 : h * .246;
    const bottom = this.tall ? h - Math.max(h * .137, 87) : h - Math.max(h * .102, 43);
    this.cy = (bottom + top) / 2;
    this.unit = Math.min(w * .98, (bottom - top) * 2.62) / 1000;
    this.height = (bottom - top) / (2 * this.unit);
    this.fx = [];
  }

  local(x, y) {
    return { x: (x - this.w / 2) / this.unit, y: (y - this.cy) / this.unit };
  }

  backdrop(t) {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const { x, y, phase, size } of this.stars) {
      if (y < .17 && (x < .21 || x > .79)) continue;
      const a = .62 + .35 * Math.sin(t * 1.72 + phase);
      const light = phase > 3.9 ? '#ffe2a6' : '#cbecff';
      const r = size * Math.min(1.5, .55 + h / 1500);
      ctx.globalAlpha = a;
      const px = x * w + Math.sin(t * .64 + phase) * r;
      if (size > 3) {
        glow(ctx, px, y * h, r * 2, light, .52);
        spark(ctx, px, y * h, r * (a + .44), light);
      } else disk(ctx, px, y * h, r, light);
    }
    ctx.globalAlpha = 1;
  }

  frameTitle(heading, launch) {
    const top = heading.getBoundingClientRect();
    const bottom = launch.getBoundingClientRect();
    const available = bottom.top - top.bottom;
    if (this.tall) {
      const size = Math.max(1, Math.min(this.w * .958, available / .96));
      this.title = { size, x: this.w * .5, y: (top.bottom + bottom.top) / 2 - .456 * size };
    } else {
      const size = Math.min(this.w * .55, this.h * .88);
      const x = this.w * .5 + Math.min(.21 * this.w, this.h * .385);
      this.title = { size, x, y: this.h * .475 - size * .419, heading: top };
    }
    // The title's large soft lighting and trails never move. Composite them once.
    this.lights.width = Math.round(this.w * this.fullDpr);
    this.lights.height = Math.round(this.h * this.fullDpr);
    const ctx = this.lights.getContext('2d');
    const { x, y, size } = this.title;
    ctx.setTransform(this.fullDpr, 0, 0, this.fullDpr, 0, 0);
    glow(ctx, x, y + .41 * size, .91 * size, '#614baa', .64);
    glow(ctx, x + size * .39, y + .47 * size, size * .68, '#fe8462', .26);
    ctx.save();
    ctx.translate(x - size * .09, y + .577 * size);
    ctx.rotate(-.36);
    const trail = ctx.createLinearGradient(-.66 * size, 0, .56 * size, 0);
    trail.addColorStop(0, '#b8e5ff00');
    trail.addColorStop(.4, '#ffefacba');
    trail.addColorStop(.86, '#acdfff9c');
    trail.addColorStop(1, '#9aadff00');
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, size * (.73 + .108 * i), size * (.21 + .082 * i), 0, -.6, 2.7);
      ctx.globalAlpha = .21;
      stroke(ctx, trail, size * .008);
      ctx.globalAlpha = i === 1 ? 1 : .61;
      stroke(ctx, trail, size * .0018);
    }
    ctx.restore();
  }

  cover(t) {
    this.backdrop(t);
    const { art, ctx, tall } = this;
    art.pixels = this.dpr;
    const { x, y, size, heading } = this.title;
    const bob = Math.sin(t * 1.26) * size * .016;
    const dot = {
      x: x + size * (.211 + Math.sin(t * 1.54) * .072),
      y: y + size * (.708 - .044 * Math.cos(t * 2)),
    };
    const rocket = { x: x + .368 * size, y: y + .789 * size + bob };
    const earth = { x: x - size * .238, y: y + size * .78 - bob };
    art.nova(x, y, size, this.look || dot, t, { laser: true }, true);
    const saturnX = x - (tall ? .37 : .422) * size;
    const gap = !tall && saturnX - heading.right > size * .15;
    const saturnY = tall ? y + .07 * size : gap ? y + .169 * size : Math.min(heading.top - size * .09, y + size * .076);
    art.planet('Saturn', saturnX, saturnY + bob * .69, (gap ? .066 : .057) * size, -.83 + .05 * Math.sin(t));
    art.planet('Earth', earth.x, earth.y, .133 * size, .09 * Math.sin(t * .76));
    const angle = Math.atan2(dot.y - rocket.y, dot.x - rocket.x);
    art.beam(rocket, dot, size * .015, false, t);
    art.rocket(rocket.x, rocket.y, .126 * size, angle, t, .84, red);
    spark(ctx, earth.x - size * .104, earth.y - size * .082, size * .027, '#fffbd8');
  }

  receive(events, time) {
    for (const event of events) {
      const color = accents[event.type];
      if (color) this.fx.push({ ...event, color, start: time });
    }
  }

  particles(t, reduced, font, scale) {
    const ctx = this.ctx;
    this.fx = this.fx.filter(e => t - e.start < 1.14);
    for (const e of this.fx) {
      const life = (t - e.start) / 1.14;
      const fade = 1 - life * life;
      ctx.globalAlpha = fade;
      if (!reduced) {
        const power = e.type === 'bump' ? .34 : 1;
        const r = scale * power * (24 + 114 * Math.sqrt(life));
        loop(ctx, e, r, e.color + '88', 5 * scale * fade);
        for (let i = 0; i < 18; i++) {
          const angle = i * tau / 18 + life * .23;
          const spread = r * (.61 + .47 * Math.sin(17 * i));
          spark(ctx, e.x + spread * Math.cos(angle), e.y + spread * Math.sin(angle),
            (6 + i % 7) * scale * fade, i % 3 === 0 ? '#fff5e2' : e.color);
        }
      }
      if (e.label) {
        const x = clamp(e.x, -490 + font * 2, 490 - font * 2);
        label(ctx, e.label, x, e.y - (2 + life * 2.8) * font, font * 1.5, e.color);
      }
    }
    ctx.globalAlpha = 1;
  }

  tracks(g, t) {
    const { ctx } = this;
    const s = g.scale;
    const thickness = Math.max(s, .87 / this.unit);
    for (const p of g.worlds) {
      const selected = p.loose && (!g.tow || g.tow === p);
      const color = colors[p.name];
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, tau);
      if (selected) {
        stroke(ctx, '#00ebff28', 15 * s);
        stroke(ctx, '#50f8ff8a', 5 * s);
        ctx.setLineDash([10 * s, 7 * s]);
        ctx.lineDashOffset = -t * 47;
        stroke(ctx, '#cdfffa', 2.1 * thickness);
        ctx.setLineDash([]);
      } else {
        stroke(ctx, '#7ebdff12', 5.6 * thickness);
        stroke(ctx, p === g.earth ? '#8bfee490' : '#bccfff60', thickness);
      }
      if (p.loose) continue;
      for (let i = 0; i < 10; i++) {
        const a = p.angle - .1 * i;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.rx, p.ry, 0, a - .101, a);
        ctx.globalAlpha = 1 - i / 10;
        stroke(ctx, color + '2e', 9 * s * (1 - i / 11));
        stroke(ctx, color, 2.65 * s * (1 - i / 11));
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const point = orbitPoint(p, p.angle - .22 - .62 * ((t * .24 + .2 * i) % 1));
        disk(ctx, point.x, point.y + Math.sin(i + t * 3) * 3 * s, s * 1.7, color);
      }
    }
  }

  indicators(g, t, font) {
    const { ctx } = this;
    const s = g.scale;
    const danger = g.mood === 'wiggle' ? g.target : g.mood === 'pounce' && g.victim;
    const earth = g.earth;
    for (const p of g.worlds) {
      if (!p.loose) continue;
      const home = homeward(p);
      const r = p.r + 10 * s;
      if (!g.tow || p === g.tow) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(home.x, home.y);
        ctx.setLineDash([3 * s, 7 * s]);
        stroke(ctx, aqua, 2.6 * s);
        ctx.setLineDash([]);
        loop(ctx, home, p.r * .77, '#8efff880', 2.3 * s);
        spark(ctx, home.x, home.y, p.r * .68, '#dbfffe');
      }
      loop(ctx, p, r, aqua, 2.6 * s);
      for (let i = 0; i < 3; i++) loop(ctx, p, r + 4 * s, '#dafffb', 3 * s, t * 2 + tau * i / 3, .54);
    }
    if (danger !== earth) {
      loop(ctx, earth, earth.r + 5 * s, '#87ffda99', 1.9 * s);
      const close = g.laser && distance(g.aim, earth) < earth.r + 65 * s;
      if (close) loop(ctx, earth, earth.r + 12 * s, '#ff827b', 3 * s);
    }
    if (danger) {
      const r = danger.r + (14 + 2 * Math.cos(t * 12)) * s;
      loop(ctx, danger, r, '#ff355558', 9 * s);
      loop(ctx, danger, r, '#ff715f', 3 * s);
      loop(ctx, danger, r, '#fff1c4', 4 * s, -Math.PI / 2, g.mood === 'pounce' ? .01 : tau * (1 - g.progress));
      disk(ctx, danger.x, danger.y - r - font * .36, font * .85, '#ff4763');
      label(ctx, '!', danger.x, danger.y - r - font * .32, font * 1.25);
    }
    const gap = danger === earth ? 15 * s : 0;
    label(ctx, 'Earth', earth.x, earth.y + earth.r + gap + font * 1.02, font, danger === earth ? '#ffb7ae' : '#aeffdc');
    if (g.mood === 'rings') {
      for (let i = 0; i < 5; i++) {
        const a = i * tau / 5 + t * 3.4;
        const p = g.target;
        spark(ctx, p.x + p.r * 2.1 * Math.cos(a), p.y + p.r * 1.4 * Math.sin(a), s * 11, gold);
      }
    }
  }

  play(g, elapsed, reduced) {
    const { ctx, w, h, unit, cy, height, art } = this;
    const t = reduced ? 0 : elapsed;
    const s = g.scale;
    const font = clamp(17 * s * unit, 12, 24) / unit;
    this.backdrop(t);
    ctx.translate(w / 2, cy);
    ctx.scale(unit, unit);
    art.pixels = this.dpr * unit;
    const hit = g.mood === 'recoil' && g.progress < .42 || g.phase === 'lost';
    if (!reduced && hit) {
      const j = g.phase === 'lost' ? clamp(1 - (elapsed - g.time) * 3, 0, 1) : 1 - g.progress / .42;
      ctx.translate(Math.sin(t * 87) * j * 4 * s, Math.cos(t * 93) * j * 6 * s);
    }
    const size = Math.min(this.tall ? 712 : 530, h * (this.tall ? .334 : .405) / unit);
    const focus = g.mood === 'pounce' || g.mood === 'recoil' ? g.strike : g.laser ? g.aim : g.target;
    const catX = (this.tall ? .126 + Math.sin(t * .65) * .035 : Math.sin(t * .65) * .066) * size;
    const catY = -height - size * (this.tall ? .67 : .595);
    glow(ctx, catX, catY + size * .5, size * .81, '#8b6dee', .4);
    const hand = art.nova(catX, catY, size, focus, t, g);
    if (g.mood === 'nap') {
      for (let i = 0; i < 3; i++) {
        label(ctx, 'z', catX + size * (.29 + .06 * i), catY + size * (.35 - i * .08 + .016 * Math.sin(t * 2 + i)),
          font * (1.23 + .24 * i), '#ffe8b2');
      }
    }
    this.tracks(g, t);
    const sun = g.sun;
    glow(ctx, 0, 0, 6 * sun.r, '#fd772b', .32);
    art.planet('Sun', 0, 0, sun.r * (1 + .022 * Math.sin(t * 3)), t * .103);
    for (let i = 0; i < 9; i++) {
      const a = t * .45 + i * tau / 9;
      const d = sun.r * (1.03 + .28 * Math.sin(i * 3 + t * 1.8) ** 2);
      spark(ctx, Math.cos(a) * d, Math.sin(a) * d, (3 + i % 4) * s, '#fff4aa');
    }
    for (const p of g.worlds) {
      if (p.loose) {
        for (let i = 0; i < 8; i++) {
          const k = (i + 1) / 8;
          glow(ctx, p.x - p.vx * .37 * k, p.y - p.vy * .37 * k, p.r * (1 - k * .5), aqua, .31 * (1 - k));
        }
      }
      const tilt = p.name === 'Saturn' ? -.7 + .08 * Math.sin(t * .7) : t * .026;
      art.planet(p.name, p.x, p.y, p.r, tilt + p.spin);
    }
    this.indicators(g, t, font);
    const ship = g.ship;
    if (g.laser) art.beam(ship, g.aim, 11 * s, false, t);
    else if (g.tow) art.beam(ship, g.tow, g.tow.r + 6 * s, true, t);
    else if (this.reticle) {
      loop(ctx, g.aim, 10 * s, '#f5f7fbbf', 1.6 * s);
      disk(ctx, g.aim.x, g.aim.y, 2.6 * s, '#ff9f9f');
    }
    const angle = g.tow ? Math.atan2(g.tow.y - ship.y, g.tow.x - ship.x) :
      g.laser ? Math.atan2(g.aim.y - ship.y, g.aim.x - ship.x) : ship.heading;
    const thrust = Math.min(1, Math.hypot(ship.vx, ship.vy) / 450);
    art.rocket(ship.x, ship.y, 53 * s, angle, t, thrust, g.laser ? red : g.tow ? aqua : null);
    if (g.reach) art.swipe(hand, g.strike, g.reach, Math.max(size * .314, 86 * s));
    this.particles(elapsed, reduced, font, s);
  }
}
