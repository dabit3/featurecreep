import { advise, chambers, deal, Reading } from './reading.js';
import { shortcut } from './keys.js';
import { chimes } from './chimes.js';

const asset = name => new URL(`./${name}.webp`, import.meta.url).href;
const gold = amount => amount.toLocaleString('en-US');

function guidance(game) {
  const { pair, sizes, possible } = advise(game.chamber.spans, game.rows);
  const remaining = `Possible hiding places: ${possible.join(' · ')}`;
  if (possible.length === 1) return [
    'One urn remains',
    'Every other urn contradicts a revealed mask. Claim now; there’s no reason to pay for another clue.',
    remaining,
  ];
  if (!pair) {
    if (game.paid) return [
      'The clues are spent',
      'These hiding places give the same answers to all three questions. You’ll have to guess.',
      remaining,
    ];
    const text = sizes.length === 1
      ? 'It cannot separate the remaining urns. Keep the full prize at stake.'
      : `It splits the remaining urns into groups of ${sizes.join(' and ')}. ${Math.max(...sizes) === 1
        ? 'Pay half for certainty, or risk a full-prize guess.'
        : 'Even if you pay, you might still have to guess.'}`;
    return ['The last mask', text, remaining];
  }
  const [a, b] = pair;
  const { spans } = game.chamber;
  const mid = (spans[a - 1] + spans[b - 1]) / 2;
  const left = possible.filter(n => spans[n - 1] < mid);
  const right = possible.filter(n => spans[n - 1] > mid);
  if (!left.length || !right.length) return [
    'Ask about any pair',
    'The veiled clue already splits the last two urns. One more question will reveal it for free.',
    remaining,
  ];
  const reason = `The crown must be closer to ${a} if it’s in ${left.join(', ')}, or closer to ${b} if it’s in ${right.join(', ')}.`;
  const verdict = game.rows.length
    ? `With the veiled clue, that leaves at most ${Math.max(...sizes)} possible once both masks are known.`
    : 'This is the most even split. Ask again to see which side to keep.';
  return [`Ask about ${a} & ${b}`, `${reason} ${verdict}`, remaining];
}

function prompt(game) {
  const { result, selected, claiming, rows, canUnveil, prize, paid } = game;
  if (result) return [
    result.won ? `You won ${gold(result.prize)} gold!` : `Urn ${result.choice} was empty`,
    `The crown was in urn ${result.crown}. ${result.won ? (paid ? 'Half prize.' : 'Full prize.') : 'No gold this time.'}`,
  ];
  const point = rows.at(-1)?.point;
  if (claiming) {
    const title = selected.length ? `Claim urn ${selected[0]}?` : 'Which urn holds the crown?';
    if (canUnveil) return [title, `Points to ${point}. Claim ${gold(prize)} or unveil for half.`];
    return [title, `Choose one urn for ${gold(prize)} gold. A miss wins nothing.`];
  }
  const pick = ['Choose two urns', 'Choose one more urn', `Ask about urns ${selected.join(' & ')}?`][selected.length];
  if (!rows.length) return [pick, 'Find the crown in 3 questions. Ask again to see a mask.'];
  return [pick, `The oracle points to ${point}. Ask again to unveil mask ${rows.length}.`];
}

