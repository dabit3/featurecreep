// Hand-painted paper joints, in hundredths of a walker's standing height.
const walkers = [];
const gold = ["#fffbb1", "#ffda26", "#f59a0d", "#8a3f16"];
const red = ["#ffad76", "#ff4327", "#bc1327", "#620e2a"];
const teal = ["#b2ede3", "#259995", "#165964", "#172938"];
const blue = ["#9cd3fa", "#3c7cb0", "#244674", "#152338"];
const plum = ["#f2a4ac", "#a44c75", "#612e58", "#302339"];
const linen = ["#fffde5", "#f6dfb3", "#bd926b", "#695750"];
const leather = ["#e8a961", "#ab5830", "#71321e", "#361c26"];
const ink = ["#887567", "#3c3942", "#222636", "#101a28"];
const dark = ["#ad7145", "#50302a", "#271c23", "#121825"];
const silver = ["#fffad9", "#d7cdbd", "#908989", "#514d55"];
const copper = ["#ffc272", "#ad4b22", "#692826", "#321b24"];
const skin = ["#ffdfa0", "#efa061", "#c06444", "#703739"];
const rose = ["#fff1c8", "#ffbd88", "#dc775c", "#864140"];
const umber = ["#ffc887", "#be7049", "#914438", "#52272d"];
const leaf = ["#e6e395", "#8eb74c", "#35785b", "#15454a"];

// Coat, neckerchief, hair, complexion, luggage, build, extra hem length.
const cast = [
  [gold, red, dark, skin, leather, 1, 2],
  [teal, linen, silver, skin, leather, 1.12, 0],
  [plum, teal, copper, rose, gold, 1, 10],
  [blue, gold, dark, umber, leather, 1.04, 0],
  [teal, gold, dark, umber, red, .91, 1],
  [plum, linen, silver, rose, leather, .98, 12],
  [linen, blue, dark, skin, blue, .96, 0],
  [leather, teal, dark, skin, plum, 1, 7],
  [linen, red, dark, umber, gold, 1.12, 0],
  [blue, plum, copper, rose, teal, .94, 4],
];

function sheet(width, height) {
  return typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement("canvas"), { width, height });
}

// One shared fibre texture, fixed to the cloth as the joints turn.
let grainTile;
function grain() {
  if (grainTile) return grainTile;
  grainTile = sheet(64, 64);
  const tile = grainTile.getContext("2d");
  const pixels = tile.createImageData(64, 64);
  const rgba = pixels.data;
  let seed = 37;
  for (let i = 0; i < rgba.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    rgba[i] = rgba[i + 1] = rgba[i + 2] = seed > 0 ? 255 : 0;
    rgba[i + 3] = Math.abs(seed) / 82000000;
  }
  tile.putImageData(pixels, 0, 0);
  return grainTile;
}

