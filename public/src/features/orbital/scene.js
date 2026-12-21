import { clamp, mix, smooth, elevation, TERMINUS } from './crossing.js';
import { bots, glow, panel, sparks, train } from './machinery.js';

export async function loadArt() {
  const keys = ['engine', 'coach', 'bot', 'wheel', 'terminal', 'vapor', 'beam', 'space', 'frost', 'ember'];
  const art = {};
  await Promise.all(keys.map(async key => {
    const image = new Image();
    image.src = new URL('./art/' + key + '.webp', import.meta.url);
    await image.decode();
    art[key] = image;
  }));
  return art;
}

const turn = 2 * Math.PI;

function disc(c, x, y, radius) {
  c.beginPath();
  c.arc(x, y, radius, 0, turn);
}

function moon(c, image, x, y, r, angle, warm) {
  const color = warm ? '255,149,70' : '99,174,255';
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const rim = c.createRadialGradient(0, 0, r * .96, 0, 0, r * 1.31);
  rim.addColorStop(0, 'rgba(' + color + ',.62)');
  rim.addColorStop(.19, 'rgba(' + color + ',.15)');
  rim.addColorStop(1, 'rgba(' + color + ',0)');
  c.fillStyle = rim;
  c.fillRect(-r * 1.32, -r * 1.32, r * 2.64, r * 2.64);
  disc(c, 0, 0, r);
  c.clip();
  c.drawImage(image, -r, -r, 2 * r, 2 * r);
  const shadow = c.createLinearGradient((warm ? -1 : 1) * r * .5, -r, 0, .73 * r);
  shadow.addColorStop(0, '#08132500');
  shadow.addColorStop(.46, '#030c204d');
  shadow.addColorStop(1, '#020a19ef');
  c.fillStyle = shadow;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.strokeStyle = '#ffebceab';
  c.lineWidth = r * .012;
  c.beginPath();
  c.arc(0, 0, r, warm ? -2.73 : -1.7, warm ? -1.45 : -.51);
  c.stroke();
  c.restore();
}

function cosmos(c, art, run, w, h, reduce) {
  const { frost, ember } = run.moons;
  const t = reduce ? 0 : run.time;
  const travel = run.progress;
  const small = w < h;
  const width = Math.max(w, h * 1.8) * 1.09;
  const height = width * .559;
  c.drawImage(art.space, (w - width) * (.46 + travel * .08), (h - height) * .72, width, height);
  c.fillStyle = '#e5f5ff';
  for (let i = 1; i < 144; i++) {
    const x = ((i * .11573 + 1 - travel * (.15 + i % 3 * .21)) % 1) * w;
    const y = (i * i * .64139 % 1) * h;
    c.globalAlpha = .56 + .39 * Math.cos(i * 3.4 + t * 1.8);
    c.fillRect(x, y, 1 + i % 3 * .4, 1 + i % 3 * .4);
  }
  c.globalAlpha = 1;
  const unit = small ? w : Math.min(w * .75, h * 1.4);
  const departure = 1 - smooth(travel * 2);
  const arrival = smooth((travel - .48) * 1.92);
  const r1 = (.149 + departure * .195 + frost.x * .013) * unit;
  const r2 = (.143 + arrival * .24 + ember.x * .019) * unit;
  const x1 = (.1 + .107 * frost.x - .09 * departure) * w;
  const x2 = (.877 + .065 * ember.x - .07 * arrival) * w;
  const y1 = (.415 + .136 * frost.y + departure * .26) * h;
  const y2 = ((small ? .327 : .353) + .115 * ember.y + .31 * arrival) * h;
  moon(c, art.frost, x1, y1, r1, Math.sin(t * .15) * .31, false);
  moon(c, art.ember, x2, y2, r2, -.16 * Math.cos(t * .24), true);
  const flare = .56 + .21 * Math.cos(t * .35);
  glow(c, x2 - .71 * r2, y2 - .7 * r2, r2 * .72, '255,155,81', flare);
  glow(c, x2 - .71 * r2, y2 - .7 * r2, r2 * .19, '255,225,160', flare);
  return [x2 - r2 * .8, y2 - r2 * .54];
}

