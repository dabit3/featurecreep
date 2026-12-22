const clamp = x => Math.min(1, Math.max(0, x));
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const tau = 2 * Math.PI;
const rand = i => (Math.sin(i * 278.59 + 57.12) * 13724.72 % 1 + 1) % 1;

// In plate coordinates: tray and cake stand centers at the contact plane,
// vase lip and scale, atomizer nozzle, and the area of the oven glass.
const wide = {
  width: 1200, height: 509, morning: 'studio', reception: 'wedding',
  tray: [381, 324, 220, 166], stand: [447, 300, 267, 245],
  vase: [921, 284, 1], nozzle: [752, 283], pump: [674, 244, 30, 48], glass: [221, 141, 319, 208],
};
const tall = {
  width: 680, height: 680, morning: 'window', reception: 'vows',
  tray: [236, 469, 157, 128], stand: [260, 438, 228, 209],
  vase: [554, 440, .66], nozzle: [471, 460], pump: [411, 428, 22, 40], glass: [123, 329, 223, 161],
};
const stems = [
  [-46, -199, 85, 0], [40, -186, 81, 1], [-118, -152, 83, 3], [-30, -128, 76, 2],
  [107, -141, 87, 3], [40, -110, 79, 0], [-155, -80, 85, 1], [-88, -77, 75, 0],
  [149, -70, 86, 2], [80, -46, 83, 1], [-56, -28, 83, 2], [9, -47, 86, 0],
];

export async function loadArt() {
  const names = ['studio', 'window', 'wedding', 'vows', 'cakes', 'flowers', 'leaves'];
  const entries = await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    return [name, image];
  }));
  return Object.fromEntries(entries);
}

