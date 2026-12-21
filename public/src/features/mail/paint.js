import { colors, disc, gradient, sprite, text, tile } from './art.js';
import { layout } from './layout.js';
import { backdrop, water } from './harbor.js';
import { tentacle, knot, mix, ease } from './arms.js';
import { signingTime } from './run.js';

const clamp = n => Math.max(0, Math.min(n, 1));
const tau = Math.PI * 2;
const address = box => String.fromCharCode(65 + box);
const lerp = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

const lights = new Map();
function halo(ctx, x, y, r, color, alpha) {
  if (!lights.has(color)) {
    lights.set(color, tile(128, 128, c => {
      disc(c, 64, 64, 64, gradient(c.createRadialGradient(64, 64, 0, 64, 64, 64), [
        [0, color], [.51, color + 'ab'], [1, color + '00'],
      ]));
    }));
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  sprite(ctx, lights.get(color), x, y, r * 2);
  ctx.restore();
}

function pin(ctx, x, y, r, symbol, state) {
  disc(ctx, x, y + 1.5, r + 1, '#002c43c9');
  disc(ctx, x, y, r, gradient(ctx.createLinearGradient(x, y - r, x, y + r), [
    [0, '#fffcc7'], [.24, '#fdb74b'], [.64, '#bb6525'], [.84, '#ffde71'], [1, '#86401a'],
  ]));
  disc(ctx, x, y, r * .84, state === 'stamped' ? '#087255' : state === 'hook' ? '#007489' : '#032d4c');
  if (state === 'stamped') {
    ctx.beginPath();
    ctx.moveTo(x - r * .48, y);
    ctx.lineTo(x - r * .09, y + r * .35);
    ctx.lineTo(x + r * .52, y - r * .39);
    ctx.strokeStyle = '#fffbd6';
    ctx.lineWidth = .21 * r;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else if (symbol === 'I') {
    ctx.fillStyle = '#fff9da';
    for (const sign of [-1, 1]) ctx.fillRect(x - r * .31, y + sign * r * .44 - r * .09, r * .62, r * .18);
    ctx.fillRect(x - r * .1, y - r * .47, r * .2, r * .94);
  } else text(ctx, symbol, x, y + r * .075, r * 1.16);
}

function clasp(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.6);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect((side * .26 - .34) * size, -.19 * size, size * .68, size * .38, size * .2);
    for (const [width, color] of [[.19, '#432307'], [.132, '#ffc645'], [.04, '#fffacd']]) {
      ctx.lineWidth = size * width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function mailbox(ctx, art, s, game, index, event, age, hot, t) {
  const { x, y } = s.boxes[index];
  const d = index === 8 ? s.last : s.box;
  const arm = game.arms.find(a => a.box === index);
  const flash = event?.type === 'miss' && age < .39;
  const bump = Math.sin(clamp((age - .19) / .34) * Math.PI);
  const stamp = arm?.state === 'stamped' || (index === 8 && game.result === 'won' && age > .3);
  const pending = arm?.state === 'posted';
  ctx.save();
  ctx.translate(x + (flash ? Math.sin(age * 52) * d * .055 : 0), y - bump * d * .048);
  if (index === 8 || hot || flash) {
    halo(ctx, 0, 0, d * 1.08, flash ? '#ff3628' : '#fffaa7', .85);
    const scale = 1.045 + Math.sin(t * 5) * .025;
    ctx.scale(scale, scale);
  }
  if (game.signed !== null && index !== 8) ctx.globalAlpha = .65;
  sprite(ctx, art.boxes[index], 0, 0, d);
  if ((pending && !(event?.type === 'post' && age < .23)) || (event?.type === 'stamp' && age < .13)) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-.34 * d, -.5 * d, .68 * d, .305 * d);
    ctx.clip();
    sprite(ctx, art.mail[index], 0, -.214 * d, d * .55);
    ctx.restore();
  }
  const r = Math.max(9, d * .143);
  if (stamp) pin(ctx, d * .37, -.334 * d, r * 1.31, '', 'stamped');
  else if (!pending || game.signed !== null) pin(ctx, -d * .39, d * .35, r, address(index));
  if (hot) {
    ctx.strokeStyle = '#fffcc7';
    ctx.lineWidth = d * .023;
    ctx.beginPath();
    ctx.arc(0, d * .154, d * (.247 + Math.sin(t * 6) * .023), 0, tau);
    ctx.stroke();
  }
  ctx.restore();
}

function bubble(ctx, art, p, d, index, tilt, selected) {
  ctx.save();
  ctx.translate(p.x, p.y);
  halo(ctx, 0, 0, d * .71, colors[index], selected ? 1 : .53);
  ctx.rotate(tilt);
  if (selected) {
    ctx.beginPath();
    ctx.arc(0, 0, d * .508, 0, tau);
    ctx.strokeStyle = '#fff8ac';
    ctx.lineWidth = d * .048;
    ctx.stroke();
  }
  sprite(ctx, art.bubble, 0, 0, d);
  sprite(ctx, art.mail[index], 0, d * .02, d * .75);
  ctx.restore();
}

function stationery(s, age, still) {
  const w = Math.min(s.w * .66, s.face * 1.54);
  const h = w * .48;
  const x = s.cx + s.face * (s.tall ? .05 : .41);
  const y = s.cy + s.face * (s.tall ? .48 : .63);
  const progress = still ? 1 : clamp((age - .31) / 1.19);
  const penX = (progress - .5) * w * .56;
  const penY = h * (.25 + .035 * Math.sin(33 * progress));
  return { x, y, w, h, progress, penX, penY, tip: { x: x + w * .54, y: y + penY - w * .1 } };
}

function writing(ctx, art, pose, age, still) {
  const { x, y, w, h, progress, penX, penY } = pose;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.064);
  const size = still ? 1 : .14 + ease(clamp(age * 4)) * .86;
  ctx.scale(size, size);
  ctx.fillStyle = '#fff4cb';
  ctx.shadowColor = '#02162fa8';
  ctx.shadowBlur = 14;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#bd5b40';
  ctx.lineWidth = 2;
  ctx.setLineDash([w * .05, w * .043]);
  ctx.strokeRect(-w * .48, -h * .46, w * .96, h * .92);
  ctx.setLineDash([]);
  ctx.font = 'italic bold ' + w * .078 + 'px Georgia,serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#07375b';
  ctx.fillText('Letter of resignation', 0, -h * .18);
  ctx.font = 'italic ' + w * .088 + 'px Georgia,serif';
  ctx.fillText('I quit!', 0, h * .045);
  const signature = '— Arm No. 8';
  ctx.textAlign = 'left';
  ctx.fillText(signature.slice(0, Math.ceil(signature.length * progress)), -w * .26, h * .31);
  ctx.translate(penX, penY);
  ctx.rotate(.84);
  ctx.drawImage(art.quill, 0, -w * .33, w * .2, w * .33);
  ctx.restore();
}

