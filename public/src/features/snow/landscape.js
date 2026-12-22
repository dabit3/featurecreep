const villages = [['pine', 'alpine'], ['spruce', 'dawn'], ['market', 'ridge']];

export async function loadArt() {
  const pieces = [...villages.flat(), 'path', 'drift', 'plow', 'scoop', 'school-bus', 'shelter', 'trestle',
    'horn', 'house', 'markers', 'buttress', 'shelf', 'driftline', 'firs'];
  return Object.fromEntries(await Promise.all(pieces.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

export function wash(c, y, height, colors, x = 0, width = 1000) {
  const paint = c.createLinearGradient(0, y, 0, y + height);
  colors.forEach((v, i) => paint.addColorStop(i / (colors.length - 1), v));
  c.fillStyle = paint;
  c.fillRect(x, y, width, height);
}

export function halo(c, x, y, width, height, color) {
  c.save();
  c.translate(x, y);
  c.scale(width, height);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = glow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

export function deck(c, art, pass, drop = 0) {
  c.save();
  c.translate(pass.deck, 15 + drop * 73);
  c.rotate(-drop * .36);
  c.drawImage(art.trestle, -125, -6, 250, 74);
  c.restore();
}

function ravine(c, art, pass) {
  const x = pass.deck;
  c.save();
  c.beginPath();
  c.moveTo(x - 124, 13);
  c.lineTo(x + 118, 13);
  c.bezierCurveTo(x + 100, 80, x + 75, 77, x + 43, 97);
  c.bezierCurveTo(x - 20, 103, x - 53, 89, x - 94, 78);
  c.closePath();
  c.clip();
  c.drawImage(art.ridge, x - 166, 16, 332, 121);
  c.drawImage(art.firs, x - 128, 6, 122, 93);
  c.drawImage(art.firs, x - 30, 27, 137, 78);
  wash(c, 13, 85, ['#050c1c', '#142b50ad', '#7598be4a', '#b4d8ed']);
  c.drawImage(art.driftline, x - 149, 83, 188, 22);
  c.drawImage(art.driftline, x - 35, 80, 178, 26);
  c.restore();
}

function townscape(c, art, index, pass, side, upper) {
  c.save();
  c.translate(0, upper ? 353 : 717);
  const town = art[villages[index][side]];
  const rise = upper ? 354 : 310;
  c.drawImage(town, 0, -rise, 1000, rise + (side ? 55 : 67));
  if (upper) {
    c.drawImage(art.shelf, 0, 31, 1000, 103);
  } else {
    wash(c, -278, 124, ['#071b36ed', '#0a23497d', '#17386900']);
    c.drawImage(art.drift, 0, 15, 1000, 233);
  }
  c.drawImage(art.path, 0, -64, 1000, 119);
  wash(c, -31, 51, ['#6a9bd427', '#9ebade0a', '#2b467439']);
  if (side) {
    c.translate(1000, 0);
    c.scale(-1, 1);
    ravine(c, art, pass);
    if (pass.banks.length === 1) c.drawImage(art.buttress, pass.deck + 49, 50, 116, 54);
  } else {
    const x = pass.shelter;
    halo(c, x, 0, 184, 37, '#0c162bd7');
    halo(c, x, -62, 168, 93, '#06177544');
    for (const p of [x - 120, x + 120]) {
      halo(c, p, 5, 65, 19, '#ffb3348c');
      halo(c, p, 8, 38, 14, '#0f1c3fee');
      halo(c, p, -65, 75, 95, '#ff962094');
    }
    c.drawImage(art.shelter, x - 142.5, -149, 285, 160);
  }
  c.restore();
}

// The lower forest, the edge of the upper shelf and the near firs overlap.
// Bake their occlusion once per orientation, at the canvas backing resolution.
export function landscape(art, index, pass, side, size) {
  const plate = document.createElement('canvas');
  plate.width = plate.height = size;
  const c = plate.getContext('2d');
  c.scale(size / 1000, size / 1000);
  townscape(c, art, index, pass, side, false);
  townscape(c, art, index, pass, 1 - side, true);
  for (let i = 0; i < 2; i++) {
    if (i) {
      c.translate(1000, 0);
      c.scale(-1, 1);
    }
    c.drawImage(art.firs, -105 + i * 22, 379 + i * 22, 220, 205);
    c.drawImage(art.firs, -36, 421 - i * 15, 207, 189);
    c.drawImage(art.firs, 73 - i * 24, 735, 189, 178);
    c.drawImage(art.driftline, 84, 858, 219, 51);
  }
  return plate;
}
