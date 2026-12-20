import { DEVIN, HZ, awards, remaining } from './carry.js';
import { jobs, measuredStudio } from './plans.js';
import { artUrl } from './scene.js';

export function advice(move, touch, arcs) {
  const { plan, phase, pin, angle, impact, pivot, x, y } = move;
  const vertical = Math.abs(Math.cos(angle)) < 0.01;
  const turnUp = pin === DEVIN ? (touch ? 'the right pivot' : 'E') : (touch ? 'the left pivot' : 'Q');
  const driver = pin === DEVIN ? 'I’ll hold. You swing.' : 'You hold. I’ll swing.';
  if (phase === 'loaded') return 'All aboard. Mind the upholstery!';
  if (phase === 'dawn') return 'Sun’s up. The ship missed its window.';
  if (impact && move.ticks - impact.tick < HZ * 1.45) {
    if (impact.kind === 'jamb') return vertical ? 'Back up a little and line us up with the mat.' : 'Too wide! Back up and turn end first.';
    if (pivot?.reversing) return 'No room to swing. Move away or swap the brake.';
    return 'We clipped the ' + impact.kind + '. Try a wider turn.';
  }
  if (pivot) return driver;
  if (move.guiding || y < 0) return 'Keep going up. Both of us have to clear the door.';
  if (vertical && Math.abs(x - plan.door) < plan.gap / 2 - 0.12 && (y < 3.7 || plan.art === 'sunbeam')) {
    return 'Drive straight up. I’ll center us in the doorway.';
  }
  if (arcs?.swapClear && !vertical) return 'Swap the brake. We can turn around the other end.';
  if (plan.art === 'sunbeam') {
    if (vertical) return x < plan.door ? 'Slide right to line up with the door.' : 'Slide left to line up with the door.';
    if (Math.cos(angle) > 0 && y >= 3.31) {
      if (pin === DEVIN && x < 3.45) return 'Slide right so we clear the kitchen island.';
      if (pin !== DEVIN && x < 4.84) return 'Slide right first. I need room to swing.';
      if (arcs && !(pin === DEVIN ? arcs.right : arcs.left).clear) return 'Back away from the furniture to make room for a turn.';
      return (pin === DEVIN ? 'I’ll hold. ' : 'Hold still. ') + (touch ? 'Tap ' : 'Press ') + turnUp + ' to pivot up.';
    }
    return 'Give us room to pivot. The ring marks who holds still.';
  }
  if (plan === jobs[1]) {
    if (y > 4.5 && !vertical) {
      if (x < 6.6) return 'Head right around the wall. Leave room to pivot.';
      if (arcs && !arcs.left.clear && !arcs.right.clear) return 'Back down a bit so we can swing past the boxes.';
      return 'Look for a mint arrow to swing one end up.';
    }
    if (vertical && x > 5.4) return y > 3.8 ? 'Drive up past the wall and into the kitchen.' :
      'Brake the top end and swing left over the rug.';
    if (!vertical && y < 4.5) return x > 4 ? 'Head left. Stop with one robot facing the door.' :
      'Get close to the door. Hold that end and swing the other down.';
  }
  if (plan === jobs[2]) {
    if (x > 3.55 && y > 5.3 && !vertical) return 'Go left first. We need to get around that wall.';
    if (x < 5.4 && y > 5.3) return vertical ? 'Head up. Watch the shelf on the left.' : 'Pivot up beside the wall.';
    if (x < 5.4 && vertical) {
      if (y > 3.85) return 'Drive up until the top robot is level with the gap.';
      return 'Brake the top end and turn sideways to fit through the gap.';
    }
    if (!vertical && x < 7.55) {
      if (y > 2.4) return 'Nudge up to line us up with the gap in the wall.';
      if (y < 1.96) return 'Nudge down to line us up with the gap in the wall.';
      return 'Slide right until both of us clear the gap.';
    }
    if (!vertical) {
      if (x > 7.8) return 'Ease left a little. We need room beside the desk.';
      if (y < 3.4) return 'Back up toward the long wall so we can swing up.';
      return 'Brake the right end and pivot up toward the door.';
    }
  }
  if (vertical && y < 3.75) return 'Line up with the doormat, then drive straight up.';
  return driver + ' Swap the brake to change ends.';
}

function best(plan, score = 0) {
  const key = 'movers:' + plan.art + (plan.measured ? ':' + plan.gap : '');
  try {
    const current = Number(localStorage.getItem(key)) || 0;
    if (score > current) localStorage.setItem(key, String(score));
    return Math.max(score, current);
  } catch {
    return score;
  }
}