function tideSignal(ctx, s, age, still) {
  const d = Math.max(13, Math.min(s.w * .042, s.box * .222));
  const y = s.tall ? s.cy - .42 * s.face : s.sea + Math.max(d * 2.55, s.box * .59);
  ctx.save();
  ctx.translate(s.cx, y);
  ctx.globalAlpha = still ? 1 : clamp((2.45 - age) * 2.7);
  const dx = still ? 0 : Math.sin(age * 8) * d * .16;
  ctx.fillStyle = '#083251f5';
  ctx.strokeStyle = '#ffe490';
  ctx.lineWidth = d * .08;
  ctx.beginPath();
  ctx.roundRect(-d * 5.5, -d * .95, d * 11, d * 1.9, d * .83);
  ctx.fill();
  ctx.stroke();
  text(ctx, 'Tide reversed!', 0, d * .07, d, '#ffe17d');
  ctx.strokeStyle = '#ffe490';
  ctx.lineWidth = d * .15;
  for (const i of [-5, -4.46, 4.25, 4.79]) {
    const x = d * i - dx;
    ctx.beginPath();
    ctx.moveTo(x + d * .28, -d * .32);
    ctx.lineTo(x, 0);
    ctx.lineTo(x + d * .28, d * .32);
    ctx.stroke();
  }
  ctx.restore();
}

function splashes(ctx, art, s, marks, now) {
  for (const mark of marks) {
    const age = now - mark.at;
    if (age < .18 || age > .93) continue;
    const p = (age - .18) / .75;
    const { x, y } = s.boxes[mark.box];
    const size = mark.box === 8 ? s.last : s.box;
    ctx.globalAlpha = 1 - p;
    for (let j = 0; j < 11; j++) {
      const a = .95 + j * 2.4;
      const u = x + Math.cos(a) * size * (.36 + .54 * p);
      const v = y - size * .22 + Math.sin(a) * size * .48 * p - size * p ** 2 * .6;
      if (j % 2) sprite(ctx, art.bubble, u, v, size * (.12 + (j % 3) * .05));
      else disc(ctx, u, v, 1 + size * .031 * (1 - p), '#fffccd');
    }
    ctx.globalAlpha = 1;
  }
}