function bake(id) {
  const [coat, collar, hair, face, bag, build, hem] = cast[id];
  const atlas = sheet(300, 224);
  const c = atlas.getContext("2d", { willReadFrequently: true });
  c.lineCap = c.lineJoin = "round";

  // Each cutout retains its pivot. The rightmost strip is a shaded copy
  // of the limbs for the far side of the body.
  function cut(x, y, w, h, ox, oy) {
    c.setTransform(2, 0, 0, 2, 2 * (x + ox), 2 * (y + oy));
    return function (ctx, left, top, angle = 0, length = 1, far = false) {
      ctx.save();
      const cos = Math.cos(angle), sin = Math.sin(angle);
      ctx.transform(cos, sin, -length * sin, length * cos, left, top);
      const s = this.scale;
      ctx.drawImage(this.image, s * (far ? x + 44 : x), s * y, s * w, s * h, -ox, -oy, w, h);
      ctx.restore();
    };
  }
  function shade(g, colors) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  const wash = (colors, x, y, u, v) => shade(c.createLinearGradient(x, y, u, v), colors);
  function oval(x, y, rx, ry, color, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(rx, ry);
    c.fillStyle = Array.isArray(color)
      ? shade(c.createRadialGradient(-.44, -.58, 0, -.16, -.27, 1.3), color) : color;
    c.beginPath();
    c.arc(0, 0, 1, 0, 2 * Math.PI);
    c.fill();
    c.restore();
  }
  function path(d, color, width = 0) {
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(new Path2D(d));
    } else {
      c.fillStyle = color;
      c.fill(new Path2D(d));
    }
  }
  function box(x, y, w, h, r, colors) {
    c.fillStyle = wash(colors, x, y, x + w, y + .48 * h);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }

  const head = cut(0, 0, 62, 44, 34, 34);
  const hat = [1, 3, 6, 7].includes(id);
  const bun = id === 2 || id === 5;
  const beard = id === 1 || id === 3;
  oval(-3, -16, 15, 15, hair);
  if (bun) oval(-18, id === 2 ? -18 : -25, 8, 8.8, hair);
  oval(3, -15, 14.8, 13.7, face);
  oval(8, -10, 6, 5, ["#ef6147a8", "#d5423900"]);
  if (beard) {
    oval(6, -5, 11, 8.8, hair, -.15);
    oval(12, -5, 6, 7, hair);
    if (id === 1) oval(8, -1.5, 9.5, 7.3, hair, .25);
  }
  oval(17, -11.6, 3.3, 2.65, face);
  path("M10.5 -6.8 Q13.5 -4 15.8 -7.3", "#512328", 1.15);
  if (beard) oval(12.2, -8.5, 5.4, 2.1, hair, -.2);
  oval(11.6, -14.6, 2.1, 2.65, "#271c23");
  oval(11, -15.6, .75, .8, "#fff9df");
  path("M8.6 -19 Q10.2 -20.4 13.6 -19.5", hair[2], 1.25);
  if (id === 5 || id === 3) {
    path("M-2 -15 L7 -14 M16 -14 L18 -14", "#633f35", 1);
    path("M7 -14 a4.7 4.7 0 1 0 9.4 0 a4.7 4.7 0 1 0 -9.4 0", id === 3 ? "#efb763" : "#463339", 1.2);
    path("M8 -16 Q9 -18 12 -18", linen[0], .8);
  }
  if (id === 0 || id === 9) {
    for (const [x, y] of [[5, -11], [8, -10], [6, -8.4]]) oval(x, y, .57, .5, "#9d4432");
  }
  oval(-5, -19, 12, 11, hair);
  if (id === 4 || id === 9) {
    for (let i = 0; i < 8; i++) {
      const a = i * .35;
      oval(-14 * Math.cos(a), -17 - 10 * Math.sin(a), 6.4, 5.9 + i % 2, hair);
    }
    if (id === 4) {
      oval(-16, -21, 3, 7, red, .38);
      oval(-22, -24, 8.6, 9.5, hair);
      oval(-26, -21, 5, 5, hair);
    } else {
      oval(6, -24, 10.3, 5.6, copper, .49);
      path("M-1 -28 Q6 -29 13 -22 M-2 -26 Q2 -27 6 -24", "#ffcf8c83", .85);
    }
  } else {
    oval(-3, -24, 13, 8, hair, -.27);
    oval(6, -26, 10.5, 6, hair, .13);
    oval(-6, -19, 9, 6, hair, -.62);
  }
  oval(-2.5, -12, 4, 4.3, face);
  oval(-2.6, -12, 1.8, 2.1, face[2]);
  if (bun || id === 7) oval(-2, -8.5, 1.45, 1.7, gold);
  if (bun) {
    path("M-16 -27 Q-13 -21 -18 -14", collar[1], 2);
    for (let i = 0; i < 5; i++) {
      oval(-15 + 3 * Math.cos(i * 1.257), -22 + 3 * Math.sin(i * 1.257), 2, 2, id === 2 ? linen : plum);
    }
    oval(-15, -22, 2, 2, gold);
    path("M-9 -24 Q-6 -28 3 -29 M-12 -22 Q-6 -26 2 -27", "#fff0be62", .75);
  }
  if (id === 8) {
    for (let i = 0; i < 4; i++) oval(-15 + 9 * i, -26 + i % 2, 8.6, 7.9, linen);
    path("M-17 -17 Q1 -17 17 -20 L17 -25 Q4 -22 -19 -24Z", wash(linen, -16, -24, 15, -11));
    path("M-15 -19 Q1 -18 15 -21", "#94623b72", .9);
  }
  if (id === 0) {
    path("M-17 -25 Q-14 -31 -5 -30 Q-8 -31 -9 -34 Q-2 -30 6 -33 Q18 -34 19 -24 Q14 -28 9 -23 Q3 -18 -9 -21Z", wash(dark, 0, -34, 4, -20));
    path("M-14 -26 Q-9 -30 -2 -29 M2 -30 Q11 -34 16 -28", "#feb96788", 1.1);
    oval(2, -21.5, 6, 3.1, dark, -.66);
  }
  if (hat) {
    const wool = id === 1 ? gold : id === 6 ? linen : id === 3 ? blue : teal;
    oval(-1, -24, 17.5, 9.8, wool);
    if (id === 6 || id === 3) {
      path("M-17 -23 Q-5 -19 15 -24 L16 -20 Q-3 -14 -17 -20Z", id === 6 ? leather[2] : ink[2]);
      oval(id === 6 ? 0 : 12, -21.5, id === 6 ? 25 : 11, 3.2, wool, -.08);
      if (id === 6) {
        path("M-15 -28 Q-3 -24 15 -28 M-13 -30 Q-4 -27 13 -30", "#8550265e", .65);
        path("M-23 -19 Q-3 -16 22 -23", "#fce4af", 1);
      }
    } else {
      path("M-17 -17 Q-3 -24 15 -21", wash(wool, -5, -24, 2, -15), 6);
      if (id === 7) {
        oval(-18, -15, 5, 5, wool);
        for (let x = -12; x < 15; x += 6) oval(x, -25 + 2 * Math.cos(x), 1.15, 1, linen);
      } else {
        for (let x = -17; x < 16; x += 2.5) {
          const y = -21 + .007 * (x - 7) ** 2;
          path(`M${x} ${y - 1.7} l.6 3.4`, "#76311a55", .7);
        }
      }
    }
  }

  const torso = cut(4, 44, 56, 55 + hem, 35, 15);
  c.save();
  c.scale(build, 1);
  const long = 37 + hem;
  const train = hem > 4 ? -22 : -18;
  path(`M-4 0 Q9 -1 11 13 L16 ${long - 3} Q5 ${long + 4} ${train} ${long - 2} Q-13 22 -13 12 Q-13 2 -4 0`,
    wash(coat, -15, 8, 17, 17));
  path(`M-14 16 Q-9 26 -17 ${long - 3} Q-9 ${long} 0 ${long - 1} Q-5 30 -4 22Z`, "#3a163134");
  path(`M7 8 Q9 18 12 ${long - 2} M${train + 2} ${long - 5} Q0 ${long} 15 ${long - 6}`, coat[2], 1.3);
  path(`M${train + 2} ${long - 4} Q0 ${long + 1} 14 ${long - 5}`, "#ffde9866", .85);
  if (id === 1 || id === 4) {
    for (let y = 10; y < 31; y += 6) path(`M-11 ${y} q11 3 ${21 + y / 9} -1`, "#f3e6baaa", 2.6);
  } else {
    for (let y = 12; y < 32; y += 7) oval(5 + y / 9, y, 1.6, 1.8, id === 0 ? gold : ink);
  }
  if (id === 2 || id === 6 || id === 8) {
    const apron = id === 2 ? linen : blue;
    path(`M1 6 L4 19 L-9 21 L-14 ${long - 6} Q3 ${long + 2} 16 ${long - 5} L10 11 L7 12 L5 5Z`, wash(apron, -9, 19, 15, 31));
    path("M3 24 Q7 26 12 23 L13 29 Q8 33 4 30Z", apron[1]);
  }
  c.restore();
  path("M-24 17 Q-8 2 1 3 L-9 20", "#512223", 3.7);
  path("M-24 16 Q-8 1 1 2 L-9 19", "#d9924d", 1);
  c.save();
  c.translate(-19, id === 0 ? 24 : 17);
  c.rotate(.19);
  const basket = [1, 2, 5, 8].includes(id);
  if (basket) {
    if (id === 1) {
      path("M-9 -15 Q-9 -20 -16 -22 L-11 -24 L-10 -29 Q-8 -21 -4 -17Z", wash(teal, -13, -25, -4, -16));
      oval(-5, -11, 4, 9.2, silver, -.37);
      path("M-10 -16 L-5 -17 M-9 -13 L-3 -14", teal[2], 1);
      path("M-1 -11 L0 -16 L-3 -20 L2 -19 L5 -21 L3 -16 L5 -10Z", wash(teal, -2, -20, 5, -10));
    } else if (id === 2 || id === 5) {
      for (let i = 0; i < 6; i++) {
        const x = -9 + i * 3;
        const y = -10 - i % 3 * 2;
        oval(x, -12 - i % 2 * 3, 2.3, 6, leaf, i * .5 - 1.2);
        if (id === 2) oval(x, y, 3.2, 3.4, gold);
        else if (i % 2 === 0) {
          const bloom = i === 2 ? red : plum;
          for (let j = 0; j < 4; j++) oval(x, y - 2, 1.9, 4.5, bloom, j * .79);
          oval(x, y - 2, 1.7, 1.7, gold);
        }
      }
    } else {
      for (const [x, y] of [[-7, -17], [0, -13]]) {
        oval(x, y, 3.7, 12, linen, -.15);
        for (let n = -5; n <= 5; n += 4) oval(x, y + n, 2, .7, leather[1], -.45);
      }
    }
    path("M-12 -10 L10 -10 L7 11 Q0 14 -9 11Z", wash(leather, -10, -6, 8, 2));
    for (let y = -10; y <= 10; y += 4) path(`M${-11 + y * .1} ${y} q10 3 ${20 - y * .23} 0`, "#ffda8999", 1.6);
    path("M-6 -9 L-4 10 M1 -9 L1 10", "#622e2388", 1.1);
  } else {
    if (id === 0) {
      box(-10, -18, 11, 10, 1.6, red);
      for (let y = -16; y < -9; y += 2) path(`M-10 ${y} l10 1`, "#ffae617f", .75);
      oval(-4.5, -17.4, 6.6, 2.5, linen);
      oval(-4.5, -17.7, 2, 1.1, dark);
      oval(-4.5, -9.6, 6.6, 1.6, leather);
    }
    box(-11, -9, 21, 20, 4, bag);
    path("M-11 -6 L9 -6 L9 -1 Q1 7 -11 1Z", "#2b1425a6");
    box(-11.5, -10, 21.5, 11, 3.5, bag);
    box(-4, -3, 5, 7, 1.2, leather);
    oval(-1.5, 1.4, 1.65, 1.6, gold);
    if (id === 0) {
      path("M-10 -2 Q-6 1 -5 -1 M2 -1 L7 -2", "#ffd182", .75);
    } else if (id === 9) {
      oval(-9, -18, 2.5, 7, linen, -.4);
      oval(-3, -18, 2.5, 7, linen, .18);
      oval(-6, -11, 5.8, 5.2, linen);
      oval(-3.5, -12, 1, 1, ink);
    } else if (id === 6) {
      oval(-9, -16, 3.4, 7.4, leaf, -.75);
      oval(-3, -17, 3.2, 7.6, leaf, .31);
      oval(-1, -13, 2.5, 6, leaf, .95);
      path("M-10 -13 L-8 -8 L-2 -8 L0 -13Z", wash(leather, -10, -12, -1, -9));
    } else if (id === 7) {
      box(-10, -14, 19, 5, 2, linen);
      box(-8, -18, 16, 5, 2, teal);
      path("M-2 -18 L-3 -10", linen[0], 2);
    } else if (id === 3) {
      box(-12, -16, 22, 8, 3, linen);
      oval(-8.5, -12, 3.7, 4, leather);
      oval(-8.5, -12, 2.4, 2.6, linen);
      path("M-1 -16 L0 -9", bag[2], 2.2);
    }
  }
  c.restore();
  oval(0, 4, 13, 5.2, "#30172d66");
  oval(0, 1, 14, 5.8, collar, .08);
  path("M-10 2 Q3 9 12 3", collar[2], 1.7);
  oval(-10, 1, 5.3, 5.6, collar);

  const upper = cut(65, 1, 16, 28, 8, 7);
  oval(0, 6.6, 6.8, 12.9, coat);
  path("M-5 11 Q-1 13 4 10", coat[2], 1.2);
  if (id === 1 || id === 4) path("M-6 3 Q-1 6 6 3 M-6 8 Q-1 11 6 8", "#fff3c892", 2.3);
  const fore = cut(88, 0, 15, 28, 7, 7);
  oval(.4, 14, 4.2, 5.2, face);
  oval(3.5, 12, 2.2, 3.1, face, -.4);
  oval(0, 3, 6, 8.6, coat);
  box(-5.9, 6, 11.8, 4.8, 1.6, coat);
  path("M-4 9 L4 9", coat[2], .7);
  if (id === 0) oval(-3, 8, 1.15, 1.25, leather);
  const thigh = cut(66, 32, 14, 29, 7, 6);
  box(-6, -5, 12, 27, 5.6, ink);
  const shin = cut(88, 32, 14, 29, 7, 6);
  box(-5.2, -5, 10.4, 26, 4.8, ink);
  box(-5.5, 7, 11, 12, 2, dark);
  box(-6, 5, 12, 4, 1.5, leather);
  const boot = cut(65, 66, 22, 15, 7, 7);
  box(-6, 1, 19.5, 5, 2.2, ink);
  path("M-5.5 2 L-5 -6 L4 -6 Q5 -2 9 -2 Q14 -2 13 3 Q6 5 -5.5 3Z", wash(dark, -3, -7, -1, 4));
  path("M6 -1 Q10 -2 11 0", "#efac7588", 1.3);
  c.resetTransform();
  c.drawImage(atlas, 124, 0, 88, 168, 212, 0, 88, 168);
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = "#0d243a70";
  c.fillRect(212, 0, 88, 168);

  c.fillStyle = c.createPattern(grain(), "repeat");
  c.fillRect(0, 0, atlas.width, atlas.height);
  // Downsample once so small figures don't shimmer as their joints rotate.
  const small = sheet(150, 112);
  const low = small.getContext("2d", { willReadFrequently: true });
  low.imageSmoothingQuality = "medium";
  low.drawImage(atlas, 0, 0, 150, 112);
  return [small, atlas].map((canvas, i) => ({
    image: canvas.transferToImageBitmap?.() ?? canvas, scale: i + 1,
    head, torso, upper, fore, thigh, shin, boot,
  }));
}

