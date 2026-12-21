import { onPath } from './trails.js';
import { CHANGE, APPROACH, CHIME } from './hike.js';
import { Light, contact, glow } from './light.js';
import { Actors } from './actors.js';

const PI = Math.PI;
const tau = 2 * PI;
const clamp = n => Math.min(1, Math.max(0, n));
const smooth = n => n * n * (3 - 2 * n);
const between = (a, b, f) => a + (b - a) * f;
const lerp = (a, b, f) => ({ x: between(a.x, b.x, f), y: between(a.y, b.y, f) });

export class Diorama {
  constructor(section) {
    this.canvas = section.querySelector('#bt-view');
    this.c = this.canvas.getContext('2d');
    if (!this.c) throw Error('2D canvas unavailable');
    this.photo = section.querySelector('#bt-photo');
    this.art = {};
    this.loading = {};
    this.light = new Light(section.querySelector('#bt-sun'));
    this.actors = new Actors(this.c, this.art);
    this.holds = new Map();
    this.boot = new Path2D('M-9 2C-17-13-12-22-3-23C9-24 12-13 9 2Z M-8 8H8V16Q8 22 0 22T-8 16Z');
    this.resize();
  }

  load(...names) {
    return Promise.all(names.map(name => {
      if (!this.loading[name]) {
        const image = new Image();
        image.src = new URL('./art/' + name + '.webp', import.meta.url);
        this.loading[name] = image.decode().then(() => { this.art[name] = image; }).catch(error => {
          delete this.loading[name];
          throw error;
        });
      }
      return this.loading[name];
    }));
  }

  prepare(trail) {
    return this.load(trail.id, trail.id + '-tall', 'birds', 'hiker', 'clearing', 'clearing-tall',
      'porch', 'porch-tall', 'brass', 'cord');
  }

