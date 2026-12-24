const ink = '#281a36';
const steel = '5d4459 f89eba ffe9d3 fffff3 babaca 898399 393451 251f3c 67496b c5bccf eafefa 61c7da 404560';
const gold = '834336 fba251 ffffcb ffd666 c9732f 7b3634 d57935 fff2a4';
const cherry = '731431 fa4d79 ff9384 f7394b db2440 ba2340 911737 620c2d 4f1136 9c5f7b';

function tint(g, colors) {
  colors.split(' ').forEach((s, i, list) => g.addColorStop(i / (list.length - 1), '#' + s));
  return g;
}

function ramp(c, x, y, u, v, colors) {
  return tint(c.createLinearGradient(x, y, u, v), colors);
}

function shine(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
  box(c, x-r, y-r, 2*r, 2*r, r, g);
}

function paint(c, shape, fill, edge, width = 1) {
  const p = typeof shape === 'string' ? new Path2D(shape) : shape;
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(p); }
}

function box(c, x, y, w, h, r, ...finish) {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  paint(c, p, ...finish);
}

// Bake only rigid parts; all motion is continuous, in pin-local coordinates.
function part(x, y, w, h, draw, scale = 2) {
  let sheet;
  return c => {
    if (!sheet) {
      sheet = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w * scale, h * scale)
        : Object.assign(document.createElement('canvas'), {width: w * scale, height: h * scale});
      const g = sheet.getContext('2d');
      g.setTransform(scale, 0, 0, scale, -x*scale, -y*scale);
      g.lineJoin = g.lineCap = 'round';
      draw(g);
    }
    c.drawImage(sheet, x, y, w, h);
  };
}

function place(c, draw, x, y, angle = 0, sx = 1, sy = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle); c.scale(sx, sy);
  draw(c);
  c.restore();
}

function rivet(c, x, y, r) {
  box(c, x-r, y-r*.82, 2*r, 2*r, r, '#160f24ba');
  box(c, x-r, y-r, 2*r, 2*r, r, ramp(c, x, y-r, x+1, y+r, steel), ink, r*.12);
  const head = r > 6 ? gold : 'fffbd7 d7ccd5 79788d 4e3c52 9eb1c8';
  box(c, x-r*.7, y-r*.7, r*1.4, r*1.4, r, ramp(c, x, y-r*.7, x+1, y+r*.8, head), ink, r*.14);
  box(c, x-r*.31, y-r*.15, r*.62, r*.28, .4, ink);
  shine(c, x-r*.33, y-r*.41, r*.48, '#fffcdc');
}

export const drawRail = part(-300, 0, 1800, 30, c => {
  const bar = (y, h, colors) => box(c, -300, y, 1800, h, 0, ramp(c, 0, y, 0, y+h, colors));
  bar(0, 30, '30203b 20172e 150f24 45304b 180f26');
  bar(1, 8, '6d6281 fcf0d2 d7c2b6 615470 4c425e 180f26');
  for (let x = -300; x < 1500; x += 8) box(c, x, 10, 5, 5, 1, '#504359');
  bar(13, 15, '392c46 fff8d6 d7c6c3 9b90a1 77728c 3b314e 19142d 1a142d cdcadb');
  const tinting = 'ff759960 ff98842f fffff213 180f241a fff4d530 ffb6652b e7cdff0a 180f241a 52e9eb57';
  box(c, -300, 0, 1800, 30, 0, ramp(c, 10, 0, 1190, 210, tinting));
  for (let i = 0; i < 550; i++) {
    c.fillStyle = i%2 ? '#fff4d93d' : '#250f342d';
    c.fillRect((i*193)%1800-300, 15+(i*17%70)/7, 9+i%62, .34);
  }
  for (let x = -240; x < 1500; x += 168) rivet(c, x, 20, 3);
}, 1.5);

const carriage = part(-60, 0, 120, 43, c => {
  box(c, -56, -2, 112, 32, 9, '#19082277');
  box(c, -25, 19, 50, 15, 6, ramp(c, -25, 0, 25, 0, steel), ink, 2);
  box(c, -17, 31, 27, 7, 3, ramp(c, -17, 0, 10, 0, gold), ink, 1.5);
  box(c, -49, -5, 98, 31, 7, ramp(c, 0, 0, 0, 26, steel), ink, 2);
  for (const s of [-1, 1]) rivet(c, s*39, 13, 7.7);
  paint(c, 'M-35 -4H35L31 24Q30 30 24 30H-24Q-30 30-31 24Z', ramp(c, -33, 0, 33, 0, steel), ink, 1.5);
  box(c, -29, -6, 58, 31, 5, ramp(c, -29, 0, 29, 0, cherry), '#ffe8b7', 1.2);
  box(c, -28, 3, 56, 2, 1, '#ffecb5');
  box(c, -28, 0, 56, 25, 4, ramp(c, 0, 8, 0, 26, '470e1e00 410e2400 370821aa'));
  for (let x = -17; x < 19; x += 7) {
    box(c, x-2, 9, 4, 11, 2, '#ffb78c');
    box(c, x-2, 8, 4, 11, 2, '#40172d');
  }
  shine(c, -17, 3, 10, '#fff6cc85');
  shine(c, 36, 22, 16, '#75e8fe45');
});

