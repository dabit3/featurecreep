import { drawFox, loadFox } from './fox.js';
import { drawHound, loadHound } from './hound.js';
import { clamp, drawKeys, ease, keyboard, wash } from './keybed.js';
import { lastKey, octave } from './score.js';

async function image(name) {
  const img = new Image();
  img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  await img.decode();
  return img;
}

function backdrop(c, room, keys, w, h, portrait) {
  const { width, height } = room;
  // Stretch the empty rail separately so the moving keys meet the case at both lips.
  const band = (from, to, y, bottom) => {
    const crop = portrait ? 0 : .079;
    c.drawImage(room, width * crop, from * height, width * (1 - 2 * crop), (to - from) * height,
      0, y, w, bottom - y + 1);
  };
  if (portrait) {
    band(0, .493, 0, keys.top);
    band(.493, .518, keys.top, keys.bottom);
    band(.518, 1, keys.bottom, h);
  } else {
    band(0, .575, 0, keys.top);
    band(.575, .66, keys.top, keys.bottom);
    band(.66, 1, keys.bottom, h);
  }
  const light = c.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, '#1e0a05a3');
  light.addColorStop(.13, '#37150300');
  light.addColorStop(.7, '#39120000');
  light.addColorStop(1, '#170703a6');
  c.fillStyle = light;
  c.fillRect(0, 0, w, h);
  if (!portrait) wash(c, .25 * w, .83 * h, .34 * w, .24 * h, '#200b04c9');
}

