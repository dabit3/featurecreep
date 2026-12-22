import { colors, fit } from './course.js';
import { clamp } from './race.js';

function setup(canvas, label) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const c = fit(canvas, w, h, Math.max(2, devicePixelRatio));
  canvas.setAttribute('aria-label', label);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.imageSmoothingQuality = 'high';
  return { c, w, h };
}

function photo(canvas, race, rockets) {
  const first = race.gap(race.order[0]);
  const splits = race.crossing.map(t => t - first);
  const { c, w, h } = setup(canvas, splits.map((t, i) => 'Lane ' + (i + 1) + ': +' + t + ' ms').join('. '));
  const row = h / 4;
  const line = w * .688;
  const scale = w * .22 / Math.max(60, race.spread);
  const size = clamp(Math.min(w * .047, row * .53), 10, 18);
  c.fillStyle = '#0e1c2e';
  c.fillRect(0, 0, w, h);
  splits.forEach((t, i) => {
    const x = line - t * scale;
    const y = row * (i + .5);
    c.fillStyle = i % 2 ? '#becaca' : '#dbe1dc';
    c.fillRect(0, i * row + .5, line + w * .023, row - 1);
    const length = Math.min(row * 3.72, w * .377);
    const height = length * 7 / 30;
    c.drawImage(rockets[i], x - length, y - height * .53, length, height);
    c.fillStyle = '#fff';
    c.font = '700 ' + size + 'px "Heat Quantico", monospace';
    c.fillText((t ? '+' : '') + t + ' ms', w * .854, y, w * .25);
    c.fillStyle = colors[i];
    c.fillRect(0, y - size * .7, w * .08, size * 1.4);
    c.fillStyle = i === 2 ? '#142134' : '#fff';
    c.fillText('0' + (i + 1), w * .04, y, w * .06);
  });
  for (let x = 0; x < line; x += 2) {
    c.fillStyle = '#172b4417';
    c.fillRect(x, 0, .8, h);
  }
  c.fillStyle = '#ff1f08';
  c.fillRect(line, 0, 1.5, h);
}

function stand(canvas, race, art) {
  const tie = race.result === 'tie';
  const order = race.order;
  const label = tie ? 'All four share first place.' :
    'First to third: ' + order.slice(0, 3).map(i => i + 1).join(', ') + '. Lane ' + (order[3] + 1) + ' misses out.';
  const { c, w, h } = setup(canvas, label);
  const sky = art.playa;
  c.drawImage(sky, 0, 0, sky.width, sky.height * .46, 0, 0, w, h);
  c.fillStyle = '#fffaf14d';
  c.fillRect(0, 0, w, h);
  const step = w * (tie ? .306 : .246);
  const center = w * (tie ? .5 : .393);
  const top = h * (tie ? .685 : .51);
  const floor = h * .96;
  const rise = h * (tie ? .068 : .135);

  function racer(i, x, y, width) {
    const height = width * 7 / 30;
    c.fillStyle = '#12172b50';
    c.beginPath();
    c.ellipse(x, y, width * .48, height * .09, 0, 0, Math.PI * 2);
    c.fill();
    c.drawImage(art.rockets[i], x - width * .5, y - height - 1, width, height);
  }
  c.fillStyle = '#251a2554';
  c.beginPath();
  c.ellipse(center + w * .022, floor, step * 1.61, h * .034, 0, 0, 2 * Math.PI);
  c.fill();
  for (let place = 2; place >= 0; place--) {
    const x = center + [0, -1, 1][place] * step;
    const y = top + place * rise;
    const edge = x - step / 2;
    const medal = ['#ffad13', '#d7e4ed', '#ff713b'][place];
    c.fillStyle = '#ffe7b1';
    c.beginPath();
    c.moveTo(edge, y);
    c.lineTo(edge + step * .06, y - 4);
    c.lineTo(edge + step * .94, y - 4);
    c.lineTo(edge + step, y);
    c.fill();
    const face = c.createLinearGradient(0, y, 0, floor);
    face.addColorStop(0, '#445469');
    face.addColorStop(.25, '#1e3449');
    face.addColorStop(1, '#0b1526');
    c.fillStyle = face;
    c.fillRect(edge, y, step + .5, floor - y);
    c.fillStyle = '#fff4';
    c.fillRect(edge, y, 2, floor - y);
    c.fillStyle = medal;
    c.fillRect(edge, y, step, 3);
    c.font = '800 ' + Math.min((floor - y) * .89, 34) + 'px "Heat Changa", sans-serif';
    c.fillText(place + 1, x, (y + floor) / 2 + 3);
    if (!tie) racer(order[place], x, y - 3, step * .96);
  }
  if (tie) {
    const width = Math.min(step * 1.04, top * .88);
    c.fillStyle = '#243746b3';
    c.fillRect(center - 2, top - width * .79, 4, width * .79);
    for (let i = 0; i < 4; i++) {
      racer(i, center + (i % 2 ? 1 : -1) * width * .04, top - 3 - i * (width * .24 + 1), width);
    }
  } else {
    racer(order[3], w * .884, floor - 1, w * .207);
  }
}

export function printResults(strip, podium, race, art) {
  if (race.result === 'snapped') return;
  photo(strip, race, art.rockets);
  stand(podium, race, art);
}
