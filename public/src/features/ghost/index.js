import {
  act, advance, atRisk, clock, closest, destination, finished, hideRange,
  present, rooms, start, step, threshold, totalBuyers, waves,
} from './estate.js';
import { painter } from './paint.js';
import { controls } from './controls.js';
import { soundscape } from './audio.js';

function direction(s) {
  if (s.phase === 'ready') return ['Tap a buyer to scare. Tap a tag to hide. Drag to glide.'];
  if (s.phase === 'won') return ['Midnight. The house is yours.', 'safe'];
  const l = s.lots.find(item => item.id === s.ghost.inside);
  if (l?.state === 'moving') return ['Exit now! They’re taking you out the door.', 'warning'];
  if (l?.state === 'sold') return [l.name + ' sold! Exit before the movers leave.', 'warning'];
  if (atRisk(s)) return ['In the shot! Hide or leave the ' + rooms[s.camera.room].name.toLowerCase() + '.', 'warning'];
  if (l?.state === 'inspecting') return [l.name + ' under inspection. Watch for SOLD.', 'warning'];
  if (l) return ['Hidden in the ' + l.name.toLowerCase() + (s.visibility ? ' · Fading…' : ' · Invisible'), 'safe'];
  if (s.visibility >= 80) return ['Too visible to scare. Hide in a tagged piece!', 'warning'];
  if (s.camera) return ['Safe for this shot. Stay out of sight until the flash.', 'safe'];
  if (s.until > s.time) return [s.note];
  if (present(s).length) return ['Scare the buyer before they make an offer.'];
  if (s.next === totalBuyers) return ['No more buyers. Dodge the last listing photos!'];
  if (s.visibility >= threshold) {
    const piece = closest(s.lots.filter(item => item.state !== 'gone'), s.ghost, hideRange);
    return [piece ? 'Hide in the ' + piece.name.toLowerCase() + ' to fade.' : 'Tap a price tag to fade before the next flash.'];
  }
  return ['No buyers inside. Watch the front door.'];
}

function ending(s) {
  switch (s.phase) {
    case 'caught':
      return ['Caught on film', 'Ghost in the ' + rooms[s.photo.room].name.toLowerCase(),
        'The listing shows your ghost. Hide, leave the frame or fade below 30% before the flash.'];
    case 'sold':
      return ['Carried away', 'Collected at the door',
        'You left inside the ' + s.lots.find(l => l.id === s.ghost.inside).name.toLowerCase() + '. Exit before the movers reach the door.'];
    case 'offer':
      return ['Offer accepted', 'A new owner',
        'A buyer stayed long enough to make an offer. Scare them before their timer runs out.'];
    case 'late':
      return ['Too late', 'Still occupied',
        'A buyer was still inside at midnight. Scare the last visitor before the clock strikes twelve.'];
    case 'won':
      return ['Still haunting', 'No trace · House unsold',
        'You sent all ' + s.scared + ' buyers running. ' + s.photos + ' spotless photos, and the house is yours for another night.'];
  }
}

