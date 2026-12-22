import { charts } from './voyage.js';

const numerals = ['I', 'II', 'III'];
const trouble = {
  shoal: 'Pip caught a rock.',
  wax: 'The seal tipped the boat.',
  splash: 'The current swamped Pip.',
  turn: 'That turn was too tight.',
};

function directions(game, steady) {
  if (game.phase === 'home') return [
    'Pip made it home dry!',
    game.index < charts.length - 1 ? 'A longer river awaits on the next chart.' : 'Three charts to master. Try for all the gold.',
    game.index < charts.length - 1 ? 'Next voyage' : 'Sail again',
  ];
  if (game.phase === 'wet') return [
    trouble[game.impact],
    game.bend ? 'Hold steady through every red mark.' : 'Take wide turns around rocks and wax.',
    'Try again',
  ];
  if (game.phase === 'sail') {
    const risky = game.bend.hazards.length > game.nextHazard;
    return [
      risky ? (steady ? 'Nice and steady…' : 'Steady through the red marks!') : 'Smooth sailing from here.',
      risky ? 'Hold the chart or Space to slow the boat.' : 'Let go to sail at full speed.',
      steady ? 'Steady…' : 'Hold steady',
    ];
  }
  if (game.phase === 'write') return ['', '', 'Set sail'];
  if (game.impact) return ['Rough water ahead…', 'The boat is heading for trouble.'];
  if (game.landed) return ['Almost home…', 'The pier is in sight.'];
  if (game.stalled) return ['Pip ran aground!', 'Sign your name to float the boat again.'];
  if (!game.ink) return ['Out of ink!', 'Sign your name to refill the pen.'];
  if (game.level < .25) return ['The pen is running low.', 'Sign now or draw until the ink runs out.'];
  if (game.phase === 'draw') return [
    game.signatures.length ? 'Follow the river home.' : 'Keep Pip high and dry.',
    'Draw ahead. Avoid rocks and wax seals.',
  ];
  return ['Draw a river to bring Pip home dry.', 'Drag the nib or use the arrow keys. Sign to refill.'];
}

export function legend(root, reset) {
  const el = id => root.querySelector('#sr-' + id);
  const name = el('name'), book = el('book'), seal = el('seal'), action = el('action');
  const drops = root.querySelectorAll('#sr-cargo i');
  const buttons = charts.map((chart, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    const text = document.createElement('small');
    text.textContent = 'Voyage ' + numerals[index] + ' · ' + (index + 1) + (index ? ' refills' : ' refill');
    button.append(text, chart.name);
    button.onclick = () => { book.close(); reset(index); };
    el('charts').append(button);
    return button;
  });

  function panel(mode, game) {
    const choose = mode === 'choose';
    el('heading').textContent = choose ? 'Choose a voyage' : mode === 'help' ? 'How to play' : 'Voyage paused';
    el('charts').hidden = !choose;
    el('guide').hidden = choose;
    el('resume').hidden = mode !== 'pause';
    buttons.forEach((button, i) => {
      if (game.index === i) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    book.showModal();
    book.scrollTop = 0;
  }

  let previous, percent;
  function update(game, { steady, preview, draft }) {
    const level = Math.ceil(game.level * 100);
    if (level !== percent) {
      el('ink').style.transform = 'scaleX(' + level / 100 + ')';
      el('percent').firstChild.data = level + '%';
      el('reservoir').toggleAttribute('data-low', level < 25);
      percent = level;
    }
    const { phase, index, gold, impact } = game;
    const writing = phase === 'write';
    const stamp = [phase, index, game.signatures.length, gold.size, impact, !!game.landed, !!game.stalled,
      steady, !!game.ink, game.level < .25, game.nextHazard, !!preview, !!draft.length, !!name.value].join();
    if (stamp === previous) return;
    previous = stamp;
    root.dataset.phase = phase;
    el('number').textContent = 'Voyage ' + numerals[index] + ' / III';
    el('place').textContent = charts[index].name;
    el('gold').textContent = gold.size + '/3';
    drops.forEach((drop, i) => drop.classList.toggle('sr-found', i < gold.size));
    el('fur').textContent = phase === 'wet' ? 'Wet fur' : 'Dry fur';
    seal.hidden = !game.ended;
    if (game.ended) {
      seal.querySelector('strong').textContent = phase === 'wet' ? 'Splashed!' : 'Home & dry';
      const count = game.signatures.length;
      seal.querySelector('span').textContent = phase === 'wet' ? 'Poor Pip!' :
        count + (count === 1 ? ' signature' : ' signatures') + ' · ' + gold.size + '/3 gold';
    }
    for (const id of ['write', 'type', 'edit']) el(id).hidden = !writing;
    for (const id of ['cargo', 'instruction']) el(id).hidden = writing;
    if (writing) {
      el('note').textContent = preview ? (preview.hazards.length ? 'Hold steady at red marks.' : 'A gentle course. Ready to sail!') :
        name.value ? 'Use letters A to Z.' : draft.length ? 'Try a clear, sweeping stroke.' : 'Nothing is saved.';
    }
    const [cue, tip, label = 'Sign & refill'] = directions(game, steady);
    el('cue').textContent = cue;
    el('tip').textContent = tip;
    el('label').textContent = label;
    el('key').textContent = writing ? 'Enter' : 'Space';
    action.disabled = writing ? !preview : !game.ended && !!(impact || game.landed);
    action.toggleAttribute('data-held', steady);
  }
  return { el, name, book, action, panel, update };
}