export function mountOracle(root) {
  const find = selector => root.querySelector(selector);
  const action = name => find(`[data-or="${name}"]`);
  const sound = chimes();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const history = document.querySelector('#history-dialog');
  const menus = [...root.querySelectorAll('dialog'), history, document.querySelector('#games-menu')];
  const modal = () => menus.find(dialog => dialog.open);
  const day = new Date().toISOString().slice(0, 10);
  const vision = find('.oracle-vision');
  const ray = find('.oracle-ray');
  let game;
  let round;
  let keyboard = false;

  const urns = Array.from({ length: 5 }, (_, i) => {
    const urn = document.createElement('button');
    urn.dataset.urn = i + 1;
    urn.innerHTML = `<span class="oracle-pot"><img src="${asset('urn-' + (i + 1))}" alt="" />
      <i class="oracle-arrow" aria-hidden="true"></i><i class="oracle-treasure" aria-hidden="true"></i></span>
      <span class="oracle-seal">${i + 1}</span>`;
    urn.addEventListener('click', () => select(i + 1));
    find('.oracle-urns').append(urn);
    return urn;
  });

  const rows = Array.from({ length: 3 }, (_, i) => {
    const row = document.createElement('li');
    row.innerHTML = `<span class="oracle-index">0${i + 1}</span><span class="oracle-pair"></span><span class="oracle-mask"></span>`;
    find('.oracle-ledger ol').append(row);
    return row;
  });

  for (const chamber of chambers) {
    const option = document.createElement('button');
    option.dataset.place = chamber.id;
    option.innerHTML = `<span>${chamber.name}</span><small>${gold(chamber.prize)} gold</small>`;
    option.addEventListener('click', () => {
      find('#oracle-chambers').close();
      start(chamber, 0);
    });
    find('.oracle-places').append(option);
  }

  function start(chamber, puzzle) {
    sound.hush();
    round = puzzle;
    game = new Reading(chamber, deal(chamber, puzzle ? day + ':' + puzzle : day));
    root.dataset.chamber = chamber.id;
    action('chambers').querySelector('span').textContent = chamber.name;
    find('#oracle-seed').textContent = `${day} UTC · ${puzzle ? 'Puzzle ' + (puzzle + 1) : 'Daily puzzle'}. Pick a chamber to start its daily puzzle.`;
    for (const option of root.querySelectorAll('[data-place]')) {
      option.setAttribute('aria-current', option.dataset.place === chamber.id ? 'true' : 'false');
    }
    const ruler = find('.oracle-ruler');
    const spans = chamber.spans;
    ruler.replaceChildren();
    const percent = n => (100 * n / spans.at(-1)) + '%';
    ruler.style.setProperty('--step', percent(1));
    urns.forEach((urn, i) => {
      urn.style.left = percent(spans[i]);
      if (!i) return;
      const gap = spans[i] - spans[i - 1];
      const label = document.createElement('span');
      label.style.left = percent(spans[i] - gap / 2);
      label.textContent = gap;
      label.setAttribute('aria-label', `${gap} units between urns ${i} and ${i + 1}`);
      ruler.append(label);
    });
    vision.replaceChildren();
    updateLedger();
    render();
  }

  function updateLedger(revealed) {
    rows.forEach((row, i) => {
      const record = game.rows[i];
      const pair = row.querySelector('.oracle-pair');
      const mask = row.querySelector('.oracle-mask');
      row.classList.toggle('oracle-entered', !!record);
      row.classList.toggle('oracle-latest', i === game.rows.length - 1);
      if (!record) {
        row.removeAttribute('aria-label');
        pair.textContent = 'Question ' + (i + 1);
        mask.textContent = '—';
        return;
      }
      const { point, pair: [a, b] } = record;
      const name = record.mask === 'white' ? 'White' : record.mask === 'black' ? 'Black' : 'Veiled';
      row.setAttribute('aria-label', `Question ${i + 1}: urns ${a} and ${b}, points to ${point}, ${name}`);
      pair.innerHTML = `${a} &amp; ${b} <i>→</i> <b>${point}</b>`;
      mask.innerHTML = record.mask ? `<img src="${asset(record.mask)}" alt="" />${name}` : '<i></i>Veiled';
    });
    if (!revealed) return;
    const face = new Image();
    face.src = asset(revealed.mask);
    face.alt = '';
    const caption = document.createElement('span');
    caption.textContent = `Mask ${game.rows.indexOf(revealed) + 1} · ${revealed.mask}`;
    vision.replaceChildren(face, caption);
  }

  function aim() {
    const pointer = find('.oracle-pointed .oracle-arrow');
    ray.toggleAttribute('hidden', !pointer);
    if (!pointer) return;
    const { x, y } = ray.getBoundingClientRect();
    const star = find('.oracle-sparks').getBoundingClientRect();
    const tip = pointer.getBoundingClientRect();
    const sx = star.x + star.width / 2 - x;
    const sy = star.y + star.height / 2 - y;
    const ex = tip.x + tip.width / 2 - x;
    const ey = tip.y - y;
    const lift = Math.min(Math.abs(sx - ex) * .07, sy * .19, Math.max(0, ey * .28 - 22));
    for (const path of ray.children) {
      path.setAttribute('d', `M${sx} ${sy} C${sx} ${sy - lift}, ${ex} ${ey - lift}, ${ex} ${ey}`);
    }
  }

  function render() {
    const { selected, chamber, rows, possible, claiming, ready, result, prize, paid } = game;
    root.dataset.phase = result ? (result.won ? 'won' : 'miss') : claiming ? 'claim' : 'ask';
    urns.forEach((urn, i) => {
      const n = i + 1;
      const out = chamber === chambers[0] && !possible.includes(n);
      urn.setAttribute('aria-pressed', selected.includes(n));
      urn.setAttribute('aria-label', `Urn ${n}, position ${chamber.spans[i]}${out ? ', ruled out' : ''}`);
      urn.classList.toggle('oracle-pointed', !result && rows.at(-1)?.point === n);
      urn.classList.toggle('oracle-out', out);
      urn.classList.toggle('oracle-crowned', result?.crown === n);
      urn.classList.toggle('oracle-missed', !!result && !result.won && result.choice === n);
      urn.disabled = !!result;
    });
    const [title, subtitle] = prompt(game);
    find('.oracle-prompt strong').textContent = title;
    find('.oracle-prompt span').textContent = subtitle;
    find('.oracle-prize small').textContent = result ? 'Winnings' : paid ? 'Half prize' : 'Prize';
    find('.oracle-prize strong').textContent = gold(result ? result.prize : prize);
    action('confirm').disabled = !ready;
    action('confirm').textContent = claiming ? `Claim · ${paid ? 50 : 100}%` : 'Ask Oracle';
    action('claim').textContent = claiming ? 'Back' : 'Claim';
    action('claim').hidden = !!result || rows.length === 3;
    action('unveil').hidden = !game.canUnveil;
    for (const name of ['hint', 'confirm']) action(name).hidden = !!result;
    for (const name of ['again', 'new', 'next']) action(name).hidden = !result;
    aim();
  }

  function select(n) {
    if (game.result) return;
    game.select(n);
    sound.play('urn', n);
    render();
  }

  function confirm() {
    if (!game.ready) return;
    game.confirm();
    if (game.result) {
      vision.replaceChildren();
      sound.play(game.result.won ? 'win' : 'miss');
    } else {
      const previous = game.rows.at(-2);
      sound.play('ask', previous?.mask);
      updateLedger(previous);
    }
    render();
  }

  function perform(name) {
    if (name === 'close') return modal()?.close();
    if (name === 'retry' || name === 'again') return start(game.chamber, round);
    if (name === 'new' || name === 'fresh') {
      modal()?.close();
      start(game.chamber, round + 1);
    } else if (name === 'next') {
      start(chambers[(chambers.indexOf(game.chamber) + 1) % chambers.length], 0);
    } else if (name === 'audio') {
      const on = sound.toggle();
      action(name).setAttribute('aria-pressed', on);
      const label = on ? 'Mute' : 'Unmute';
      action(name).title = label;
      action(name).setAttribute('aria-label', label);
    } else if (name === 'confirm') {
      confirm();
    } else if (name === 'claim') {
      game.toggleClaim();
      render();
    } else if (name === 'unveil' && game.canUnveil) {
      game.unveil();
      updateLedger(game.rows[2]);
      sound.play('unveil', game.rows[2].mask);
      render();
    } else if (['chambers', 'pause', 'help', 'hint'].includes(name)) {
      if (name === 'hint') {
        if (game.result) return;
        const [title, reason, possible] = guidance(game);
        find('#oracle-advice').textContent = title;
        find('#oracle-hint p').textContent = reason;
        find('.oracle-possible').textContent = possible;
      }
      find('#oracle-' + name).showModal();
    }
  }

  root.querySelectorAll('[data-or]').forEach(button => {
    button.addEventListener('click', () => perform(button.dataset.or));
  });
  // Closing a dialog restores its trigger, so keep that trigger's input mode.
  document.addEventListener('pointerdown', () => {
    if (!modal()) keyboard = false;
  }, true);
  document.addEventListener('keydown', event => {
    const open = modal();
    if (event.key === 'Tab' && !open) keyboard = true;
    const key = shortcut(event);
    if (!key) return;
    if (open) {
      if (open === find('#oracle-' + key)) {
        event.preventDefault();
        if (!event.repeat) open.close();
      }
      return;
    }
    if (key === 'confirm' && keyboard && event.target.closest('button, a')) {
      if (event.repeat) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    if (typeof key === 'number') {
      keyboard = false;
      select(key);
    } else perform(key);
  });

  function pauseEffects() {
    const paused = !!modal() || document.hidden;
    root.toggleAttribute('data-paused', paused);
    if (paused) sound.hush();
  }
  const watch = new MutationObserver(pauseEffects);
  for (const dialog of menus) watch.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', pauseEffects);
  const reduced = find('#oracle-motion');
  function changeMotion() { root.toggleAttribute('data-still', reduced.checked); }
  function useSystemMotion() { reduced.checked = motion.matches; changeMotion(); }
  reduced.addEventListener('change', changeMotion);
  motion.addEventListener('change', useSystemMotion);
  useSystemMotion();
  start(chambers[0], 0);
  new ResizeObserver(aim).observe(find('.oracle-court'));
}
