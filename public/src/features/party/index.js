import { cakes, guests, rollDuration } from './cake.js';
import { Party, plated, strokeTime } from './party.js';
import { Sounds } from './sound.js';
import { artUrl, loadArt, Table } from './table.js';

const ranks = ['1st', '2nd', '3rd'];
const keys = new Map([['arrowleft', [-1, 0]], ['arrowright', [1, 0]], ['arrowup', [0, -1]], ['arrowdown', [0, 1]]]);

function wish(index, goal, turn) {
  const amount = turn ? turn.amount + '/' : '';
  if (index === 2) {
    if (!turn) return 'Biggest ' + goal + '%+';
    return !turn.grin && turn.amount >= goal ? 'Not biggest' : turn.amount + '% / ' + goal + '%';
  }
  return amount + goal + (turn ? ' ' : '+ ') + guests[index].wish.toLowerCase();
}

function grudge(party) {
  const angry = party.plan.turns.filter(t => !t.grin);
  if (!angry.length) return party.index === cakes.length - 1 ? 'Even the crumbs got an invitation.' : 'Friends for another year.';
  const lines = ['“Is the icing coming separately?”', '“I counted those berries twice.”', '“I specifically said BIG.”'];
  return angry.map(t => guests[t.to].name).join(' & ') + (angry.length > 1 ? ' are taking this to Grandma.' : ': ' + lines[angry[0].to]);
}

function retryHint({ cake, plan }) {
  const [small, middle, big] = plan.pieces;
  if (big.size < cake.goals[2]) return 'Recut a bigger piece for Jo.';
  if (plan.order.indexOf(0) < plan.order.indexOf(2)) return 'Recut with less icing on the biggest piece.';
  if (plan.order[0] === 1) return 'Roll berries off the biggest piece.';
  if (Math.max(small.icing.length, middle.icing.length) < cake.goals[0]) return 'Recut to group more icing for Mia.';
  if (plan.turns.some(t => t.to === 0 && !t.grin)) {
    return plan.order[1] === 1 ? 'Roll berries off Jo’s slice to put Mia second.' : 'Try putting Mia third in line.';
  }
  return 'Roll more berries onto Leo’s slice.';
}

function instructions(p) {
  if (p.done) {
    if (p.win) return ['All smiles!', p.index === cakes.length - 1 ? 'Try another birthday.' : cakes[p.index + 1].name + ' is up next.',
      p.index === cakes.length - 1 ? 'Pick a cake' : 'Next cake', 'R to play again'];
    return ['Try again', retryHint(p), 'Retry tilt', 'R to recut'];
  }
  if (p.dealing) {
    const { from, to, portion } = p.plan.turns[Math.floor(p.turn)];
    return [guests[from].name + ' serves', guests[to].name + ' gets the ' + portion.size + '% slice.', 'Passing…', 'Smallest slice first'];
  }
  if (p.running) return p.time < rollDuration
    ? ['Rolling!', 'Watch their faces change.', 'Tilting…', 'Angriest first']
    : ['Time to serve', guests[p.plan.order[0]].name + ' is the angriest.', 'Ready…', 'Smallest slice first'];
  if (p.tilting) return ['Tilt ' + p.aim.power + '°', p.adjusted ? 'Dots show where the berries will land.' : 'Drag to aim. Pull farther to roll more.',
    'Tilt & serve', '← → aim   ·   ↑ ↓ angle   ·   Space'];
  if (!p.preview) return ['Too thin!', 'Move the line farther from the edge.', 'Move knife', '← → slide   ·   ↑ ↓ turn'];
  return [p.cuts.length ? 'Second cut' : 'First cut', p.cuts.length ? 'Split either piece. Angriest serves first!' : 'Aim for three grins! Drag to cut or use the guide.',
    'Cut here', '← → slide   ·   ↑ ↓ turn   ·   Space'];
}