function leg(ctx, parts, hip, side, stride, swing, walking) {
  const far = side < 0;
  const x = -side * 2;
  const foot = side * (walking ? stride : -6);
  const lift = Math.max(0, -side * swing);
  const ankle = -6 - (far && !walking ? 1.5 : 0) - lift * 9;
  // Solve the knee forward from the planted sole rather than swinging
  // two straight legs through the walking plane.
  const axis = Math.atan2(x - foot, ankle - hip);
  const span = Math.hypot(foot - x, ankle - hip);
  const flex = Math.acos(Math.min(1, span / 32.5));
  const length = Math.max(16.25, span / 2);
  const kneeX = x - length * Math.sin(axis - flex);
  const kneeY = hip + length * Math.cos(axis - flex);
  parts.thigh(ctx, x, hip, axis - flex, length / 16.25, far);
  parts.shin(ctx, kneeX, kneeY, axis + flex, length / 16.25, far);
  parts.boot(ctx, foot, ankle, lift * (.23 - foot * .025), 1, far);
}

function arm(ctx, parts, side, swing, cheer, beat) {
  const far = side < 0;
  const x = -side * (cheer ? 8 : 4.5);
  const y = cheer ? 7 : 9;
  const reach = cheer ? side * (2.12 + .18 * beat) : .18 + side * (.12 + .94 * swing);
  const bend = cheer ? side * (2.45 + .21 * beat) : reach - .6 + .1 * side * swing;
  const stretch = cheer ? 1.1 : 1;
  parts.upper(ctx, x, y, reach, stretch, far);
  parts.fore(ctx, x - 13 * stretch * Math.sin(reach), y + 13 * stretch * Math.cos(reach), bend, stretch, far);
}

