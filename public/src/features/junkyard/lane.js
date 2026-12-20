import { EJECTION, EXIT, HZ, RADIUS, VENT, ease } from './yard.js';
import { arc, bloom, fire, ice, lamp, sprite, tau } from './paint.js';

const gold = '#ffc63d';
const green = '#65ff97';

function shadow(c, x, y, r) {
  c.beginPath();
  c.ellipse(x + r * .07, y + r * .14, r, r * .9, 0, 0, tau);
  c.fillStyle = '#03091299';
  c.fill();
}

function text(c, view, x, y, label, color) {
  c.save();
  c.translate(x, y);
  if (view.portrait) c.rotate(Math.PI / 2);
  c.scale(1 / view.scale, 1 / view.scale);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '700 ' + Math.max(11, Math.round(view.scale * 1.55)) + 'px Oswald, sans-serif';
  c.lineWidth = 4;
  c.strokeStyle = '#061214';
  c.strokeText(label, 0, 0);
  c.fillStyle = color;
  c.fillText(label, 0, 0);
  c.restore();
}

function arrows(c, x, y, color, pulse) {
  c.save();
  c.translate(x + .25 * pulse, y);
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(0, -1);
    c.lineTo(.9, 0);
    c.lineTo(0, 1);
    c.strokeStyle = '#091416';
    c.lineWidth = .89;
    c.stroke();
    c.lineWidth = .53;
    c.strokeStyle = color;
    c.stroke();
    c.translate(-1.3, 0);
  }
  c.restore();
}

function dock(c, view, open, pulse) {
  const { x, y } = EXIT;
  const color = open ? green : '#b5c8c8';
  if (open) {
    bloom(c, x, y, 24, color, .53 + .11 * pulse);
    arrows(c, x - 8.5, y, color, pulse);
  }
  for (let i = 0; i < 8; i++) {
    arc(c, x, y, 5.3, color, open ? .39 : .18, i * tau / 8, (i + .88) * tau / 8);
    if (open) lamp(c, x + Math.cos(i * tau / 8) * 6.1, y + Math.sin(i * tau / 8) * 6.1, .65, color);
  }
  c.beginPath();
  c.arc(x, y, 3, 0, tau);
  c.fillStyle = '#061315ad';
  c.fill();
  text(c, view, x, y, 'DOCK', color);
}

function wreck(c, art, slot, pile, flight, t, view) {
  const out = pile.opened ? (flight.tick - pile.opened) / EJECTION : 0;
  if (out >= 1) return;
  const { y, x, push, pilot } = slot;
  const side = y < pile.y ? -1 : 1;
  const r = RADIUS * (1 - .7 * out * out);
  const travel = ease(out);
  c.save();
  c.translate(x + 5 * travel, y + side * 16 * travel);
  if (out) c.globalAlpha = 1 - travel;
  shadow(c, 0, 0, r);
  const arriving = slot.arrival > flight.tick;
  const next = !pilot && !arriving && pile === flight.obstacle;
  const signal = pilot === flight.ship ? gold : pilot || arriving ? ice : fire;
  if (next || pilot) bloom(c, 0, 0, 3.4 * r, signal, .45);
  const twist = side * (push * .26 + 2.2 * travel) + .037 * Math.sin(t * 1.4 + slot.id);
  sprite(c, art[slot.art], 0, 0, r * 2.04, twist);
  if (!pile.opened) {
    if (next || pilot || arriving) {
      for (let i = 0; i < 4; i++) {
        const start = i * tau / 4 + .47;
        arc(c, 0, 0, r, signal, .2, start, start + .63);
      }
    }
    if (next) {
      arrows(c, -r - 1.7, 0, '#ff954c', Math.sin(t * 5));
    } else if (pilot) {
      const hot = flight.yard.hot && push === 1;
      const venting = hot && pilot.age > VENT * .55;
      const fraction = hot ? 1 - pilot.age / VENT : push;
      const start = -Math.PI / 2;
      arc(c, 0, 0, r - .32, '#08141aa8', .64);
      arc(c, 0, 0, r - .32, venting ? fire : signal, .35, start, start + tau * fraction);
      if (hot) text(c, view, 0, 0, Math.ceil((VENT - pilot.age) / HZ) + 's', venting ? '#ff9958' : signal);
      for (const sign of [-1, 1]) {
        lamp(c, -r + .15, sign * 1.4, .69 + .19 * Math.cos(t * 36), signal);
        if (!t || !push || push === 1) continue;
        for (let i = 0; i < 6; i++) {
          const spark = (t * 4 + i * .618) % 1;
          c.fillStyle = i % 2 ? '#ffecad' : fire;
          c.fillRect(-r - spark * (1 + i * .45), sign * (1.5 + spark * (i + 1)), .2, .12);
        }
      }
    }
  }
  c.restore();
}