  resize() {
    const w = this.w = this.canvas.clientWidth;
    const h = this.h = this.canvas.clientHeight;
    this.tall = w <= h;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w * h)));
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.c.imageSmoothingQuality = 'medium';
    this.unit = Math.min(w, h) / 560;
    this.holds.clear();
    this.selected = null;
    this.pull = 0;
    this.light.sparks = [];
    this.scene = '';
  }

  background(scene, flipped = false) {
    if (this.scene === scene && this.flipped === flipped) return;
    this.scene = scene;
    this.flipped = flipped;
    const style = this.photo.style;
    style.transform = flipped ? 'scaleX(-1)' : '';
    style.backgroundImage = this.art[scene] ? 'url("' + this.art[scene].src + '")' : '';
    if (scene.startsWith('porch')) {
      this.hook = this.tall
        ? { x: this.w * .68, y: this.h * .397, scale: Math.min(this.w / 1400, this.h / 2800) }
        : { x: this.w * .72, y: this.h * .246, scale: this.h / 1536 };
    }
    this.light.sparks = [];
  }

  point(progress) {
    const p = onPath(this.path, progress);
    return { x: p.x * this.w / (this.tall ? 560 : 1000), y: p.y * this.h / (this.tall ? 1000 : 560) };
  }

  get radius() { return Math.max(20, this.unit * (this.tall ? 34 : 25)); }

  hit(event, choices) {
    let best = this.radius * 1.65;
    let found;
    for (const choice of choices) {
      const p = this.point(choice.step ?? choice);
      const d = Math.hypot(event.clientX - p.x, event.clientY - p.y);
      if (d < best) {
        found = choice;
        best = d;
      }
    }
    return found;
  }

  cue(name, detail) {
    if (name === 'drop' || name === 'crumb') {
      const p = this.point(detail.step);
      this.light.burst(p.x, p.y, this.radius * 2.3);
    } else if (name === 'magic' || name === 'snatch') {
      this.light.burst(this.bird.x, this.bird.y, 125 * this.unit);
    } else if (name === 'clap' || name === 'bite' || name === 'flap') {
      this.light.burst(this.flying.x, this.flying.y, 90 * this.unit, detail === false ? '#ffa27e' : '#fff5b8');
    }
  }

  draw(run, dt) {
    const c = this.c;
    this.reduced = this.light.reduced.matches;
    this.t = this.reduced ? 0 : run?.clock ?? performance.now() / 1000;
    c.clearRect(0, 0, this.w, this.h);
    const phase = run?.phase;
    if (!run || phase === 'won') this.background(phase || 'cover');
    else if (['fly', 'eat', 'lost'].includes(phase)) {
      this.background(this.tall ? 'clearing-tall' : 'clearing');
      this.flight(run);
    } else if (phase === 'bell' || phase === 'ring') {
      this.background(this.tall ? 'porch-tall' : 'porch');
      this.door(run);
    } else {
      this.background(run.trail.id + (this.tall ? '-tall' : ''), run.trail.flipped);
      this.path = run.path = this.tall ? run.trail.tall : run.trail.wide;
      this.map(run);
    }
    this.light.paint(c, this.w, this.h, this.t, dt, this.scene.replace('-tall', ''), this.flipped);
    if (!this.reduced && ['arrive', 'ring', 'change'].includes(phase)) {
      const end = { arrive: APPROACH, ring: CHIME, change: CHANGE }[phase];
      const fade = clamp((run.age - end + .29) / .29);
      if (fade > 0) {
        c.fillStyle = 'rgba(255,235,175,' + fade * .78 + ')';
        c.fillRect(0, 0, this.w, this.h);
      }
    }
  }

  print(step) {
    const c = this.c;
    const p = this.point(step);
    const next = this.point(step + .32);
    const r = this.radius * (1 + Math.sin(this.t * 3 + step) * .042);
    c.save();
    c.translate(p.x, p.y);
    c.scale(r / 30, r / 30);
    glow(c, 0, 0, 49, '#ffde59');
    c.strokeStyle = '#fff5b1';
    c.lineWidth = 2;
    c.fillStyle = '#693305bf';
    c.beginPath();
    c.arc(0, 0, 29, 0, tau);
    c.fill();
    c.stroke();
    c.rotate(Math.atan2(next.y - p.y, next.x - p.x) + PI / 2);
    if (step % 2) c.scale(-1, 1);
    c.fillStyle = '#ffda69';
    c.fill(this.boot);
    c.strokeStyle = '#905629';
    c.lineWidth = 2.1;
    c.beginPath();
    for (let j = -14; j < -1; j += 6) {
      c.moveTo(-9, j + 3);
      c.lineTo(-2, j);
      c.lineTo(8, j + 3);
    }
    c.stroke();
    c.restore();
  }

  route(run) {
    const c = this.c;
    const r = this.radius;
    c.save();
    c.beginPath();
    for (let i = run.leg * 2; i < 6.5; i += .25) {
      const a = this.point(i);
      const b = this.point(i + .25);
      const mid = lerp(a, b, .5);
      if (i === run.leg * 2) c.moveTo(a.x, a.y);
      c.quadraticCurveTo(a.x, a.y, mid.x, mid.y);
    }
    c.lineCap = 'round';
    c.setLineDash([r * .1, r * .51]);
    c.lineWidth = r * .18;
    c.strokeStyle = '#62341566';
    c.stroke();
    c.lineWidth = r * .08;
    c.strokeStyle = '#fff6bf';
    c.stroke();
    c.restore();
  }

  map(run) {
    const c = this.c;
    const { phase, largest, nearest } = run;
    const u = this.unit;
    if (phase !== 'arrive') this.route(run);
    const here = this.point(run.hiker);
    const facing = this.point(nearest?.step ?? Math.min(6.5, run.hiker + .5));
    const direction = facing.x < here.x ? -1 : 1;
    const height = Math.max(69, (this.tall ? 135 : 113) * u * (.83 + .31 * here.y / this.h));
    const away = facing.y < here.y - u * 26;
    this.actors.hike(here, height, direction, run.moving && !this.reduced ? run.feet : 0,
      this.t, away, this.flipped, phase === 'arrive' && !this.reduced ? run.age - .65 : 0);
    for (const step of run.prints) this.print(step);
    const attack = ['dive', 'change', 'escape', 'stolen'].includes(phase);
    const thief = attack && this.swoop(run);
    if (phase === 'dive') this.pinchArrows(run);
    for (const crumb of run.crumbs) {
      let p = this.point(crumb.step);
      const held = this.holds.get(crumb);
      if (held) p = held;
      const big = largest === crumb && attack;
      const age = run.clock - crumb.at;
      let size = this.radius * 1.84 * crumb.size;
      if (phase === 'change') {
        const aim = lerp(this.point(run.crumbs[0].step), this.point(run.crumbs[1].step), .5);
        p = lerp(p, aim, Math.sin(clamp(run.age / .64) * PI));
      }
      if (big && ['escape', 'stolen'].includes(phase)) {
        p = { x: thief.x + thief.dir * u * 32, y: thief.y + 14 * u };
        size *= .74;
      } else {
        contact(c, p.x + size * .12, p.y + size * .22, size * .78, size * .35);
        if (phase === 'dive') {
          const left = 1 - run.approach;
          c.beginPath();
          c.arc(p.x, p.y, size * .62, -PI / 2, -PI / 2 + (big ? left : 1) * tau);
          c.strokeStyle = this.selected === crumb || held ? '#fff' : big ? '#ff6028' : '#fff0a3';
          c.lineWidth = (this.selected === crumb || held ? 6 : 4) * u;
          c.stroke();
          glow(c, p.x, p.y - size * .1, size * .94, '#ffcf45c0');
        }
        if (age < .39 && !this.reduced) {
          p.y -= (1 - age / .39) ** 2 * size * 2.4;
          size *= 1 + Math.sin(age * 32) * .11;
        }
      }
      this.actors.crumb(p, size, crumb.step);
    }
    if (attack && phase !== 'stolen') {
      this.bird = thief;
      const magic = phase === 'change' && run.age >= .34;
      const wing = magic ? 0 : Math.round(2 - 2 * Math.cos(this.t * 15));
      this.actors.bird(thief, thief.size, thief.dir, magic ? 1 : 0, wing, thief.angle);
    } else if (phase === 'lay' && run.leg !== 1) {
      const perched = this.swoop(run);
      this.actors.perch({ x: perched.x, y: perched.y + 26 * u }, 81 * u, perched.dir, this.t);
    }
  }

  swoop(run) {
    const u = this.unit;
    const { sizes } = run.trail;
    const first = run.end - 1;
    const step = run.phase === 'lay' ? (sizes[first - 1] > sizes[first] ? first : run.end) : run.largest.step;
    const target = this.point(step);
    const other = this.point(step === first ? run.end : first);
    let approach = 1;
    if (run.phase === 'lay') approach = 0;
    if (run.phase === 'dive') approach = run.approach;
    if (run.phase === 'change') approach = between(run.pinchDepth, 1, clamp(run.age / .34));
    // Approach from the outside of the pair, leaving both pinch targets visible.
    const from = Math.sign(target.x - other.x) || 1;
    const turn = run.phase === 'escape' || run.phase === 'stolen';
    const progress = run.phase === 'stolen' ? 1.5 : turn ? clamp(run.age / .95) : 0;
    const depth = smooth(clamp(approach));
    const arc = Math.sin(depth * PI);
    const span = Math.min(132, (from > 0 ? this.w - target.x : target.x) / u - 55);
    const x = target.x + from * u * ((1 - depth) * span + Math.sin(this.t * 2.2) * 16 * arc - 320 * progress);
    const rise = Math.min(146 * u, target.y - this.h * .2);
    const y = target.y - between(rise, u * 68, depth) - u * (arc * 21 + progress * 295);
    const size = (this.tall ? 140 : 122) * u * (.81 + .19 * depth);
    if (run.phase !== 'lay' && progress < 1) {
      contact(this.c, x + 12 * u, target.y + 6 * u, size * .53, size * .19, .54 * (1 - progress));
    }
    return { x, y, dir: -from, size, angle: from * (.6 * progress - arc * .25) };
  }

  pinchArrows(run) {
    const c = this.c;
    const [a, b] = run.crumbs.map(crumb => this.point(crumb.step));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const mid = lerp(a, b, .5);
    const r = this.radius;
    c.save();
    c.translate(mid.x, mid.y);
    c.rotate(angle);
    c.scale(r / 26, r / 26);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      c.translate(-7 + Math.sin(this.t * 5) * 3, 0);
      c.beginPath();
      c.moveTo(-8, -9);
      c.lineTo(0, 0);
      c.lineTo(-8, 9);
      c.strokeStyle = '#764320';
      c.lineWidth = 8;
      c.stroke();
      c.strokeStyle = '#fff6b1';
      c.lineWidth = 4;
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  flight(run) {
    const { w, h, c, tall, t } = this;
    const { homeSide, heading, phase, age, goodFlaps } = run;
    const scale = Math.min(w / (tall ? 560 : 1040), h / (tall ? 880 : 560));
    const hx = w * (.5 + homeSide * .285);
    const bx = w - hx;
    const floor = h * (tall ? .712 : .816);
    const height = (tall ? 294 : 340) * scale;
    const eating = phase !== 'fly';
    const fed = goodFlaps >= 2;
    const bite = !eating ? 0 : phase === 'lost' ? 1 : smooth(clamp(age / .53));
    const beat = run.beat;
    const dy = this.reduced ? 0 : Math.sin(t * 2.4) * 7 - Math.sin(beat * PI) * 38;
    const x = w * (.5 + .065 * run.travel);
    const y = h * (tall ? .351 : .41) + scale * dy;
    this.flying = lerp({ x, y }, {
      x: fed ? hx - homeSide * height * .23 : bx + homeSide * scale * 61,
      y: fed ? floor - height * .64 : floor - 100 * scale,
    }, bite);
    this.flying.y -= Math.sin(bite * PI) * 28 * scale;
    this.actors.hike({ x: hx, y: floor }, height, -homeSide, 0, t, false, false);
    this.actors.perch({ x: bx, y: floor }, (tall ? 157 : 186) * scale, homeSide, t, !fed && bite > .86);
    if (bite === 1) return;
    const size = (tall ? 180 : 244) * scale * (1 - bite * .75);
    contact(c, this.flying.x + size * .08, floor, size * .44, size * .09, .33);
    glow(c, this.flying.x, this.flying.y, size * .65, '#ffcb6586');
    const frame = this.reduced ? 2 : Math.round((1 - Math.cos(tau * beat)) * 2);
    this.actors.bird(this.flying, size, heading, 1, frame, heading * Math.sin(t * 3) * .08);
    if (!eating) this.arrow(run, scale, size);
  }

  arrow(run, scale, size) {
    const c = this.c;
    const rightWay = run.homeSide === run.heading;
    const p = this.flying;
    const since = run.clock - run.clapped;
    if (since < .38 && !this.reduced) {
      c.save();
      c.globalAlpha = 1 - since / .38;
      c.lineWidth = 4 * scale;
      c.strokeStyle = '#fff2ab';
      c.beginPath();
      c.arc(p.x, p.y, size * (.23 + since), 0, tau);
      c.stroke();
      c.restore();
    }
    c.save();
    c.translate(p.x + run.heading * size * .53, p.y);
    c.scale(run.heading * scale, scale);
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#fff6cd';
    c.fillStyle = rightWay ? '#378453' : '#d45126';
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(38, -9);
    c.lineTo(38, -26);
    c.lineTo(69, 0);
    c.lineTo(38, 26);
    c.lineTo(38, 9);
    c.lineTo(0, 9);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  door(run) {
    const { x, y, scale } = this.hook;
    const c = this.c;
    const ringing = run.phase === 'ring';
    const age = ringing ? run.age : 0;
    const swing = this.reduced ? 0 : Math.sin(age * 13) * Math.exp(-age * 1.84);
    const pull = ringing ? Math.sin(clamp(age / .25) * PI) : this.pull;
    const rest = this.reduced ? 0 : Math.sin(this.t * 2.5);
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.rotate(swing * .53);
    c.shadowColor = '#32190666';
    c.shadowOffsetX = -scale * 135;
    c.shadowOffsetY = scale * 89;
    c.shadowBlur = 16 * scale;
    c.save();
    c.translate(0, 482);
    c.rotate(.047 * rest + swing * .6);
    c.scale(1, 1 + pull * .1);
    c.drawImage(this.art.cord, -52, 3);
    c.shadowColor = 'transparent';
    if (!ringing) {
      c.beginPath();
      c.arc(0, 470, 122 + rest * 12, 0, tau);
      c.strokeStyle = '#fff4ac';
      c.lineWidth = 6;
      c.stroke();
      glow(c, 0, 450, 156, '#ffd05463');
    }
    c.restore();
    c.drawImage(this.art.brass, -292, -53);
    c.shadowColor = 'transparent';
    glow(c, 89, 215 + rest * 33, 73, '#fff6bf65');
    c.restore();
  }
}