function dust(c, w, h, t) {
  c.save();
  c.fillStyle = '#fff1b3';
  for (let i = 0; i < 72; i++) {
    c.globalAlpha = .48 + .37 * Math.sin(i * 3.17 + t * .85);
    const y = ((i * 31.5 + t * (1 + i % 3)) % 91) * .0082;
    const x = (i * 3.75 % 19) / 19 + .027 * Math.sin(t * .38 + i * .41);
    const s = (1 + i % 3) * Math.min(1.1, h / 980);
    c.beginPath();
    c.arc(x * w, y * h, s * .56, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function sleeper(c, art, w, h, t, since, awake, reduced, portrait) {
  const width = portrait ? Math.min(.66 * w, .434 * h) : Math.min(.33 * w, .558 * h);
  const x = w * (portrait ? .65 : .786);
  const y = h * (portrait ? .793 : .932);
  const twitch = Math.sin(clamp(since / .28) * Math.PI);
  const lift = !awake ? 0 : reduced ? 1 : 1 - (1 - clamp(since / .295)) ** 2;
  wash(c, x, y - width * .044, width * .65, width * .157, '#110502ec');
  wash(c, x - width * .19, y - width * .037, width * .4, width * .114, '#0d0603ff');
  wash(c, x + width * .32, y - width * .073, width * .32, width * .139, '#120502f9');
  drawHound(c, art, { x, y, width, t, twitch, awake: lift, reduced });
  if (awake) return;
  c.save();
  c.fillStyle = '#fff1c4';
  c.shadowColor = '#220a05';
  c.shadowBlur = 4;
  c.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const f = reduced ? (i + .5) / 3 : (i / 3 + t * .34) % 1;
    c.globalAlpha = Math.sin(Math.PI * f) ** .5;
    c.font = '600 ' + Math.max(14, width * (.038 + f * .045)) + 'px "EB Garamond",serif';
    const drift = .026 * Math.cos(f * 8);
    c.fillText('Z', x - width * (.47 + .074 * f + drift), y - width * (.113 + .182 * f));
  }
  c.restore();
}

function scale(c, w, h, portrait, position) {
  const start = w * (portrait ? .095 : .119);
  const y = h * (portrait ? .613 : .698);
  const span = w - 2 * start;
  const length = Math.max(0, position) * span / lastKey;
  const type = clamp(h * .019, 11, 18);
  c.save();
  c.fillStyle = '#190b05de';
  c.fillRect(start, y - 2, span, 4);
  c.fillStyle = '#af7843';
  c.fillRect(start, y, span, 1);
  c.fillStyle = '#ffdb8a';
  c.fillRect(start, y - .5, length, 2);
  for (let i = 2; i <= lastKey; i += octave) {
    c.fillRect(start + i * span / lastKey - 1, y - 3, 2, 6);
  }
  c.textBaseline = 'middle';
  c.shadowColor = '#150702';
  c.shadowBlur = 4;
  c.font = '500 ' + type + 'px "Fira Sans",sans-serif';
  c.textAlign = 'right';
  c.fillText('A0', start - type * .5, y);
  c.textAlign = 'left';
  c.fillText('C8', start + span + type * .5, y);
  c.translate(start + length, y);
  c.rotate(Math.PI / 4);
  c.fillStyle = '#fff0ba';
  c.fillRect(-4, -4, 8, 8);
  c.restore();
}

function vixen(c, art, k, game, motion, t, since, reduced, h) {
  const tail = motion?.move === 'tail';
  const landing = motion && motion.landed === null;
  const stride = landing && motion.duration ? clamp((t - motion.start) / motion.duration) : 1;
  const progress = ease(stride);
  const foot = !game ? Math.max(5.1, k.visible * .334)
    : landing && !tail ? game.foot + (motion.key - game.foot) * progress : game.foot;
  const unit = Math.min(k.u, h * (k.cover ? .086 : h <= 550 ? .07 : .078));
  const x = k.at(foot + .5, .635);
  const ground = k.top + k.length * .634;
  const jump = !tail && !reduced ? Math.sin(Math.PI * stride) : 0;
  const y = ground - jump * unit * (motion?.move === 'leap' ? .74 : .32);
  const startled = game?.state === 'awake' ? reduced ? 1 : ease(since / .15) : 0;
  const tap = !tail ? 0 : landing ? progress : 1 - ease((since - .066) / .27);
  const reach = (x - k.at(foot - 3.5, .635)) / unit;
  const pose = { x, y, unit, t, stride, tail: tap, reach, startled, reduced };
  wash(c, x - unit * 1.18, ground - unit * .085, unit * 3.45, unit * .52, '#391501a1');
  if (jump < .65) {
    wash(c, x - unit * .12, ground, unit * .56, unit * .146, '#240f04ed');
    wash(c, x - unit * 2, ground, unit * .59, unit * .146, '#240f04ed');
  }
  if (tap) wash(c, x - reach * unit, ground, unit * .54, unit * .29, '#ffb626e8');
  // A compressed glint of the white brush and copper fur in the ivory.
  c.save();
  c.translate(0, ground);
  c.scale(1, -.19);
  c.translate(0, -ground);
  c.globalAlpha = .124;
  drawFox(c, art, pose);
  c.restore();
  drawFox(c, art, pose);
  return foot;
}

export async function parlor(room, stage) {
  const c = stage.getContext('2d');
  const wall = room.getContext('2d', { alpha: false });
  if (!c || !wall) throw new Error('Canvas unavailable');
  const [wide, tall, fox, dog] = await Promise.all([
    image('salon'), image('upright'), loadFox(), loadHound(),
  ]);
  let w, h, portrait, k;

  function resize(cover) {
    w = stage.clientWidth;
    h = stage.clientHeight;
    portrait = w <= h;
    k = keyboard(w, h, portrait, cover);
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(3500000 / (w * h)));
    room.width = stage.width = Math.ceil(w * ratio);
    room.height = stage.height = Math.ceil(h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    wall.setTransform(ratio, 0, 0, ratio, 0, 0);
    backdrop(wall, portrait ? tall : wide, k, w, h, portrait);
  }

  function render(game, motion, t, hint, reduced) {
    if (!k || k.cover !== !game) resize(!game);
    const since = motion?.landed != null ? t - motion.landed : Infinity;
    const awake = game?.state === 'awake';
    if (game) k.first = k.camera(motion, game.foot, t, reduced);
    c.clearRect(0, 0, w, h);
    if (!reduced) dust(c, w, h, t);
    drawKeys(c, k, game, motion, t, hint, reduced);
    const foot = vixen(c, fox, k, game, motion, t, since, reduced, h);
    if (game) scale(c, w, h, portrait, foot);
    sleeper(c, dog, w, h, t, since, awake, reduced, portrait);
    if (awake && !reduced && since < .46) {
      c.fillStyle = 'rgba(206,42,6,' + (1 - since / .46) * .31 + ')';
      c.fillRect(0, 0, w, h);
    }
  }

  return {
    resize, render,
    keyAt(x, y) { return k.hit(x, y); },
  };
}