function scarf(ctx, phase, walking) {
  const wave = 4.5 * Math.sin(phase);
  const tail = (walking ? -5 : 8) + 5.5 * Math.cos(phase);
  const fold = new Path2D();
  fold.moveTo(-9, 0);
  fold.bezierCurveTo(-24, 2, -27, tail - 5, -45, tail + 8);
  fold.lineTo(-39, tail + 13);
  fold.bezierCurveTo(-30, tail + 3, -23, 10, -9, 4);
  const dye = ctx.createLinearGradient(-52, 0, -10, 0);
  dye.addColorStop(0, "#ff5833");
  dye.addColorStop(.36, "#ed1625");
  dye.addColorStop(.72, "#a21128");
  dye.addColorStop(1, "#f7331f");
  ctx.fillStyle = dye;
  ctx.fill(fold);
  ctx.fillStyle = "#4b0a286e";
  ctx.fill(fold);
  const ribbon = new Path2D();
  ribbon.moveTo(-9, -3);
  ribbon.bezierCurveTo(-24, 1, -28, -17 + wave, -53, tail - 5);
  ribbon.lineTo(-49, tail - 1);
  ribbon.lineTo(-52, tail + 4);
  ribbon.bezierCurveTo(-31, -6 + wave, -24, 11, -9, 4);
  ctx.fillStyle = dye;
  ctx.fill(ribbon);
  const edge = new Path2D();
  edge.moveTo(-13, -2);
  edge.bezierCurveTo(-25, -1, -30, -14 + wave, -51, tail - 4);
  ctx.strokeStyle = "#ffa863";
  ctx.lineWidth = 1.2;
  ctx.stroke(edge);
}