function write(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

export async function mountParty(root) {
  const el = name => root.querySelector('#pt-' + name);
  const field = el('field'), modal = el('modal'), go = el('go'), undo = el('undo');
  const history = document.querySelector('#history-dialog'), games = document.querySelector('#games-menu');
  const motion = el('motion').querySelector('input');
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new Sounds();
  const art = await loadArt();
  const table = new Table(root, art);
  const won = new Set();
  let party = new Party(), drag = null, frame, last, celebration = 0;
  const focus = () => field.focus({ preventScroll: true });
  const blocked = () => document.hidden || history.open || games.open || modal.open;

  const cards = guests.map(g => {
    const host = document.createElement('div');
    host.className = 'pt-guest';
    host.innerHTML = '<img class="pt-portrait" alt=""><div class="pt-tag"><img alt=""><div><strong></strong><span></span></div><b></b></div>';
    const tag = host.querySelector('.pt-tag');
    tag.querySelector('img').src = artUrl(g.icon);
    tag.querySelector('strong').textContent = g.name;
    el('guests').append(host);
    return { tag, portrait: host.firstChild, badge: tag.querySelector('b'), label: tag.querySelector('span') };
  });

  const options = cakes.map((cake, i) => {
    const star = document.createElement('i');
    el('stars').append(star);
    const button = document.createElement('button');
    button.innerHTML = '<img alt=""><span></span><small></small>';
    button.querySelector('img').src = art[cake.art].src;
    button.querySelector('span').textContent = (i + 1) + '. ' + cake.name;
    button.onclick = () => reset(i);
    el('cakes').append(button);
    return { button, star };
  });

  function progress() {
    options.forEach(({ button, star }, i) => {
      star.classList.toggle('pt-current', i === party.index);
      star.classList.toggle('pt-won', won.has(i));
      if (i === party.index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
      write(button.querySelector('small'), won.has(i) ? '3 grins' : '');
    });
    write(el('number'), 'Cake ' + (party.index + 1) + ' of ' + cakes.length);
    write(el('name'), party.cake.name);
  }

  function updateCards() {
    const { order, turns } = party.plan;
    cards.forEach(({ tag, label, portrait, badge }, i) => {
      const rank = order.indexOf(i);
      const pass = turns.findIndex(t => t.to === i);
      const received = pass >= 0 && party.turn >= pass + plated;
      const happy = received && turns[pass].grin;
      const face = received ? (happy ? 3 : 0) : rank;
      const src = art[guests[i].art + '-' + face].src;
      if (portrait.src !== src) portrait.src = src;
      const count = party.tilting || party.adjusted ? turns[pass] : null;
      write(label, wish(i, party.cake.goals[i], count));
      write(badge, received ? happy ? '✓' : '!' : ranks[rank]);
      tag.toggleAttribute('data-first', rank === 0);
      tag.toggleAttribute('data-serving', turns[Math.floor(party.turn)]?.from === i);
      tag.toggleAttribute('data-happy', happy);
      tag.toggleAttribute('data-grudge', received && !happy);
    });
  }

  function update() {
    const [phase, hint, cta, keyboard] = instructions(party);
    write(el('phase'), phase);
    write(el('hint'), hint);
    write(go.firstElementChild, cta);
    write(el('keys'), keyboard);
    const disabled = party.running || (!party.preview && !party.tilting);
    if (go.disabled !== disabled) go.disabled = disabled;
    const hideUndo = !party.cuts.length || party.time >= 0;
    if (undo.hidden !== hideUndo) undo.hidden = hideUndo;
    root.toggleAttribute('data-tilt', party.tilting);
    root.toggleAttribute('data-busy', party.time >= 0);
    const stage = party.running || party.done ? 3 : party.cuts.length;
    [...el('step').children].forEach((step, i) => {
      step.toggleAttribute('data-current', stage === i);
      step.toggleAttribute('data-done', stage > i);
    });
    const result = el('result');
    if (result.hidden === party.done) result.hidden = !party.done;
    if (party.done) {
      write(result.firstChild, party.win ? 'Three grins!' : 'Grudge report');
      write(result.lastChild, grudge(party));
    }
    updateCards();
    const reading = party.plan.order.map(i => guests[i].name).join(', ');
    const pieces = party.plan.pieces.map(p => p.size + '% with ' + p.icing.length + ' swirls and ' + p.berries.length + ' berries');
    const angle = party.tilting ? 'Direction ' + Math.round(party.aim.degrees) + '° clockwise from right. ' : '';
    write(el('reading'), phase + '. ' + angle + 'Serving order: ' + reading + '. ' + pieces.join('; '));
  }

  function animate(now) {
    frame = 0;
    if (blocked()) return;
    const dt = Math.min(.1, Math.max(0, now - last) / 1000);
    last = now;
    const before = party.time;
    const running = party.running;
    const turn = party.turn;
    party.tick(dt, motion.checked);
    if (running) {
      if (!motion.checked) {
        if (party.time < rollDuration && Math.floor(before * 12) !== Math.floor(party.time * 12)) {
          sound.roll(Math.floor(party.time * 12));
        }
        party.plan.turns.forEach((t, i) => {
          if (turn < i + plated && party.turn >= i + plated) sound.react(t);
        });
      }
      if (party.done) {
        if (party.win) won.add(party.index);
        progress();
        sound.finish(party.win);
      }
    }
    if (party.done) celebration = motion.checked ? 2 : celebration + dt;
    if (!party.done || running) update();
    table.draw(party, celebration);
    if (party.running || party.stroke < strokeTime || (party.win && celebration < 2)) {
      frame = requestAnimationFrame(animate);
    }
  }

  function paint() {
    if (frame || blocked()) return;
    last = performance.now();
    frame = requestAnimationFrame(animate);
  }

  function resize() {
    table.resize();
    paint();
  }

  function stopDrag() {
    if (!drag) return;
    const { id, previous } = drag;
    drag = null;
    Object.assign(party, previous);
    if (field.hasPointerCapture(id)) field.releasePointerCapture(id);
    paint();
  }

  function reset(index = party.index) {
    stopDrag();
    party = new Party(index);
    if (modal.open) modal.close();
    progress();
    focus();
    paint();
  }

  function panel(kind) {
    stopDrag();
    const help = kind === 'guide', select = kind === 'cakes';
    write(el('heading'), help ? 'Birthday rules' : select ? 'Pick a cake' : 'Party paused');
    el('guide').hidden = !help;
    el('cakes').hidden = !select;
    el('break').hidden = kind !== 'break';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    el('close').focus();
  }

  function cutHere() {
    if (party.slice()) sound.cut();
    paint();
  }

  function confirm() {
    if (party.running || drag) return;
    sound.unlock();
    if (party.done) {
      if (party.win && party.index === cakes.length - 1) panel('cakes');
      else if (party.win) reset(party.index + 1);
      else {
        party.resetGuide();
        focus();
      }
    } else if (party.tilting) {
      celebration = 0;
      party.tilt();
      focus();
    } else cutHere();
    paint();
  }

  function setMotion(value) {
    motion.checked = value;
    root.toggleAttribute('data-still', value);
    paint();
  }
  function mute() {
    if (el('sound').disabled) return;
    sound.toggle();
    el('sound').setAttribute('aria-pressed', String(sound.enabled));
  }
  el('sound').disabled = !window.AudioContext;
  el('sound').setAttribute('aria-pressed', String(sound.enabled));
  el('sound').onclick = mute;
  el('select').onclick = () => panel('cakes');
  el('pause').onclick = () => panel('break');
  el('help').onclick = el('rules').onclick = () => panel('guide');
  el('reset').onclick = el('fresh').onclick = () => reset();
  el('resume').onclick = el('close').onclick = () => modal.close();
  go.onclick = confirm;
  // A tap right after a drag can end without a synthesized click.
  // Consume that tap here so it confirms once, even with instant results.
  go.addEventListener('touchend', e => {
    if (!e.cancelable || e.touches.length || e.changedTouches.length !== 1 || go.disabled || blocked()) return;
    const { clientX, clientY } = e.changedTouches[0];
    if (!go.contains(document.elementFromPoint(clientX, clientY))) return;
    e.preventDefault();
    focus();
    confirm();
  }, { passive: false });
  undo.onclick = () => { stopDrag(); party.undo(); paint(); };
  motion.onchange = () => setMotion(motion.checked);
  prefersStill.addEventListener('change', e => setMotion(e.matches));
  modal.addEventListener('click', e => {
    if (e.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
  });

  // Pointer-opened menus hand Space back to the cake. When opened via
  // Tab, preserve the browser's normal button focus, even on Escape.
  function returnFocus(e) {
    if (!e.detail || !e.target.closest('button') || modal.contains(e.target)) return;
    const open = [modal, history, games].find(dialog => dialog.open);
    if (open) open.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', returnFocus);
  document.querySelector('#history-trigger').addEventListener('click', returnFocus);
  for (const dialog of [modal, history, games]) {
    dialog.addEventListener('close', () => { last = performance.now(); paint(); });
    new MutationObserver(() => { if (dialog.open) stopDrag(); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', () => {
    stopDrag();
    if (document.hidden && party.running && !modal.open && !history.open && !games.open) panel('break');
    last = performance.now();
    paint();
  });
  window.addEventListener('blur', stopDrag);

  function point(e) {
    const b = table.point(e);
    const moved = Math.hypot(b.x - drag.a.x, b.y - drag.a.y) > .12;
    party.point(drag.a, b, moved);
    paint();
    return moved;
  }
  field.addEventListener('pointerdown', e => {
    if (!e.isPrimary || drag || e.button !== 0 || blocked() || party.time >= 0) return;
    e.preventDefault();
    sound.unlock();
    focus();
    field.setPointerCapture(e.pointerId);
    const { guide, preview, plan, aim, adjusted, path } = party;
    drag = { id: e.pointerId, a: table.point(e), previous: { guide, preview, plan, aim, adjusted, path } };
  });
  field.addEventListener('pointermove', e => {
    if (e.pointerId === drag?.id) point(e);
  });
  field.addEventListener('pointerup', e => {
    if (e.pointerId !== drag?.id) return;
    if (blocked()) return stopDrag();
    const moved = point(e);
    drag = null;
    if (moved && !party.tilting) cutHere();
  });
  for (const event of ['pointercancel', 'lostpointercapture']) {
    field.addEventListener(event, e => { if (e.pointerId === drag?.id) stopDrag(); });
  }

  root.addEventListener('pointerdown', () => root.removeAttribute('data-tab'), true);
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey ||
        history.open || games.open || document.hidden) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') root.toggleAttribute('data-tab', true);
    if (modal.open) {
      if (!e.repeat && (key === 'p' || key === '?')) modal.close();
      if (!e.repeat && key === 'r') reset();
      return;
    }
    const action = key === ' ' || key === 'enter';
    if (action && e.target.closest?.('button,a,input')) {
      if (e.repeat) e.preventDefault();
      return;
    }
    if (!action && !keys.has(key) && !['?', 'p', 'escape', 'z', 'r', 'm'].includes(key)) return;
    e.preventDefault();
    if (e.repeat && !keys.has(key)) return;
    if (key === 'r') reset();
    else if (key === '?') panel('guide');
    else if (key === 'p' || key === 'escape') panel('break');
    else if (key === 'm') mute();
    else if (action) confirm();
    else if (!drag && party.time < 0) {
      focus();
      if (key === 'z') party.undo();
      else party.move(...keys.get(key));
      paint();
    }
  });

  progress();
  update();
  resize();
  setMotion(prefersStill.matches);
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  observer.observe(el('guests'));
  window.addEventListener('resize', resize);
}