function route(c, ghost, t) {
  if (!ghost.path) {
    const p = new Path2D();
    const frame = {};
    for (let tick = 0; tick <= ghost.tape.last; tick += 5) {
      ghost.tape.read(tick, frame);
      p.lineTo(frame.x, frame.y);
    }
    ghost.path = p;
  }
  c.save();
  c.lineWidth = .19;
  c.strokeStyle = '#58ffea99';
  c.setLineDash([.74, .65]);
  c.lineDashOffset = -t * 2;
  c.stroke(ghost.path);
  c.restore();
}

function rewind(c, art, tape, tick) {
  const frame = {};
  c.save();
  for (let i = 0; i < 5; i++) {
    const moment = Math.min(1, (tick + 4 - i) / 32);
    const at = Math.round((1 - ease(moment)) * tape.duration);
    tape.read(at, frame);
    c.globalAlpha = .37 * (1 - moment);
    const width = art.ghost.width / 6;
    c.save();
    c.translate(frame.x, frame.y);
    c.rotate(frame.angle);
    c.drawImage(art.ghost, 0, 0, width, width, -3.46, -3.46, 6.92, 6.92);
    c.restore();
  }
  c.restore();
}

function exhaust(c, ship, t, ghost) {
  const power = ship.thrust;
  const color = ghost ? ice : '#7bbaff';
  c.save();
  c.rotate(ship.angle);
  for (const sign of [-1, 1]) {
    const y = sign * 1.59;
    const length = .4 + power * (5.8 + .5 * Math.sin(t * 56 + sign));
    bloom(c, -2.7, y, 3 + power * 4, color, .55);
    if (power > .05) {
      bloom(c, -2.6 - length * .33, y, length * 2, color, .88, .22);
      bloom(c, -2.7 - length * .21, y, length, '#fffdef', .97, .18);
    }
  }
  c.restore();
}

function tug(c, art, ship, t, flight, view, ghost) {
  const atlas = ghost ? art.ghost : art.tug;
  const rotation = ship.angle / tau;
  const step = Math.round(rotation * 36);
  const index = (step % 36 + 36) % 36;
  const size = atlas.width / 6;
  const discharged = ghost && ship.slot >= 0 && flight.piles.some(p =>
    p.opened && p.slots.includes(flight.slots[ship.slot]));
  c.save();
  c.translate(ship.x, ship.y);
  if (ghost) {
    c.globalAlpha = discharged ? .56 : .84;
    bloom(c, 0, 0, 11, ice, .55);
    arc(c, 0, 0, 3.51, ice, .14);
  } else {
    shadow(c, 0, 0, 2.9);
    bloom(c, 0, 0, 13, gold, .24);
    if (flight.tick < HZ * 3 && ship.x < 16) text(c, view, 0, -5, 'YOU', gold);
  }
  if (!discharged) exhaust(c, ship, t, ghost);
  // Each baked heading has its own lighting. Interpolate the angle between
  // headings so the hull and the exhaust track one another on a tight turn.
  c.rotate(ship.angle - step * tau / 36);
  c.drawImage(atlas, (index % 6) * size, Math.floor(index / 6) * size, size, size, -3.46, -3.46, 6.92, 6.92);
  c.restore();
}

export function drawLane(c, art, flight, view, target, still) {
  const t = still ? 0 : flight.tick / HZ;
  // Small, slowly tumbling flecks below the shipping lane.
  for (let i = 0; i < 40; i++) {
    const x = (i * 26.4 + t * .25 + Math.sin(i) * 4 + 96) % 96;
    const y = (i * 41.2 + t * .42) % 48;
    const k = .5 + .42 * Math.cos(t + i);
    c.fillStyle = i % 3 ? '#b6d3df75' : '#ffc3759e';
    c.fillRect(x, y, .31 * k, .1 + i % 4 * .022);
  }
  for (const ghost of flight.ghosts) route(c, ghost, t);
  dock(c, view, !flight.obstacle, Math.sin(t * 4));
  for (const box of flight.freight) {
    shadow(c, box.x, box.y, 2.45);
    sprite(c, art.freight, box.x, box.y, 5.8, box.angle);
  }
  for (const nut of flight.nuts) {
    if (nut.taken) continue;
    bloom(c, nut.x, nut.y, 8, gold, .4 + Math.sin(t * 3 + nut.x) * .11);
    sprite(c, art.nut, nut.x, nut.y, 3.36, t * .68);
    const phase = Math.max(0, Math.sin(t * 2.8 + nut.x)) ** 8;
    if (phase > 0) bloom(c, nut.x - .81, nut.y - .91, 4, '#fff4b3', phase, .32);
  }
  for (const pile of flight.piles) {
    for (const slot of pile.slots) wreck(c, art, slot, pile, flight, t, view);
  }
  if (target) {
    const r = target.slot == null ? 1.56 : RADIUS;
    arc(c, target.x, target.y, r, '#fff1c5', .19);
  }
  for (const ghost of flight.ghosts) tug(c, art, ghost, t, flight, view, true);
  if (!still && flight.tick < 32 && flight.ghosts.length) rewind(c, art, flight.ghosts.at(-1).tape, flight.tick);
  tug(c, art, flight.ship, t, flight, view, false);
}
