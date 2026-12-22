import { clamp, refract } from './crossing.js';

const tau = Math.PI * 2;
const { sin, cos } = Math;
const phase = n => n - Math.floor(n);
const mix = (a, b, t) => a + (b - a) * t;

export async function loadArt() {
  const art = {};
  await Promise.all(['boat', 'sail', 'leaf', 'daisy', 'thorn', 'reef', 'bell', 'shelf', 'lens', 'butterfly', 'butterfly-body']
    .map(async name => {
      const image = new Image();
      image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
      await image.decode();
      art[name] = image;
    }));
  return art;
}

function glow(ctx, x, y, radius, color, flat = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, flat);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

function glint(ctx, x, y, r) {
  glow(ctx, x, y, r * 1.55, '#ffec92d6');
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fffada';
  ctx.beginPath();
  ctx.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(r * .026, -r * .025, r, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function ring(ctx, x, y, r, ratio, color, stroke, start = 0, end = tau) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * ratio, 0, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.stroke();
}

function ground(ctx, x, y, width, t, image) {
  glow(ctx, x - width * .11, y + width * .03, width * .77, '#00241ef2', .29);
  ctx.save();
  ctx.globalAlpha *= .16;
  ctx.translate(x, y);
  ctx.scale(1, -.31);
  ctx.drawImage(image, -width / 2, -width * .69, width, width * .7);
  ctx.restore();
  ring(ctx, x, y, width * .48, .16, '#caffffae', width * .008, .24, 2.88);
  ring(ctx, x, y, width * (.53 + .026 * sin(t * 4)), .2, '#c0fffc70', width * .007, .04, 2.6);
}

function upright(ctx, art, object, x, y, width) {
  const image = art[object];
  const h = width * image.height / image.width;
  ctx.drawImage(image, x - width / 2, y - h * .95, width, h);
}

function eddy(ctx, x, y, w, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, w * .71);
  glow(ctx, 0, 0, .67, '#063044');
  glow(ctx, 0, 0, .48, '#00364c');
  ctx.lineCap = 'round';
  ctx.rotate(t * -2);
  for (let arm = 0; arm < 5; arm++) {
    ctx.rotate(tau / 5);
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = i * .17, r = .06 + i * .016;
      ctx.lineTo(r * cos(a), r * sin(a));
    }
    ctx.strokeStyle = '#004963';
    ctx.lineWidth = .05;
    ctx.stroke();
    ctx.lineWidth = .025;
    ctx.strokeStyle = arm % 2 ? '#b9f9ff' : '#69dbf6';
    ctx.stroke();
  }
  ctx.restore();
}

// Contacts on both sides of the same curved reef are projected into the lens
// and onto the water. Leave the lit opening on the safe side.
function islands(game, channel) {
  const lip = game.opening(channel);
  return [
    { x: channel.at + .034, y: -.81 * channel.side, kind: channel.shore },
    { x: channel.at, y: (lip - .32) * channel.side, kind: channel.reef },
  ];
}