function station(c, art, bed, end, destination, u, run) {
  const approach = smooth((run.position - TERMINUS + 3.6) / 2.6);
  const [sx, sy] = bed(TERMINUS);
  const x = mix(destination[0], sx, approach);
  const y = mix(destination[1], sy, approach);
  const size = u * (.42 + approach * 1.62);
  const [dx,dy] = bed(end);
  if (x > dx) {
    c.save();
    c.strokeStyle = '#ffdba888';
    c.lineWidth = 1.5;
    c.setLineDash([3, 7]);
    c.beginPath();
    c.moveTo(dx, dy);
    c.bezierCurveTo(dx + (x - dx) * .4, dy - u * .16, x - (x - dx) * .34, y - u * .2, x, y);
    c.stroke();
    c.restore();
  }
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  glow(c, .18, -.17, .5, '255,165,63', .3);
  c.drawImage(art.terminal, -.22, -.463, 1, .478);
  c.fillStyle = '#3c3534';
  c.fillRect(-.22, 0, 1, .057);
  c.fillStyle = '#ffc36e';
  c.fillRect(-.22, 0, 1, .006);
  for (let j = 0; j < 19; j++) {
    c.fillStyle = j % 2 ? '#17202c' : '#b08256';
    c.fillRect(-.204 + .052 * j, .018, .029, .016);
  }
  glow(c, .28, -.367, .15, '255,188,99', .7);
  c.restore();
}

function locator(c, x, y, radius, aligned) {
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, radius * 1.8, aligned ? '50,255,190' : '255,144,31', .65);
  c.strokeStyle = aligned ? '#81ffcb' : '#ffdb9c';
  c.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.beginPath();
    c.arc(0, 0, radius, -.59, .59);
    c.stroke();
  }
  c.restore();
}