export function makeDesk(root, actions) {
  const slip = root.querySelector('#im-slip');
  const code = root.querySelector('#im-code');
  const title = root.querySelector('#im-title');
  const copy = root.querySelector('#im-copy');
  const options = root.querySelector('#im-options');
  const close = root.querySelector('#im-close');
  let back;
  let doorCm = 96;

  function text(parent, tag, content) {
    const el = document.createElement(tag);
    el.textContent = content;
    parent.append(el);
    return el;
  }
  function open(label, heading, cancel) {
    title.textContent = heading;
    code.textContent = label;
    back = cancel;
    copy.replaceChildren();
    options.replaceChildren();
    if (!slip.open) slip.showModal();
    slip.scrollTop = 0;
    close.focus({ preventScroll: true });
  }
  function choice(label, run, primary = false) {
    const b = text(options, 'button', label);
    if (primary) b.className = 'im-go';
    b.addEventListener('click', run);
    return b;
  }
  close.addEventListener('click', () => back());
  slip.addEventListener('cancel', e => {
    e.preventDefault();
    back();
  });
  function howTo(cancel) {
    open('Crew manual  /  01 + 02', 'How to move', cancel);
    for (const [label, desc] of [
      ['Drive together. ', 'You’re gold. Devin is teal. Drag to steer or use WASD or the arrow keys. The clock starts on your first move.'],
      ['Pivot. ', 'The ringed robot holds still. The curved arrows (Q / E) swing the other end a quarter turn. Mint means clear, coral means a bump.'],
      ['Swap brake. ', 'Tap Swap brake or press Space to make the other robot hold. Leave room for the whole couch to swing.'],
      ['Load up. ', 'Go through the door end first. Line up with the mat and drive straight up until both robots are aboard.'],
    ]) {
      const p = text(copy, 'p', '');
      text(p, 'b', label);
      p.append(desc);
    }
    choice('Got it', cancel, true);
  }
  function measure(cancel) {
    open('Door test  /  Apt 3B', 'Your doorway', cancel);
    text(copy, 'p', 'Measure the clear space between your door jambs. We’ll fit that opening to the studio scan.');
    const form = text(copy, 'form', '');
    const label = text(form, 'label', 'Clear width in cm');
    const input = document.createElement('input');
    Object.assign(input, { type: 'number', min: 93, max: 170, value: doorCm, required: true, inputMode: 'numeric' });
    label.append(input);
    const note = text(form, 'p', '');
    function showGap() {
      const width = input.valueAsNumber;
      note.textContent = input.validity.valid
        ? 'Couch: 92 cm. Clearance: ' + (width - 92) / 2 + ' cm per side.'
        : 'We need 93–170 cm. The couch alone is 92 cm wide.';
    }
    input.addEventListener('input', showGap);
    showGap();
    form.addEventListener('submit', e => {
      e.preventDefault();
      doorCm = input.valueAsNumber;
      actions.launch(0, false, measuredStudio(doorCm));
    });
    choice('Test my door', () => form.requestSubmit(), true);
    choice('All apartments', cancel);
  }
  function apartments(cancel) {
    open('Scans on file  /  03', 'Apartments', cancel);
    jobs.forEach((plan, i) => {
      const b = choice('', () => actions.launch(i));
      b.className = 'im-job';
      const img = document.createElement('img');
      img.alt = '';
      img.src = artUrl(plan.art);
      b.append(img);
      const rating = best(plan);
      text(b, 'small', 'APT ' + plan.address + (rating ? '  /  ' + rating + ' of 3 stars' : ''));
      text(b, 'b', plan.name);
      text(b, 'small', Math.round(plan.gap * 100) + ' cm door  /  ' + plan.seconds + ' sec');
    });
    choice('Use my door width', () => measure(() => apartments(cancel))).className = 'im-measure';
  }
  function pause(index, plan) {
    open('On hold  /  Apt ' + plan.address, 'Move paused', actions.resume);
    text(copy, 'p', plan.name + ' · ' + Math.round(plan.gap * 100) + ' cm door. The couch is 92 cm wide.');
    choice('Resume', actions.resume, true);
    choice('How to play', () => howTo(() => pause(index, plan)));
    choice('Restart', () => actions.launch(index, true, plan));
    choice('Main menu', actions.home);
  }
  function receipt(move, index) {
    const { plan, dings } = move;
    const loaded = move.phase === 'loaded';
    const last = index === jobs.length - 1;
    const fast = remaining(move) >= plan.seconds / 2;
    open('Apt ' + plan.address + '  /  ' + plan.name, loaded ? 'Couch aboard!' : 'Dawn caught us', actions.home);
    if (loaded) {
      const score = awards(move);
      const record = best(plan, score);
      text(copy, 'p', dings ? 'The couch is fine. Let’s hope they didn’t want their deposit back.' :
        'Not a scratch. We can put the touch-up paint away.');
      for (const [earned, label, value] of [
        [true, 'Loaded before dawn', remaining(move).toFixed(1) + 's left'],
        [!dings, 'No bumps', dings + (dings === 1 ? ' bump' : ' bumps')],
        [fast, plan.seconds / 2 + 's or less', (move.ticks / HZ).toFixed(1) + 's'],
      ]) {
        const p = text(copy, 'p', '');
        p.className = 'im-result' + (earned ? ' im-earned' : '');
        text(p, 'b', (earned ? '★ ' : '☆ ') + label);
        text(p, 'span', value);
      }
      text(copy, 'b', score + ' of 3 stars · Best ' + record + '/3');
      if (!last) choice('Next apartment', () => actions.launch(index + 1), true);
      else choice('Apartments', () => apartments(() => receipt(move, index)), true);
      choice('Move again', () => actions.launch(index, true, plan));
    } else {
      text(copy, 'p', 'The ship had to leave without us. Next time, swap the brake to pivot around the other end.');
      choice('Try again', () => actions.launch(index, true, plan), true);
      choice('How to play', () => howTo(() => receipt(move, index)));
    }
    choice('Main menu', actions.home);
  }
  return {
    slip, howTo, apartments, pause, receipt,
    error(index, plan) {
      open('Dispatch  /  Lost signal', 'Scan unavailable', actions.home);
      text(copy, 'p', 'The apartment didn’t load. Check your connection and try again.');
      choice('Try again', () => actions.launch(index, false, plan), true);
      choice('Main menu', actions.home);
    },
  };
}