function lens(ctx, art, game, x, y, r, angle, t) {
  glow(ctx, x - .31 * r, y + r * .79, r * 1.21, '#002b2fe6', .38);
  glow(ctx, x - .19 * r, y + r * .88, r * 1.12, '#7affffdd', .28);
  ring(ctx, x - .07 * r, y + r * .78, r * .9, .23, '#dbffff9c', r * .012, .24, 2.94);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.drawImage(art.lens, -1, -1, 2, 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, .88, 0, tau);
  ctx.clip();
  const map = (d, side) => {
    const p = refract(game, d, side);
    return { x: p.x * cos(angle) - p.y * sin(angle), y: p.y * cos(angle) + p.x * sin(angle), size: p.size };
  };
  const miniature = (d, side, name, w) => {
    const p = map(d, side);
    ctx.save();
    ctx.translate(p.x, p.y - p.size * w * (name === 'whirl' ? 0 : .3));
    ctx.rotate(Math.PI);
    ctx.scale(p.size, p.size);
    ring(ctx, 0, 0, w * .55, .21, '#cbffff9e', .012);
    if (name === 'whirl') eddy(ctx, 0, 0, w, t);
    else upright(ctx, art, name, 0, 0, w);
    ctx.restore();
  };

  for (const gate of game.course.channels.slice(game.passed)) {
    if (gate.at > game.horizon + .06) break;
    for (const item of islands(game, gate)) miniature(item.x, item.y, item.kind, game.index ? .39 : .49);
    const gap = map(gate.at, gate.side * (.5 + game.opening(gate) * .5));
    if (gate === game.channel) glow(ctx, gap.x, gap.y, .22, '#ffae00fa');
    glint(ctx, gap.x, gap.y, gate === game.channel ? .128 : .068);
  }
  if (game.horizon > .96) miniature(1, game.course.flower, 'daisy', .52);
  const pilot = map(game.distance, game.across);
  glow(ctx, pilot.x, pilot.y, .14, '#fff69e');
  ring(ctx, pilot.x, pilot.y, .06, 1, '#ffeaa7', .018);
  ctx.fillStyle = '#e03b1a';
  ctx.beginPath();
  ctx.arc(pilot.x, pilot.y, .052, 0, tau);
  ctx.fill();
  ctx.restore();

  const shine = ctx.createLinearGradient(-.4, -.85, .08, .5);
  shine.addColorStop(0, '#d8ffff6b');
  shine.addColorStop(.39, '#c8ffff00');
  shine.addColorStop(1, '#00194b11');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(0, 0, .96, 0, tau);
  ctx.fill();
  ring(ctx, 0, 0, .94, 1, '#ffffffbf', .014, 3.54, 5.26);
  glint(ctx, .57, -.751, .1 + .042 * sin(3 * t));
  glint(ctx, -.626, .718, .083);
  ctx.restore();
}

function skiff(ctx, art, p, width, game, t, still) {
  const wind = Math.max(0, 1 - (game.time - game.lastGust) * 1.35);
  const bump = Math.max(0, 1 - (game.time - game.hit) * 2.6);
  ground(ctx, p.x, p.y, width * .92, t, art.boat);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(width / 700, width / 700);
  if (!still) {
    ctx.translate(0, sin(3.6 * t) * 6 - wind * 6);
    ctx.rotate(sin(t * 2) * .026 + game.roll * .12 - wind * .13 + bump * .32);
  }
  ctx.translate(-329, -585);
  ctx.drawImage(art.boat, 0, 0);
  // Bow the petal between the mast ties; neither end of the sail moves.
  const billow = still ? 0 : wind * 28 + 4 * sin(t * 6);
  for (let sy = 72; sy < 360; sy += 9) {
    const dx = sin((sy - 72) * Math.PI / 288) * billow;
    ctx.drawImage(art.sail, 420, sy, 250, 9, 420, sy, 250 + dx, 9.5);
  }
  ctx.restore();
  ring(ctx, p.x - width * .09, p.y, width * .335, .13, '#f6ffffcb', width * .011, .23, 2.7);
}

function monarch(ctx, art, p, width, t, game, still) {
  const beat = game.time - game.lastGust;
  const flap = still ? .92 : .765 + .23 * cos(beat < .6 ? beat * 36 : t * 5.8);
  const facing = .43 + (still ? 0 : .14 * sin(t * 1.65));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(facing);
  ctx.scale(width / 700, width / 700);
  glow(ctx, 0, 0, 434, game.onBeat ? '#fff49be6' : '#fff4ad70');
  ctx.save();
  ctx.scale(flap, .94);
  ctx.drawImage(art.butterfly, -350, -244);
  ctx.restore();
  ctx.drawImage(art['butterfly-body'], -94, -166);
  ctx.restore();
}

