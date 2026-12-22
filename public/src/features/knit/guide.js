import { clamp, curve, pace, routes, surface } from './drive.js';

const losses = {
  needles: ['Out of road!', 'Ease off the gas before you catch Grandma’s needles.'],
  side: ['Off the wool!', 'Steer into the bend. Honk for red before Grandma knits the corner.'],
  yarn: ['Out of yarn!', 'Knit blue on straights and stay close so Grandma skips the sleeves.'],
};

// The wheel and the needles can be a whole bend apart.
function forecast(s, route) {
  if (s.edge >= route.length) return 'Wedding ahead!';
  const bend = route.bends.find(([, end]) => end > s.edge);
  if (bend && bend[0] - s.edge < 8) {
    return s.ice ? 'Honk for red · bend ahead' : 'Knitting red for the bend';
  }
  return s.ice ? 'Knitting blue · straight' : 'Honk for blue · straight';
}

export function advice(s, touch) {
  const route = routes[s.stage];
  const gap = s.edge - s.distance;
  const next = forecast(s, route);
  if (s.mode === 'ready') {
    const call = touch ? 'Hold Gas to drive' : 'Hold ↑ or Gas to drive';
    return [call, s.honks ? (s.ice ? 'Blue ice on the needles' : 'Red grip on the needles')
      : s.stage ? 'Save yarn on blue straights!' : 'Race to the wedding. Mind the needles!'];
  }
  if (s.snag) return ['Snagged a sleeve!', 'Lost 6 extra yarn', true];
  if (s.edge < route.length) {
    if ((gap < 7 && s.speed > pace(s) - 1) || (gap < 14 && s.speed > pace(s) + 2)) {
      return ['Brake! Road’s ending', next, true];
    }
    if (s.sleeves.length && s.time - s.sleeves.at(-1).born < 1.55) {
      return ['Sleeve! Give it gas', 'Grandma used 14 extra yarn', true];
    }
    if (s.boredom > .25 || gap > 36) {
      return [s.speed > pace(s) + 2 ? 'Catching up!' : 'Speed up!', 'Grandma’s getting bored', true];
    }
  }
  if (Math.abs(s.lane) > .54) return [s.lane < 0 ? 'Steer right →' : '← Steer left', next, true];
  if (s.edge >= route.length) {
    const [start, end, turn] = route.bends.at(-1);
    if (s.distance >= end) return [next, 'Straight through the arch!'];
    if (s.distance < start - 2) return [next, turn > 0 ? 'Right bend ahead' : 'Left bend ahead'];
    return [turn > 0 ? 'Bend right →' : '← Bend left', next];
  }
  if (s.horn > 0) return [s.ice ? 'Knitting blue ice' : 'Knitting red grip', 'Only new stitches switch'];
  const turn = curve(route, s.distance + 2);
  if (Math.abs(turn) > .48) return [turn > 0 ? 'Bend right →' : '← Bend left', next];
  if (s.speed > pace(s) + 3) return ['Ease off the gas', next];
  if (s.speed < pace(s) - 3) return ['A little more gas', next];
  return ['Good pace!', next];
}

function write(element, text) {
  if (element.firstChild.data !== text) element.firstChild.data = text;
}

export class Guide {
  constructor(root) {
    this.parts = {};
    for (const item of root.querySelectorAll('[id^="kr-"]')) this.parts[item.id.slice(3)] = item;
    this.touch = matchMedia('(pointer: coarse)');
    this.balls = ['ball', 'frost'].map(name => new URL('./art/' + name + '.webp', import.meta.url).href);
  }

  route(s) {
    const p = this.parts;
    const route = routes[s.stage];
    write(p.leg, 'Route ' + (s.stage + 1) + ' / ' + routes.length);
    write(p.name, route.name);
    const points = [];
    for (let x = 0; x <= 200; x++) points.push(x + ',' + (16 + curve(route, x / 200 * route.length) * 8));
    for (const path of [p.track, p.thread]) path.setAttribute('d', 'M' + points.join(' '));
  }

  update(s, canUndo) {
    const p = this.parts;
    const route = routes[s.stage];
    const done = s.mode === 'won' || s.mode === 'lost';
    p.undo.disabled = !canUndo;
    if (s.mode !== this.mode) {
      this.mode = s.mode;
      p.title.hidden = s.mode !== 'ready';
      p.speed.hidden = s.mode !== 'drive';
      p.controls.hidden = done;
      p.result.hidden = !done;
      if (done) this.result(s);
    }
    const [call, tip, alert] = advice(s, this.touch.matches);
    write(p.call, call);
    write(p.tip, tip);
    p.guide.classList.toggle('kr-alert', Boolean(alert));
    p.honk.classList.toggle('kr-pressed', s.horn > .42);
    if (this.lastState === s && this.lastTime === s.time && this.lastIce === s.ice) return;
    this.lastState = s;
    this.lastTime = s.time;
    this.lastIce = s.ice;
    const fraction = s.distance / route.length;
    const yarn = s.yarn / route.yarn;
    if (p.ball.src !== this.balls[Number(s.ice)]) {
      p.ball.src = this.balls[Number(s.ice)];
      p.route.classList.toggle('kr-blue', s.ice);
    }
    write(p.distance, Math.ceil(route.length - s.distance) + ' m');
    write(p.count, Math.ceil(yarn * 100) + '%');
    p.fill.style.transform = 'scaleX(' + yarn + ')';
    p.ball.style.transform = 'scale(' + (.25 + .75 * Math.sqrt(yarn)) + ')';
    p.dot.setAttribute('cx', fraction * 200);
    p.dot.setAttribute('cy', 16 + curve(route, s.distance) * 8);
    p.thread.style.strokeDasharray = fraction * 100 + ' 100';
    const ice = surface(s.stitches, s.distance);
    write(p.surface, ice ? 'Blue ice' : 'Red grip');
    p.surface.classList.toggle('kr-ice', ice);
    write(p.velocity, String(Math.round(s.speed)));
    const gap = s.edge - s.distance;
    write(p.gap, s.edge >= route.length ? 'Road complete!' : Math.max(0, Math.floor(gap)) + ' m to needles');
    p.pointer.style.left = clamp(gap / 48 * 100, 0, 100) + '%';
  }

  result(s) {
    const p = this.parts;
    const won = s.mode === 'won';
    const final = s.stage === routes.length - 1;
    const [title, copy] = won
      ? [final ? 'Just married!' : 'Made it to the wedding!',
        routes[s.stage].name + ' · ' + s.time.toFixed(1) + ' s · ' + Math.ceil(s.yarn) + ' yarn left']
      : losses[s.reason];
    p.verdict.textContent = title;
    p.explain.textContent = copy;
    p.next.hidden = !won;
    p.next.textContent = final ? 'Drive again' : 'Next route';
    p.back.hidden = won;
  }
}
