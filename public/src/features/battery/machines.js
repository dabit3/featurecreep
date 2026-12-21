import { bodyHeight, clamp, rigs, socket, TRUSS } from './yard.js';

const TAU = 2 * Math.PI;
const eyes = {
  devin: [[.675, .201], [.867, .21]],
  loader: [[.698, .15]],
  crawler: [[.881, .287]],
  shield: [[.862, .21]],
};

export function glow(c, x, y, radius, tint, height = radius) {
  c.save();
  c.translate(x, y);
  c.scale(radius, height);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, tint);
  light.addColorStop(1, tint.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// Sprite coordinates are fractions of the full standing pose.
function piece(c, image, left, top, right, bottom, x, y, width, height) {
  c.drawImage(image, left * image.width, top * image.height,
    (right - left) * image.width, (bottom - top) * image.height, x, y, width, height);
}

function optics(c, bot, powered, t) {
  if (!powered || bot.power < .2) return;
  const radius = bot.kind === 'devin' ? .034 : .024;
  for (const [x, y] of eyes[bot.kind]) {
    glow(c, x, y, radius * 3.8, '#00fff9af');
    c.fillStyle = bot.power < .79 && Math.sin(t * 55) < 0 ? '#139e9e' : '#adffff';
    c.beginPath();
    c.ellipse(x, y, radius, radius * 1.15, 0, 0, TAU);
    c.fill();
  }
}

function walker(c, image, bot, powered, t) {
  const devin = bot.kind === 'devin';
  const fold = 1 - bot.power;
  const knee = devin ? .751 : .79;
  const split = devin ? .564 : .52;
  const beat = Math.sin(bot.stride * (devin ? 8 : 5));
  const motion = clamp(Math.abs(bot.vx) / 2, 0, 1) * bot.power;
  const rise = Math.abs(beat) * motion * .019;
  for (const side of [-1, 1]) {
    const left = side < 0 ? 0 : split;
    const right = side < 0 ? split : 1;
    const lift = bot.grounded ? Math.max(0, beat * side) * .092 * motion : .06 * (1 + side) * bot.power;
    const swing = Math.cos(bot.stride * (devin ? 8 : 5)) * motion * .067 * side;
    piece(c, image, left, knee, right, 1, left + swing, knee - rise - .016,
      right - left, 1 - knee + rise + .016 - lift);
  }
  c.save();
  c.translate(0, -rise);
  if (devin) {
    piece(c, image, 0, .37, 1, knee, 0, .37, 1, knee - .36 + fold * .08);
    c.translate(.531, .375);
    c.rotate(fold * .17 + clamp(bot.vy * -.008, -.08, .08) + beat * motion * .026);
    c.translate(-.531, -.375);
    piece(c, image, 0, 0, 1, .375, 0, 0, 1, .38 + fold * .063);
  } else {
    c.translate(.5, knee);
    c.rotate(fold * .055 + beat * motion * .018);
    c.translate(-.5, -knee);
    piece(c, image, 0, 0, 1, knee, 0, 0, 1, knee + fold * .04);
  }
  optics(c, bot, powered, t);
  c.restore();
}

function loader(c, image, bot, powered, t) {
  const sink = (1 - bot.power) * .13;
  piece(c, image, 0, .666, 1, 1, 0, .666 - sink, 1, .334 + sink);
  for (const x of [.139, .52]) {
    c.save();
    c.translate(x, .832 - sink / 2);
    c.scale(1, 1 + 3 * sink);
    c.beginPath();
    c.arc(0, 0, .104, 0, TAU);
    c.clip();
    c.rotate(bot.stride * 3.7);
    c.drawImage(image, -x, -.832, 1, 1);
    c.restore();
  }
  piece(c, image, 0, .208, 1, .67, 0, .208 - sink / 2, 1, .47 - sink / 2);
  piece(c, image, 0, 0, 1, .21, 0, 0, 1, .21 + sink * .24);
  optics(c, bot, powered, t);
}

function crawler(c, image, bot, powered, t) {
  const drop = bot.bridge * .32;
  piece(c, image, 0, 0, .693, .47, 0, drop, .693, .47 - drop);
  piece(c, image, .69, 0, 1, .47, .69, 0, .31, .47);
  piece(c, image, 0, .465, 1, 1, 0, .465, 1, .535);
  optics(c, bot, powered, t);
  if (powered) {
    c.fillStyle = '#c4ba9c5c';
    for (let i = 0; i < 20; i++) c.fillRect(.13 + (i + bot.stride * 8 % 1) * .03, .955, .014, .019);
  }
}

const draw = { devin: walker, shield: walker, loader, crawler };

export function machine(c, art, yard, bot, t) {
  const { width } = rigs[bot.kind];
  const h = bodyHeight(bot);
  const powered = bot === yard.actor;
  const image = art[bot.kind];
  c.save();
  c.translate(bot.x, -bot.y);
  if (bot.grounded) {
    glow(c, .12, 0, width * .8, '#020309db', .18);
    c.save();
    c.globalAlpha = .24;
    c.beginPath();
    c.rect(-width / 2, 0, width, .305);
    c.clip();
    c.scale(bot.facing, -1);
    c.drawImage(image, -width / 2, -h * .68, width, h * .68);
    c.restore();
  }
  if (bot.bridge > 0) {
    const span = bot.bridge * TRUSS;
    c.save();
    c.beginPath();
    c.rect(0, -h - .04, span, .52);
    c.clip();
    c.drawImage(art.span, span - TRUSS, -h - .03, TRUSS, .51);
    glow(c, span - .056, -h + .04, .19, '#64ffeb');
    c.restore();
  }
  if (bot === yard.shield && yard.covered) {
    c.drawImage(art.span, -1.09, -h, 2.18, .19);
    glow(c, 0, -h + .1, 1.18, '#f45d1f9c', .17);
  }
  c.scale(width * bot.facing, h);
  c.translate(-.5, -1);
  draw[bot.kind](c, image, bot, powered, t);
  c.restore();

  const slot = socket(bot);
  if (!powered) {
    c.strokeStyle = '#dec594';
    c.lineWidth = .02;
    c.fillStyle = '#0d191b';
    c.beginPath();
    c.arc(slot.x, -slot.y, .116, 0, TAU);
    c.fill();
    c.stroke();
  }
}

export function cell(c, pos, t, size, spin = 0) {
  c.save();
  c.translate(pos.x, -pos.y);
  const pulse = .9 + .1 * Math.sin(t * 5.2);
  c.scale(size, size);
  c.rotate(spin);
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, pulse * .97, '#00ded354');
  glow(c, 0, 0, .4, '#02ffedb3');
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#091b1d';
  c.fillRect(-.115, -.21, .23, .42);
  const gradient = c.createLinearGradient(-.09, 0, .09, 0);
  gradient.addColorStop(0, '#069093');
  gradient.addColorStop(.24, '#2af8ff');
  gradient.addColorStop(.5, '#efffff');
  gradient.addColorStop(1, '#04dbe1');
  c.fillStyle = gradient;
  c.fillRect(-.094, -.142, .188, .284);
  for (const side of [-1, 1]) {
    c.fillStyle = '#ffb129';
    c.fillRect(-.116, side * .174 - .023, .232, .046);
    c.fillStyle = '#fff4b0';
    c.fillRect(-.085, side * .17 - .018, .055, .031);
  }
  glow(c, 0, 0, pulse * .3, '#3bffff75', .49);
  c.restore();
}