function wash(ctx, x, y, width, height, color, opacity = 1) {
  if (opacity <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, color);
  fade.addColorStop(1, color + '00');
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function glint(ctx, x, y, r) {
  if (r <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + .75 * r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - .75 * r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = '#fffce1';
  ctx.fill();
}

function cake(ctx, atlas, game, plate, dressed, heat) {
  const [x, y, width, height] = dressed ? plate.stand : plate.tray;
  const cellWidth = (dressed ? [600, 590, 438] : [600, 600, 524])[game.index];
  const cellHeight = (dressed ? [506, 578, 578] : [444, 570, 578])[game.index];
  const size = Math.min(width / cellWidth, height / cellHeight);
  const scaleX = size * (dressed ? 1 : .92 + game.rise * .08);
  const scaleY = size * (dressed ? 1 : .48 + game.rise * .52);
  const w = scaleX * cellWidth;
  ctx.save();
  ctx.translate(x, y);
  wash(ctx, -w * .06, -w * .026, w * .75, w * .073, '#200d03', .8);
  wash(ctx, 0, -w * .019, w * .52, w * .042, '#251506', .96);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(atlas, game.index * 640, dressed ? 600 : 0, 640, 600, -320, -590, 640, 600);
  ctx.restore();
  if (dressed) return;

  const [gx, gy, gw, gh] = plate.glass;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(gx, gy, gw, gh, 12);
  ctx.clip();
  ctx.translate(gx, gy);
  ctx.scale(gw, gh);
  ctx.fillStyle = '#161529';
  ctx.globalAlpha = .53 * (1 - heat);
  ctx.fillRect(0, 0, 1, 1);
  ctx.globalAlpha = 1;
  if (game.result === 'overbaked') wash(ctx, .51, .54, .62, .68, '#351301', .76);
  ctx.globalCompositeOperation = 'screen';
  wash(ctx, .94, .4, .78, .62, '#ff8227', heat * .36);
  wash(ctx, .06, .38, .48, .67, '#ff9900', heat * .28);
  const pane = ctx.createLinearGradient(0, .15, .93, .78);
  for (const [at, light] of [[0, 0], [.15, .07], [.16, 0], [.36, 0], [.361, .048],
    [.53, .023], [.531, 0], [.555, 0], [.556, .053], [.71, .032], [.711, 0], [.99, .03]]) {
    pane.addColorStop(at, 'rgba(255,245,201,' + light + ')');
  }
  ctx.fillStyle = pane;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
}

function sprigs(ctx, leaves, heads) {
  for (const { x, y, base, tilt } of heads) {
    const stem = ctx.createLinearGradient(base, 0, x, y);
    stem.addColorStop(0, '#23300a');
    stem.addColorStop(.6, '#485d1c');
    stem.addColorStop(1, '#8a9845');
    ctx.beginPath();
    ctx.moveTo(base, 0);
    ctx.bezierCurveTo(base, y * .52, x - tilt * 42, y * 1.05 + 30, x, y);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = stem;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ded27755';
    ctx.stroke();
  }
  heads.forEach(({ x, y, base }, i) => {
    ctx.save();
    ctx.translate(base, -2);
    ctx.rotate(Math.atan2(x - base, -y) + (rand(i + 1) - .5) * .55);
    ctx.scale(i % 2 ? 1 : -1, 1);
    const h = Math.hypot(x - base, y) * (.8 + rand(i + 7) * .23);
    ctx.drawImage(leaves, -h * .43, -h, h * .84, h);
    ctx.restore();
  });
}

function blossom(ctx, flowers, game, head, i, phase, after) {
  const { x, y, tilt, size } = head;
  const open = game.petal(i);
  const progress = open + Math.sin(open * Math.PI) * (rand(i + 21) - .5) * .45;
  const unfurl = ease((progress - .05) / .27) + ease((progress - .38) / .29) + ease((open - .935) / .065);
  const frame = Math.min(2, Math.floor(unfurl));
  const mix = unfurl - frame;
  const age = game.time - game.opened[i] + after;
  const chime = game.opened[i] !== null && phase && age < .4 ? Math.sin(age * Math.PI / .4) : 0;
  const diameter = size * (.62 + .28 * progress + .18 * ease((open - .925) / .075) + .06 * chime);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const variety = stems[i][3];
  const mirror = variety === 3 ? x < 0 : i % 3 === 0;
  ctx.scale((mirror ? -1 : 1) * diameter, diameter * (1 - .09 * open * rand(i)));
  wash(ctx, -.04, .18, .57, .42, '#170c03', .53);
  for (let layer = 0; layer <= 1; layer++) {
    if ((!layer && mix >= 1) || (layer && !mix)) continue;
    ctx.globalAlpha = layer ? mix : Math.min(1, 2 - mix * 2);
    ctx.drawImage(flowers, (frame + layer) * 256, (game.index + 3 * variety) * 256, 256, 256, -.5, -.5, 1, 1);
  }
  ctx.globalAlpha = 1;
  if (game.droop) wash(ctx, 0, .08, .48, .45, '#8c5021', game.droop * .62);
  if (game.dew > .45) {
    const sparkle = phase ? Math.max(0, Math.sin(phase * 2.5 + i * 4.8)) ** 22 : 0;
    const fresh = clamp(1 - (game.time - game.lastMist + after));
    glint(ctx, .18, -.12, .017 + .075 * sparkle + .028 * fresh);
    glint(ctx, -.2, .04, .016 + .04 * fresh);
  }
  if (chime) glint(ctx, .23, -.29, chime * .24);
  ctx.restore();
}

function bouquet(ctx, art, game, plate, phase, after) {
  const [cx, cy, scale] = plate.vase;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const damp = phase ? Math.max(0, 1 - (game.time - game.lastMist + after) * 1.35) : 0;
  const heads = stems.map(([dx, dy, size], i) => {
    const wave = phase ? Math.sin(i * 22 + phase * 1.36) * 1.2 + damp * 6 * Math.sin(phase * 18 + i) : 0;
    const side = Math.sign(dx);
    const fall = game.droop * (.76 + rand(i + 1) * .26);
    const x = dx * (.95 + .05 * game.bloom) + wave + side * fall * (21 - .14 * Math.abs(dx));
    const y = dy * (.91 + .09 * game.bloom) + fall * (23 - dy * .19) + wave * .4;
    const tilt = .0043 * dx + side * fall * 1.34 + (rand(i) - .5) * .45 + .009 * wave;
    return { x, y, size, tilt, base: dx * .39 };
  });
  wash(ctx, 0, -1, 103, 6, '#160c02', .7);
  sprigs(ctx, art.leaves, heads);
  heads.forEach((head, i) => blossom(ctx, art.flowers, game, head, i, phase, after));
  ctx.restore();
}

function vapor(ctx, plate, image, age, still) {
  if (age >= 1.05) return;
  if (!still && age < .35) {
    const [px, py, w, h] = plate.pump;
    const press = h * .4 * Math.sin(Math.PI * ease(age / .35) ** .6);
    const scale = image.width / plate.width;
    ctx.drawImage(image, px * scale, (py - 5) * scale, w * scale, 5 * scale, px, py, w, press + .5);
    ctx.drawImage(image, px * scale, py * scale, w * scale, (h - press) * scale, px, py + press, w, h - press);
  }
  const [x, y] = plate.nozzle;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(plate.vase[2], plate.vase[2]);
  ctx.rotate(plate === wide ? -.55 : -.72);
  ctx.globalAlpha = (1 - ease((age - .22) / .8)) * (still ? .34 : 1);
  const t = still ? .4 : age;
  const reach = 305 * (1 - Math.exp(-t * 5));
  wash(ctx, reach * .6, 0, reach * .67, 17 + reach * .3, '#e9ffff', .57);
  if (t < .35) wash(ctx, 47, 0, 57, 12, '#e8fcff', .53 * (1 - t / .35));
  for (let i = 1; i <= 210; i++) {
    const dt = t - rand(i) * .16;
    if (dt <= 0) continue;
    const length = (18 + 342 * rand(i + 6)) * (1 - Math.exp(-dt * 5.2));
    const radius = .32 + rand(i + 3) * 1.17;
    const drift = (rand(i + 27) - .5) * length * .88 + dt ** 2 * 114;
    ctx.fillStyle = i % 3 === 0 ? '#bceffcbd' : '#faffffd9';
    ctx.beginPath();
    ctx.ellipse(length, drift, radius * (1 + clamp(.3 - dt) * 9), radius, drift * .004, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

function sunlight(ctx, plate, day) {
  const { width, height } = plate;
  ctx.save();
  ctx.scale(width, height);
  ctx.fillStyle = '#ef842b';
  ctx.globalAlpha = day * .075;
  ctx.fillRect(-1, 0, 3, 1);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'screen';
  wash(ctx, .88 - day * .37, .04, .48, .74, '#ffda89', .13 + day * .12);
  ctx.restore();
}

function dust(ctx, { width, height }, phase) {
  if (!phase) return;
  for (let i = 0; i < 67; i++) {
    const x = (rand(i + 4) * width + phase * (3 + rand(i) * 2)) % width;
    const y = (rand(i + 10) * height + phase * (4 + rand(i + 3)) + 5 * Math.cos(phase * .78 + i)) % height;
    ctx.fillStyle = i % 4 ? '#ffffdf73' : '#ffefad99';
    ctx.beginPath();
    ctx.arc(x, y, (.4 + rand(i + 30) * .9) * (.73 + .27 * Math.sin(phase * 2.15 + i)), 0, tau);
    ctx.fill();
  }
}

function confetti(ctx, plate, elapsed) {
  if (elapsed > 7) return;
  for (let i = 0; i < 86; i++) {
    const t = elapsed - rand(i) * 2.6;
    if (t < 0) continue;
    ctx.save();
    ctx.translate(plate.width * rand(i + 2) + 42 * Math.sin(t * 3 + i), -10 + t * (172 + rand(i + 1) * 75));
    ctx.rotate(i * 8 + t * 2.1);
    ctx.scale(.32 + .68 * Math.abs(Math.sin(t * 4 + i)), 1);
    const petal = ctx.createLinearGradient(-8, -3, 8, 4);
    petal.addColorStop(0, i % 3 ? '#ffd5c8' : '#fff1aa');
    petal.addColorStop(1, i % 3 ? '#cf6260' : '#de9b3b');
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5 + rand(i + 5) * 6, 5, .2, 0, tau);
    ctx.fill();
    ctx.restore();
  }
}

export class Studio {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.back = document.createElement('canvas');
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio, 2.5, 2560 / width, 1650 / height);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    const aspect = width / height;
    const plate = this.plate = aspect < 1.89 ? tall : wide;
    const span = plate === wide ? Math.max(1004, Math.min(1200, 509 * aspect)) :
      Math.max(646, Math.min(680, 680 * aspect));
    const viewHeight = plate === wide ? Math.min(509, Math.max(438, span / aspect)) :
      Math.min(680, Math.max(394, span / aspect));
    const viewWidth = Math.max(span, viewHeight * aspect);
    const x = (plate.width - span) * (plate === wide ? .61 : .96) - (viewWidth - span) / 2;
    const y = (plate.height - viewHeight) * (plate === wide ? .53 : .77);
    this.view = { x, y, width: viewWidth, height: viewHeight };
    const sx = this.canvas.width / viewWidth, sy = this.canvas.height / viewHeight;
    this.ctx.setTransform(sx, 0, 0, sy, -x * sx, -y * sy);
    this.back.width = this.canvas.width;
    this.back.height = this.canvas.height;
    this.background = null;
  }

  onFlowers(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const { x, y, width, height } = this.view;
    const u = x + (clientX - rect.left) / rect.width * width;
    const v = y + (clientY - rect.top) / rect.height * height;
    const [cx, cy, k] = this.plate.vase;
    const [nx, ny] = this.plate.nozzle;
    return (Math.abs(u - cx) < 211 * k && v > cy - 260 * k && v < cy + 165 * k) ||
      (u > nx - 145 * k && u < nx + 22 * k && v > ny - 60 * k && v < ny + 221 * k);
  }

  backdrop(name, day) {
    const { x } = this.view;
    const { width: w, height: h } = this.plate;
    const image = this.art[name];
    // The light changes slowly; bake it into the back plate twice a second.
    const key = name + Math.floor(day * 48);
    if (this.background !== key) {
      this.background = key;
      const b = this.back.getContext('2d', { alpha: false });
      b.setTransform(this.ctx.getTransform());
      b.imageSmoothingQuality = 'high';
      b.drawImage(image, 0, 0, w, h);
      if (x < 0) {
        // Extend the out-of-focus ends of the worktop on ultrawide screens.
        const strip = image.width * .08, edge = w * .08;
        b.drawImage(image, 0, 0, strip, image.height, x, 0, edge - x, h);
        b.drawImage(image, image.width - strip, 0, strip, image.height, w - edge, 0, edge - x, h);
      }
      sunlight(b, this.plate, day);
    }
    this.ctx.save();
    this.ctx.resetTransform();
    this.ctx.drawImage(this.back, 0, 0);
    this.ctx.restore();
  }

  shimmer(phase, heat) {
    if (!phase || !heat) return;
    const { ctx, plate, back } = this;
    const [, y, w, h] = plate.glass;
    const { a: sx, d: sy, e: tx, f: ty } = ctx.getTransform();
    ctx.save();
    ctx.globalAlpha = heat * .82;
    const start = plate === tall ? 404 : 597;
    for (let i = 0; i < 48; i++) {
      const row = y + h * (i / 48 - .33);
      const offset = (Math.sin(phase * 6.5 + i * .58) + Math.sin(phase * 8.9 + i * .22)) * Math.sin(Math.PI * i / 48);
      ctx.drawImage(back, (start + offset) * sx + tx, row * sy + ty, w * .41 * sx, (h / 48 + .4) * sy,
        start, row, w * .41, h / 48 + .4);
    }
    ctx.restore();
  }

  draw(game, phase, celebration, still) {
    if (!this.plate) return;
    const { ctx, art, plate } = this;
    const won = game.result === 'win';
    const reveal = won && (still || celebration >= .53);
    const heat = clamp((game.temperature - 118) / 75);
    const [x, y, w, h] = plate.glass;
    this.backdrop(reveal ? plate.reception : plate.morning, game.time / game.order.duration);
    if (!reveal) {
      this.shimmer(phase, heat);
      wash(ctx, x + w * .5, y + h * .65, w * .56, h * .62, '#ff7b00', heat * (.58 + .03 * Math.sin(phase * 6)));
      wash(ctx, x + w * 1.14, y + h * .53, w * .4, h * .9, '#ffa545', heat * .16);
    }
    cake(ctx, art.cakes, game, plate, reveal, heat);
    bouquet(ctx, art, game, plate, phase, celebration);
    dust(ctx, plate, phase);
    if (!reveal) vapor(ctx, plate, art[plate.morning], game.time - game.lastMist + celebration, still);
    if (won && !still) {
      if (reveal) confetti(ctx, plate, celebration - .53);
      const glow = clamp(1 - Math.abs(.53 - celebration) * 2.8);
      if (glow > 0) {
        ctx.fillStyle = 'rgba(255,242,210,' + glow + ')';
        const { x, y, width, height } = this.view;
        ctx.fillRect(x, y, width, height);
      }
    }
  }
}