export function painter(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let s;
  let background;
  let marks = [];
  let ratio;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const density = Math.min(devicePixelRatio, 2, 2160 / Math.max(w, h));
    if (s?.w === w && s.h === h && ratio === density) return s;
    s = layout(w, h);
    ratio = density;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.scale(ratio, ratio);
    background = backdrop(s, art, ratio);
    return s;
  };

  function draw(game, selected, drag, leave, still) {
    const { arms, boxes, cx, cy, bubble: d, face: f } = s;
    const now = game.time + leave;
    const t = still ? 0 : now;
    const final = game.signed !== null;
    const page = game.signing ? stationery(s, now - game.signed, still) : null;
    const pulse = game.note ? clamp(1 - (now - game.lastBeat) * 2) : 0;
    const win = game.result === 'won';
    marks = marks.filter(e => now - e.at < 1.3);
    water(ctx, s, art, background, game, t, still && game.result ? 2 : leave, still);
    const focus = drag?.id ?? selected;
    const match = focus !== null ? game.letter(focus) : null;
    for (let i = 0; i < (final ? 9 : 8); i++) {
      if (s.tall && final && (i === 1 || i === 2)) continue;
      const mark = marks.findLast(e => e.box === i);
      if (i === 8 && !s.tall) {
        const { x, y } = boxes[8];
        ctx.fillStyle = '#af681f';
        ctx.fillRect(x - 2, s.sea, 4, y - s.sea);
      }
      mailbox(ctx, art, s, game, i, mark, mark ? now - mark.at : 10, match === i, t);
    }

    const mail = [];
    const links = [];
    const bob = Math.sin(t * 2) * f * .023;
    const shift = !s.tall && final ? f * .24 * (still ? 1 : ease(clamp((now - game.signed) * 2.5))) : 0;
    for (let id = 0; id < 8; id++) {
      const arm = game.arms[id];
      const home = arms[id];
      const mark = marks.findLast(e => e.id === id && e.box !== undefined);
      const age = mark ? now - mark.at : 2;
      const sign = home.x < cx ? -1 : 1;
      const here = {
        x: home.x + d * .028 * Math.sin(t * 1.8 + id),
        y: home.y + d * .04 * Math.cos(t * 2.2 + id * 1.9),
      };
      const held = game.letter(id);
      let cargo = held;
      let size = d * (held === 8 ? 1.1 : 1);
      let p = here;
      let reach = 0;
      const waving = win && id === 7 && leave >= .45;
      const moving = drag?.id === id;
      const hook = arm.partner;
      const release = marks.findLast(e => (e.type === 'release' || e.type === 'unhook') &&
        (e.id === id || e.other === id) && now - e.at < .32);
      if (hook !== null) {
        const other = Math.min(id, hook);
        const link = marks.findLast(e => e.type === 'hook' && e.id === other);
        const join = knot(s, other, Math.max(id, hook));
        const move = still || !link ? 1 : ease(clamp((now - link.at) / .26));
        p = lerp(here, join, move);
        if (id === other) links.push({ ...join, move });
      } else if (waving) {
        const wave = { x: cx + f * .78, y: cy - f * .56 + f * .09 * Math.sin(t * 9) };
        p = lerp(boxes[8], wave, still ? 1 : ease(clamp((leave - .45) * 3.2)));
      } else if (id === 7 && page) {
        p = page.tip;
      } else if (moving) {
        p = drag;
        reach = .6;
      } else if (!still && release && (!mark || mark.at <= release.at)) {
        const { id: a, other: b } = release;
        const join = knot(s, Math.min(a, b), Math.max(a, b));
        reach = 1 - ease(clamp((now - release.at) / .32));
        p = lerp(here, join, reach);
      } else if (mark && age < .82 && mark.type !== 'stamp') {
        const box = boxes[mark.box];
        const dest = { x: box.x, y: box.y - s.box * .22 };
        const out = ease(clamp(age / .26));
        const back = ease(clamp((age - .32) / .5));
        reach = out - back;
        const from = mark.from ? { x: mark.from.x * s.w, y: mark.from.y * s.h } : here;
        p = lerp(lerp(from, dest, out), here, back);
        if (mark.type === 'post') {
          cargo = mark.box;
          size *= 1 - ease(clamp((age - .15) * 6));
        } else if (mark.type === 'remove') {
          size *= ease(clamp((age - .22) * 5));
        } else if (mark.type === 'echo' && arm.memory === arm.box) {
          cargo = null;
        }
        if (still) { p = here; size = d; cargo = held; }
      }
      const grip = !moving && hook === null ? 1 - reach : 0;
      const end = { x: p.x - sign * d * .085 * grip, y: p.y + d * (.28 * grip + .035) };
      tentacle(ctx, art, s, id, end, t, grip, reach, waving);
      if (cargo !== null && size > 1) {
        mail.push({ id, p: hook !== null || release && !mark ? here : p, size, cargo });
      } else if (held !== null && mark?.type === 'echo') {
        mail.push({ id, p: here, size: d, cargo: held });
      }
    }

    const surprise = marks.some(e => ['miss', 'remove', 'turn'].includes(e.type) && now - e.at < .9);
    const smile = win || (!still && ((t + 2) % 4.57 < .13 || marks.some(e => e.type === 'stamp' && now - e.at < .44)));
    const face = surprise || game.result === 'lost' ? art.worry : smile ? art.wink : art.head;
    ctx.save();
    ctx.translate(cx, cy + bob + shift);
    ctx.rotate(Math.sin(t * 1.37) * .043 + (focus !== null ? Math.sign(arms[focus].x - cx) * .075 : 0));
    disc(ctx, 0, f * .12 - shift * .42, f * .346, '#d63c14');
    sprite(ctx, face, 0, -.29 * f, f * (1 + .018 * pulse));
    ctx.save();
    ctx.translate(-.12 * f, .392 * f);
    ctx.rotate(.117);
    sprite(ctx, art.bag, 0, 0, f * .52);
    ctx.restore();
    ctx.restore();
    for (const link of links) {
      halo(ctx, link.x, link.y, d * .43, '#ffca35', .8 * link.move);
      clasp(ctx, link.x, link.y, d * .37 * link.move);
    }
    for (const { id, p, size, cargo } of mail) {
      if (id === drag?.id) continue;
      bubble(ctx, art, p, size, cargo, .1 * Math.sin(t * 1.59 + id * 3), focus === id);
    }
    for (const [id, arm] of game.arms.entries()) {
      const { x, y } = arms[id];
      const linked = arm.partner !== null;
      const loaded = game.letter(id) !== null;
      if (linked || focus === id || arm.state === 'posted' && game.turn !== null) {
        halo(ctx, x, y, d * .48, linked ? '#32fafa' : '#fff167', .69);
      }
      const r = loaded ? Math.max(9, d * .146) : Math.max(16, d * .25);
      const px = x + (loaded ? Math.sign(x - cx) * d * .31 : 0);
      const py = y + (loaded ? d * .31 : 0);
      pin(ctx, px, py, r, id + 1, linked ? 'hook' : '');
      if (linked) clasp(ctx, x, py - r, d * .29);
      if (!loaded && arm.state === 'stamped' && !linked) pin(ctx, x + r * .81, y + r * .62, r * .47, '', 'stamped');
    }
    if (game.turn !== null && now - game.turn < 2.45) tideSignal(ctx, s, now - game.turn, still);
    if (page) writing(ctx, art, page, now - game.signed, still);
    if (final && !game.signing && !game.result) {
      const { x, y } = arms[7];
      const p = clamp((now - game.signed - signingTime) * 3);
      if (p > 0) text(ctx, 'Resignation', x, y - d * .59, Math.max(12, d * .186), '#ffed8a');
    }
    if (!still) splashes(ctx, art, s, marks.filter(e => ['post', 'remove', 'stamp'].includes(e.type)), now);
    if (drag && match !== null) bubble(ctx, art, drag, d * 1.08, match, -.09, true);
    if (win && leave > .74) text(ctx, 'Bye!', cx + f * .79, cy - f * .75, Math.max(16, f * .18), '#fff0af');
  }

  return {
    draw, resize,
    clear() { marks = []; },
    event(e, at, drag) {
      const mark = { ...e, at };
      if (drag && (e.type === 'post' || e.type === 'miss')) {
        mark.from = { x: drag.x / s.w, y: drag.y / s.h };
      }
      if (e.type === 'hook') mark.id = Math.min(e.id, e.other);
      marks.push(mark);
    },
  };
}