const lead = part(-25, -310, 34, 270, c => {
  box(c, -2.5, -310, 5, 269, 0, ramp(c, -2.5, 0, 2.5, 0, steel), ink);
  const rubber = ramp(c, -17, 0, -6, 0, 'b66180 69415b 33263a 5e455f 8f7e92 414263');
  for (let y = -46; y > -314; y -= 11) {
    const turn = `M-17 ${y-11}c0 4 11 2 11 6`;
    paint(c, turn + `S-17 ${y-4} -17 ${y}`, null, '#180f29', 4.4);
    paint(c, turn, null, rubber, 2.8);
    paint(c, `M-16.9 ${y-11}q1 1 4 1.8`, null, '#ffc6b3', .9);
  }
});

const housing = part(-31, -54, 62, 68, c => {
  const shell = 'M-24 -22Q-24 -41 0 -41T24 -22V-10Q24 -5 0 -5T-24 -10Z';
  box(c, -17, -49, 23, 13, 4, ramp(c, -17, 0, 6, 0, steel), ink, 1.6);
  box(c, -14, -44, 28, 9, 3, ramp(c, -14, 0, 14, 0, gold), ink);
  box(c, -14, -11, 28, 19, 5, ramp(c, -14, 0, 14, 0, steel), ink, 2);
  paint(c, shell, ramp(c, -24, 0, 24, 0, cherry), ink, 1.6);
  paint(c, shell, ramp(c, 0, -41, 0, -8, 'ffc490b1 f848291f 48082200 3208198c'));
  paint(c, 'M-21 -29Q-13 -45 13 -37Q-15 -37-17 -27Z', '#fff6cece');
  paint(c, 'M10 -38Q21 -34 22 -20L19 -26Q18 -34 10 -38', '#a9fcea9a');
  paint(c, 'M-24 -24Q0 -19 24 -24V-20Q0 -15 -24 -20Z', ramp(c, -24, 0, 24, 0, 'cd6c67 fffbd6 ffe097 c87165 b4cfca'));
  paint(c, 'M-25 -15Q0 -10 25 -15V-8Q0 -2 -25 -8Z', ramp(c, -25, 0, 25, 0, steel), ink);
  paint(c, 'M-24 -14Q0 -9 24 -14', null, '#ffefc3', 1.5);
  box(c, -21, -1, 42, 11, 5, ramp(c, 0, -1, 0, 10, steel), ink, 1.6);
  rivet(c, 0, 0, 7.5);
  shine(c, -13, -36, 8, '#ffefa785');
  shine(c, 17, -12, 11, '#7bf4fe53');
});

function lamp(colors, bloom) {
  return part(-23, -46, 46, 46, c => {
    const heart = 'M0 -14C-21 -26 -5 -36 0 -28C5 -36 21 -26 0 -14Z';
    paint(c, heart, ink, '#44101f', 6);
    paint(c, heart, ink, ramp(c, 0, -32, 0, -13, gold), 4.2);
    paint(c, heart, ramp(c, 0, -31, 0, -14, colors), '#431127', 1.5);
    shine(c, 0, -22, 18, bloom);
    paint(c, 'M-8 -25Q-7 -31 -2 -28Q-6 -28 -8 -25', '#ffffec');
    shine(c, -5, -28, 3.5, '#fffce9');
  });
}

const lamps = {
  idle: lamp('fff0fb f5cfe7 985484 591e4a ffd8bd', '#ff94a522'),
  catch: lamp('ffdd3a fffecd fffba1 ff8d1a ffef72', '#ffd12797'),
  held: lamp('96ffe3 f0ffde 89fff0 03bfa4 43ffde', '#36ffde9c'),
  slip: lamp('ff8d69 fff7bb ff564a ff001a f7545b', '#ff3a218d'),
};

function grip(c) {
  box(c, -6.5, -13, 13, 7, 2, ramp(c, -6, 0, 6, 0, gold), ink);
  box(c, -6.5, -9, 13, 18, 4, ramp(c, -7, 0, 7, 0, '171029 433452 1a132b 55455f 1b182e'), '#140d23', 1.5);
  for (const y of [-5, -1, 3]) box(c, -5, y, 7, 1.8, 1, '#110d23');
  paint(c, 'M4 5V-4Q4 -7 1 -7', null, '#c1abc6', 1);
}