export function drawWalker(ctx, id, height, phase, walking, cheering = false) {
  const variants = walkers[id] ??= bake(id);
  const { a, b } = ctx.getTransform();
  const parts = variants[height * Math.hypot(a, b) > 100 ? 1 : 0];
  phase %= 2 * Math.PI;
  const beat = Math.cos(phase);
  const swing = walking ? Math.sin(phase) : 0;
  const stride = 16 * (Math.asin(beat) * 2 / Math.PI);
  const hip = -38 + (walking ? 3.6 * beat * beat : 0);
  const bob = cheering ? -1.8 * beat : walking ? 0 : .5 * beat;
  const reach = walking ? beat : .055 * beat;
  ctx.save();
  ctx.scale(height / 100, height / 100);
  leg(ctx, parts, hip, -1, stride, swing, walking);
  leg(ctx, parts, hip, 1, stride, swing, walking);
  ctx.translate(walking ? 2 : 0, hip - 31 + bob);
  ctx.rotate(walking ? .07 : .012 * beat);
  arm(ctx, parts, -1, reach, cheering, beat);
  if (id === 0) scarf(ctx, phase, walking);
  parts.torso(ctx, 0, 0);
  parts.head(ctx, 1, 2, cheering ? -.23 : -.05 + .04 * beat);
  arm(ctx, parts, 1, reach, cheering, beat);
  ctx.restore();
}