export async function mountGhost(root) {
  const el = name => root.querySelector('#gfs-' + name);
  const canvas = el('house');
  const proof = el('proof');
  const book = el('book');
  const result = el('result');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = el('reduce');
  reduce.checked = motion.matches;
  motion.addEventListener('change', () => { reduce.checked = motion.matches; });
  const sound = soundscape();
  const art = await painter(canvas, proof);
  let s = start();
  let previous;
  let elapsed = 0;
  let animation = 0;
  let lastDraw = 0;
  let resultAt = 0;
  let flashAt = 0;
  const snapshots = [start()];
  const prints = [];
  const input = controls(root, dispatch, suspend);

  function write(id, value) {
    const node = el(id);
    if (!node.firstChild) node.append(document.createTextNode(''));
    if (node.firstChild.data !== String(value)) node.firstChild.data = value;
  }

  function redraw() {
    const percent = Math.floor(s.visibility);
    const level = s.visibility >= 80 ? 'full' : s.visibility >= threshold ? 'visible' : 'faint';
    const [notice, tone = ''] = direction(s);
    write('time', clock(s.time));
    write('wave', ['I', 'II', 'III'][s.wave] + ' · ' + waves[s.wave]);
    write('percent', percent + '%');
    write('fled', s.scared);
    write('clean', s.photos - Number(!!s.photo?.caught));
    write('hide-label', s.ghost.inside ? 'Exit' : 'Hide');
    write('notice', notice);
    const label = el('notice').parentElement;
    if (label.dataset.tone !== tone) label.dataset.tone = tone;
    const glass = root.querySelector('.gfs-glass');
    if (glass.dataset.level !== level) glass.dataset.level = level;
    el('fill').style.width = percent + '%';
    el('hour').style.transform = 'rotate(' + (270 + s.time * 1.5) + 'deg)';
    el('minute').style.transform = 'rotate(' + (s.time * 18) + 'deg)';
    const ready = s.phase === 'ready';
    if (el('undo').disabled !== ready) el('undo').disabled = ready;
    const afterShutter = s.phase === 'caught' ? (performance.now() - flashAt) / 1000 : 0;
    art.paint(s, animation, reduce.checked, afterShutter);
  }

  function suspend() {
    previous = undefined;
    elapsed = 0;
  }

  function restore(tick) {
    input.stop();
    book.close();
    result.close();
    resultAt = 0;
    while (snapshots.at(-1).tick > tick) snapshots.pop();
    s = structuredClone(snapshots.at(-1));
    s.ghost.target = null;
    prints.length = s.photos;
    if (s.photo) {
      const ctx = proof.getContext('2d');
      ctx.resetTransform();
      ctx.drawImage(prints.at(-1), 0, 0);
    }
    redraw();
  }

  function dispatch(action, point) {
    if (action === 'pause' && book.open) return book.close();
    if (action === 'blur' && s.phase !== 'live') return;
    if (action === 'help' || action === 'pause' || action === 'blur') {
      input.stop();
      const info = action === 'help';
      el('guide').hidden = !info;
      el('break').hidden = info;
      write('book-title', info ? 'How to haunt' : 'Showing paused');
      write('resume', info ? 'Back to the house' : 'Resume');
      book.showModal();
      book.scrollTop = 0;
    } else if (action === 'resume' || action === 'close') {
      book.close();
    } else if (action === 'undo') {
      if (s.phase !== 'ready') restore(Math.max(0, s.tick - 3 / step));
    } else if (action === 'retry') {
      restore(s.phase === 'won' ? 0 : 20 * s.wave / step);
    } else if (action === 'reset') {
      restore(0);
    } else if (action === 'sound') {
      const enabled = sound.toggle();
      el('sound').setAttribute('aria-pressed', enabled);
      el('speaker').setAttribute('d', enabled ? 'M16 9q3 3 0 6m3-9q5 6 0 12' : 'm16 10 5 5m0-5-5 5');
    } else if (!finished(s)) {
      const hidden = s.ghost.inside;
      const scared = s.scared;
      if (s.phase === 'ready') suspend();
      act(s, action, action === 'tap' ? destination(s, point) : point);
      if (s.scared !== scared) sound.play('scare');
      else if (s.ghost.inside !== hidden) sound.play('shimmer');
      redraw();
    }
  }

  function finish() {
    const [title, caption, reason] = ending(s);
    write('outcome', title);
    write('final-time', clock(s.time));
    write('reason', reason);
    write('caption', caption);
    write('retry', s.phase === 'won' ? 'Haunt again' : 'Retry wave');
    el('rewind').hidden = el('reset').hidden = s.phase === 'won';
    proof.setAttribute('aria-label', caption);
    result.showModal();
    result.scrollTop = 0;
    resultAt = 0;
  }

  function tick(dx, dy) {
    const { photos, camera, scared, wave, next } = s;
    const hidden = s.ghost.inside;
    advance(s, dx, dy);
    if (s.scared !== scared) sound.play('scare');
    else if (s.ghost.inside !== hidden) sound.play('shimmer');
    if (s.wave !== wave) sound.play('chime');
    if (s.next !== next || s.lots.some(l => l.lift === s.time)) sound.play('floor');
    if (!camera && s.camera) sound.play('focus');
    if (s.photos !== photos) {
      flashAt = performance.now();
      sound.play('flash');
      art.expose(s);
      const copy = proof.cloneNode();
      copy.getContext('2d').drawImage(proof, 0, 0);
      prints.push(copy);
    }
    if (finished(s)) {
      input.stop();
      if (s.phase !== 'caught' && s.phase !== 'won') art.expose(s);
      sound.play(s.phase === 'won' ? 'midnight' : 'loss');
      resultAt = performance.now() + (reduce.checked ? 0 : 350);
    } else if (s.tick % 15 === 0) snapshots.push(structuredClone(s));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || document.querySelector('dialog[open]')) return;
    if (resultAt) {
      if (s.phase === 'caught') redraw();
      if (now >= resultAt) finish();
    }
    if (finished(s)) return;
    const dt = previous === undefined ? 0 : Math.min(.12, (now - previous) / 1000);
    previous = now;
    animation += dt;
    if (s.phase === 'ready') {
      if (reduce.checked || now - lastDraw < 1000 / 24) return;
    } else {
      elapsed += dt;
      if (elapsed < step) return;
      const [dx, dy] = input.directions();
      while (elapsed >= step && !finished(s)) {
        elapsed -= step;
        tick(dx, dy);
      }
    }
    lastDraw = now;
    redraw();
  }

  new ResizeObserver(() => {
    art.resize();
    redraw();
  }).observe(canvas);
  document.fonts.ready.then(redraw);
  el('loading').hidden = true;
  el('scare').disabled = el('hide').disabled = false;
  redraw();
  requestAnimationFrame(frame);
}