const rear = part(-27, -5, 37, 119, c => {
  const web = 'M6 -1A96.5 96.5 0 0 0 3 106L-7 109A108 108 0 0 1-6 -2Z';
  const sweep = c.createRadialGradient(87, 52, 96, 87, 52, 108);
  paint(c, web, tint(sweep, 'e2d0cb 463c59 d5f2ee 9c98b1 483951 2d203e 392540 955376 342243'), ink, 2);
  paint(c, web, ramp(c, 0, 10, 0, 109, '1b102de5 765a8b33 25173a42 2a173b65 f6c98c66 241031b3'));
});
const rearGrip = part(-10, -15, 20, 26, grip);

const link = part(-8, -8, 50, 17, c => {
  box(c, -4, -5, 42, 11, 5, ramp(c, 0, -5, 0, 6, steel), ink, 1.6);
  box(c, 8, -2, 17, 4, 2, '#37263f', '#ffd594');
  rivet(c, 0, 0, 5.8);
});

const piston = part(-2, -4, 37, 8, c => {
  box(c, 0, -2.4, 34, 4.8, 2, ramp(c, 0, -2.4, 0, 2.4, steel), ink, 1.1);
  box(c, 0, -3.2, 17, 6.4, 1.4, ramp(c, 0, -3, 0, 3, gold), ink, 1.1);
});
const collar = part(-5, -5, 10, 10, c => rivet(c, 0, 0, 4));

const span = Math.hypot(32, 11), reach = 120;
function blade(rim, tilt) {
  return part(-12, -10, 56, 144, c => {
    // The two gradient circles follow the non-concentric arcs of the tapered claw.
    const body = 'M-4 5A62.65 62.65 0 0 1-4 115L2 123A75 75 0 0 0 4 -7Z';
    const sweep = c.createRadialGradient(-34, 60, 62.65, -34.4, 57.42, 75);
    const metal = '503151 fff9da ffc89b 4c3a58 1d152e 29253c 594869 a798b3 fffff0 ffffee ';
    paint(c, body, tint(sweep, metal + rim), ink, 1.7);
    const lights = '170725ee 5e38432a fff8dbb5 ffeeb346 fffee400 271c4825 22133235 40315a21 ffcdb421 ffdfa87a 27163cc6';
    paint(c, body, ramp(c, 8, -3, 8+tilt, 121, lights));
    paint(c, 'M3 -6A74 74 0 0 1 25 102', null, '#fffde6bd', .9);
    paint(c, 'M6 5A69 69 0 0 1 33 76Q42 32 6 5', '#fffcea9a');
    rivet(c, 0, 0, 8.4);
    place(c, grip, 0, reach, .97);
  });
}

const left = blade('ffdcdc ff8dad e15c90 be4c77 fff2e1 fd8fb3 5d354f', 22);
const right = blade('d6ffff 70efe2 33b3be 3b94a8 f6ffef 70efeb 3f4171', -15);
const glint = part(-12, -10, 24, 20, c => {
  shine(c, 0, 0, 10, '#fff6d7cc');
  paint(c, 'M-10 0Q-.7 -.6 0 -5Q.7 -.6 10 0Q.7 .6 0 5Q-.7 .6 -10 0', '#ffffed');
});

function fingers(c, open) {
  // Solve around (16, 4) so the right pad travels from (48, 135) to (106, 78).
  const dx = 32 + 58 * open, dy = 131 - 57 * open;
  const d = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx) - Math.acos((d*d + span*span - reach*reach) / (2*d*span));
  const ex = span * Math.cos(a), ey = span * Math.sin(a);
  const bend = Math.atan2(ex-dx, dy-ey);
  for (const side of [-1, 1]) {
    c.save();
    c.transform(side, 0, 0, 1, side * 16, 4);
    place(c, piston, 6, -15, Math.atan2(ey+15, ex-6), Math.hypot(ey+15, ex-6) / 34);
    place(c, collar, 6, -15);
    place(c, link, 0, 0, a);
    c.translate(ex, ey); c.rotate(bend);
    (side < 0 ? left : right)(c);
    const angle = -.58 + side*.18 - bend;
    c.globalAlpha *= .5 + .35 * side * (2*open - 1);
    place(c, glint, -34 + 71*Math.cos(angle), 58 + 71*Math.sin(angle), -bend);
    c.restore();
  }
}

export function drawClaw(c, x, y, open, light, front) {
  c.save();
  c.translate(x, y);
  if (front) {
    fingers(c, open);
  } else {
    c.save();
    const slot = new Path2D();
    slot.rect(-25, 25-y, 34, y);
    c.clip(slot);
    for (let offset = 0; offset < y - 66; offset += 264) place(c, lead, 0, -offset);
    c.restore();
    place(c, carriage, 0, -y);
    const depth = 1 - open * .52;
    place(c, rear, 0, 0, 0, 1 + open * .18, depth);
    place(c, rearGrip, -2, 107 * depth, -.43 - .4 * open, 1, 1 - .14 * open);
    housing(c);
    (lamps[light] || lamps.idle)(c);
  }
  c.restore();
}