// Each pollen grain follows the same curved air stream through the sail.
function breeze(ctx, butterfly, boat, w, game, t, still) {
  const wind = Math.max(0, 1 - (game.time - game.lastGust) / .97);
  const power = still ? 0 : wind;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const sweep = (u) => {
      const bend = sin(u * Math.PI) * w * (.34 + .13 * i);
      const x = mix(butterfly.x, boat.x + w * .28, u) + bend * .43;
      const y = mix(butterfly.y, boat.y - w * .49, u) - bend + w * (.08 * i - .067 * sin(7 * u + 2 * t));
      return { x, y };
    };
    if (wind || i === 0) {
      ctx.beginPath();
      for (let s = 0; s <= 36; s++) {
        const p = sweep(s / 36);
        ctx.lineTo(p.x, p.y);
      }
      ctx.lineWidth = w * (.005 + wind * .014);
      ctx.strokeStyle = 'rgba(255,254,200,' + (.18 + wind * .72) + ')';
      ctx.stroke();
    }
    for (let n = 0; n < 8 + power * 18; n++) {
      const u = phase(.451 * n + t * .33 + i * .27 + power * -.8);
      const { x, y } = sweep(u);
      const r = w * (.003 + .008 * phase(n * .34) + .006 * power);
      ctx.fillStyle = n % 3 ? '#ffe976' : '#fffde3';
      ctx.beginPath();
      ctx.arc(x + w * .071 * sin(n * 2), y + w * .049 * cos(n * 3), r, 0, tau);
      ctx.fill();
    }
  }
  ctx.restore();
}