// One panel leaves the rear of the consist. Its leading hinge goes to the far
// socket while the trailing end swings against the moving alignment guide.
function recycling(c, art, bed, u, run, reduce) {
  const { end, phase, age, welds, time } = run;
  const stamped = time - run.lastWeld;
  const flying = phase === 'flight';
  const active = phase === 'aim';
  const lifting = phase === 'lift';
  const returning = phase === 'return';
  const broken = phase === 'broken';
  const { error, aligned } = run.fit;
  const first = welds + (returning || phase === 'brake' || phase === 'docked' ? 0 : 1);
  const snap = run.reason ? 0 : (run.offset || 0) * (1 - smooth(stamped / .15));
  for (let j = first; j < end; j++) {
    const at = p => {
      const [x, y] = bed(j + p);
      return [x, y + (j === end - 1 ? snap * u * .48 * (1 - p) : 0)];
    };
    panel(c, at, u, time);
  }
  if (phase === 'brake' || phase === 'docked') {
    const v = smooth(stamped / 1.3);
    bots(c, art, p => {
      const [x,y] = bed(end - 1 + p);
      return [x + u * v * .74, y - v * u * .46];
    }, u, time, 0, reduce);
  } else {
    const lift = clamp(age / run.liftDuration);
    const progress = lifting ? smooth((lift - .2) / .64) : returning ? 1 - smooth((age - .06) / .44) : 1;
    const arc = Math.sin(Math.PI * progress);
    const deflection = (active || lifting ? error : run.offset ?? .7) * .48 * u;
    // Hoist vertically before moving forward so the carried rail clears the cab.
    const rise = lifting ? smooth((lift - .04) / .29) * (1 - smooth((lift - .68) / .32)) : 0;
    const at = p => {
      const [fromX, fromY] = bed(welds + p);
      const [toX, toY] = bed(end - (returning ? 1 : 0) + p);
      const angle = returning ? 0 : deflection * (1 - p) * (lifting ? smooth((lift - .74) / .26) : 1);
      const shift = returning ? u * .67 * arc : -u * .87 * rise;
      const release = flying ? smooth(age / 1.2) * u : 0;
      return [mix(fromX, toX, progress), mix(fromY, toY, progress) + shift + angle + release * (.4 + p)];
    };
    if (!returning) panel(c, at, u, time);
    bots(c, art, at, u, time, returning ? -arc : arc, reduce);
    if (active) {
      const [x,y] = bed(end);
      const [ax,ay] = at(0);
      c.save();
      c.strokeStyle = aligned ? '#6fffd0' : '#ffcb77';
      c.setLineDash([4, 5]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(ax, ay);
      c.stroke();
      c.restore();
      locator(c, x, y, Math.max(12, .084 * u), aligned);
      glow(c, ax, ay, u * .13, aligned ? '47,255,173' : '255,156,44');
    }
    if (lifting && !reduce) {
      sparks(c, ...bed(welds + .89), u * .57, age * 1.45);
      sparks(c, ...bed(welds + .11), u * .41, age * 1.45);
    }
    if (broken) glow(c, ...at(0), u * .24, '255,37,18');
  }
  if (stamped < .75 && !reduce) {
    const joint = run.reason ? end : end - 1;
    sparks(c, ...bed(joint), u, stamped);
    sparks(c, ...bed(joint + .94), u * .74, stamped - .04);
  }
}

export function paint(c, art, run, w, h, reduce) {
  const destination = cosmos(c, art, run, w, h, reduce);
  const portrait = h > w;
  const flight = run.phase === 'flight' ? smooth(run.age / 1.65) : 0;
  const arrival = smooth((run.position - TERMINUS + 1.3) / 1.3);
  const unit = Math.min(w * (portrait ? .214 : .183), h * .399);
  const stretch = unit * run.moons.stretch;
  const front = w * (.49 + .036 * arrival);
  const level = h * (portrait ? .52 : .55) - h * (.055 * arrival + .084 * flight);
  const tilt = portrait ? -.42 : -.058;
  const base = elevation(run.moons, run.position);
  const bed = x => {
    const dx = (x - run.position) * stretch;
    const dy = (elevation(run.moons, x) - base) * unit * .43;
    return [front + dx * Math.cos(tilt) - dy * Math.sin(tilt), level + dx * Math.sin(tilt) + dy * Math.cos(tilt)];
  };
  c.save();
  const recoil = !reduce ? clamp(1 - (run.time - run.lastWeld) / .2) : 0;
  c.translate(0, recoil * Math.sin(run.time * 91) * 2.7);
  station(c, art, bed, run.end, destination, unit, run);
  recycling(c, art, bed, unit, run, reduce);
  train(c, art, bed, run, unit, reduce);
  if (!reduce && run.phase === 'flight') sparks(c, ...bed(run.end), unit * 1.48, run.age);
  c.restore();
}

export function lobby(c, w, h, time) {
  const portrait = h >= w;
  const width = portrait ? h * .60 / .558 : w / h <= 1.6 ? 1.11 * w : Math.max(w, h / .558);
  const x = w * (portrait ? 1 : .7) + width * (.64 - (portrait ? 1 : .7));
  const y = h * .5 - width * .094;
  c.clearRect(0, 0, w, h);
  glow(c, x, y, .069 * width, '255,166,70', .26 + .09 * Math.sin(time * 3));
  for (let i = 0; i < 24; i++) {
    const ox = w * (i * .391 % 1);
    const oy = h * (i * i * .718 % 1);
    if (portrait || ox < w * .49) glow(c, ox, oy, 4, '180,220,255', .3 + .27 * Math.sin(i + time * .9));
  }
  sparks(c, x - width * .092, y + width * .28, width * .16, time % 2.7);
}