export class Meadow {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.art = art;
    art.leaf.className = 'dew-leaf';
    art.leaf.alt = '';
    canvas.before(art.leaf);
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2300000 / (width * height)));
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    this.width = width;
    this.height = height;
    this.vertical = height > width * 1.1;
    this.length = this.vertical ? Math.min(height, width * 1.94) : Math.min(width * .986, height * 2.2);
    this.breadth = this.vertical ? Math.min(width * .95, this.length * .74) : Math.min(height * .76, this.length * .51);
    this.cx = width * (this.vertical ? .51 : .53);
    this.cy = height * (this.vertical ? .49 : .536);
    Object.assign(this.art.leaf.style, {
      width: this.length + 'px', height: this.breadth + 'px',
      left: this.cx - this.length / 2 + 'px',
      top: this.canvas.offsetTop + this.cy - this.breadth / 2 + 'px',
    });
  }

  draw(game, elapsed, still, finishTime = 0) {
    const { ctx, art, ratio, width, height, vertical, length: L, breadth: B, cx, cy } = this;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const t = still ? 0 : elapsed;
    const angle = (vertical ? -1.47 : -.098) + (still ? 0 : .057 * game.pitch + .036 * game.roll);
    const scale = still ? 1 : 1 - .105 * Math.abs(game.roll);
    const span = B * scale;
    // Leave the large leaf on its own layer between changes in tilt.
    const transform = 'rotate(' + angle.toFixed(4) + 'rad) scaleY(' + scale.toFixed(4) + ')';
    if (transform !== this.transform) {
      this.transform = transform;
      art.leaf.style.transform = transform;
    }
    const place = (x, y) => ({
      x: cx + (x - .5) * L * cos(angle) - y * span * sin(angle),
      y: cy + (x - .5) * L * sin(angle) + y * span * cos(angle),
    });
    const water = (d, side) => place(.36 + d * .416, (vertical ? 0 : .049) + side * (.255 - .085 * d ** 3));
    const unit = vertical ? L * 1.09 : L;
    const boat = water(game.distance, game.across);
    const daisy = water(1.09, game.course.flower);
    const w = unit * (vertical ? .14 : .145);
    const butterfly = vertical
      ? place(.193 + .18 * game.distance + .014 * sin(t * 1.4), .366 + .018 * cos(t * 2.2))
      : place(.225 + .096 * game.distance + .014 * sin(t * 1.4), -.476 + .02 * cos(t * 2.2));

    for (let i = 0; i < 48; i++) {
      const p = place(.245 + phase(.618 * i - t * .014) * .524, sin(i * 2.32) * .205);
      const a = sin(2 * t + 3.42 * i);
      if (a > .15) {
        ctx.globalAlpha = a * .87;
        ring(ctx, p.x, p.y, unit * (.008 + .009 * phase(i * .23)), .42, '#c5ffff91', unit * .0012, .8, 2.5);
        if (i % 6 === 0) glint(ctx, p.x, p.y, unit * .005);
      }
    }
    ctx.globalAlpha = 1;
    ground(ctx, daisy.x, daisy.y, w, t, art.daisy);
    glow(ctx, daisy.x, daisy.y - w * .6, w * .89, '#fff89d99');
    upright(ctx, art, 'daisy', daisy.x, daisy.y, w * 1.04);
    glint(ctx, daisy.x + w * .145, daisy.y - w * .66, w * (.031 + .014 * sin(3 * t)));

    game.course.channels.forEach((channel, i) => {
      const seen = i < game.seen;
      const past = i < game.passed;
      const size = unit * (game.index === 2 ? .079 : .09);
      if (!seen) {
        const p = water(channel.at, 0);
        ring(ctx, p.x, p.y, size * .47, .33, '#ddfffb8a', size * .015);
        ring(ctx, p.x, p.y, size * (.52 + .05 * sin(2 * t)), .36, '#ddfffb55', size * .012);
        return;
      }
      for (const item of islands(game, channel)) {
        const p = water(item.x, item.y);
        ctx.globalAlpha = past ? .62 : 1;
        if (item.kind === 'whirl') eddy(ctx, p.x, p.y, size, t);
        else {
          ground(ctx, p.x, p.y, size, t, art[item.kind]);
          upright(ctx, art, item.kind, p.x, p.y, size);
        }
        ctx.globalAlpha = 1;
      }
      if (i === game.passed) {
        const lip = game.opening(channel);
        const p = water(channel.at, (.5 + lip * .5) * channel.side);
        glow(ctx, p.x, p.y, size * .56, '#ffb327dd', .74);
        ring(ctx, p.x, p.y, size * .33, .62, '#ffe998de', unit * .0018);
        for (let k = 0; k < 5; k++) {
          const u = phase(t * .32 + k / 5);
          const dot = water(channel.at + (u - .5) * .19, (.51 + lip * .5 + .055 * sin(u * tau)) * channel.side);
          glint(ctx, dot.x, dot.y, size * (.027 + .067 * sin(u * Math.PI)));
        }
      }
    });

    const drop = place(.045 + .124 * game.dew, (vertical ? 0 : -.018) + .024 * game.roll);
    const fall = game.result === 'lost' ? Math.min(1, finishTime * 1.63) : 0;
    if (fall < 1) {
      const r = unit * (vertical ? .102 : .098) * (.83 + .17 * game.dew);
      lens(ctx, art, game, drop.x, Math.min(height - r, drop.y) + height * fall ** 2 * .54, r * (1 - .65 * fall), angle, t);
    }
    breeze(ctx, butterfly, boat, w, game, t, still);
    const burst = Math.max(0, 1 - (game.time - game.lastGust));
    if (!still) {
      for (let k = 0; k < 22; k++) {
        const f = phase(k * .713 + t * (.3 + .02 * burst));
        const p = water(game.distance - .31 * f, game.across + sin(k * 21) * (.11 + f * .29));
        ctx.globalAlpha = (1 - f) * (.5 + burst * .5);
        ring(ctx, p.x, p.y, w * (.014 + f * .06), .47, '#f1ffff', unit * .0014);
        if (k % 4 === 0) {
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, w * .034, w * .012, k + t, 0, tau);
          ctx.fillStyle = k % 3 ? '#ffe7c5' : '#ff9c8e';
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    skiff(ctx, art, boat, w * (1 - .17 * game.distance), game, t, still);
    monarch(ctx, art, butterfly, w, t, game, still);
    const sinceHit = game.time - game.hit;
    const sincePass = game.time - game.cleared;
    const splash = !still && Math.min(sinceHit, sincePass, game.result === 'won' ? finishTime : 10);
    if (!still && splash < .85) {
      for (let k = 0; k < 26; k++) {
        const x = boat.x + w * sin(k * 23) * splash;
        const y = boat.y - w * (splash * 3 * phase(k * .36) - splash ** 2 * 2);
        glint(ctx, x, y, w * .041 * (1 - splash / .85));
      }
    }
  }
}
