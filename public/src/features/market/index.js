import { advanceGauge, Exchange, laws, MIN_HOLD_MS, PULLS, SUPPLY, GOAL, VENT, unitsAt } from './exchange.js';
import { Scene, loadArt } from './scene.js';
import { Sound } from './sound.js';

const money = amount => '$' + amount.toLocaleString('en-US');
const symbols = [
  'M3 8c0 4 4 9 13 9s13-5 13-9M3 17q13 15 26 0M3 25q13 9 26 0M20 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  'M6 3h20M6 29h20M9 3c0 11 6 9 6 13s-6 2-6 13M23 3c0 11-6 9-6 13s6 2 6 13M11 9h10M12 26h8',
  'M2 21h28M4 26l3-5M11 26l3-5M18 26l3-5M25 26l3-5M12 9h17v9H12zM4 11h4M1 16h7M21 4h8',
];

function quote(law, i) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'pm-row';
  row.innerHTML = `<span class="pm-asset">
    <svg aria-hidden="true" viewBox="0 0 32 32"><path d="${symbols[i]}"/></svg>
    <b>${law.name}<small></small></b>
  </span><span></span><span></span><span></span>`;
  return row;
}

const conditions = [
  ['Stable orbit', 'Clouds separating', 'Moons drifting away', 'Moons unbound'],
  ['Normal time', 'Rings losing time', 'Orbits stalling', 'Time frozen'],
  ['Steady winds', 'Winds rising', 'Storms accelerating', 'Runaway storms'],
];

export async function mountMarket(root) {
  const el = id => root.querySelector('#pm-' + id);
  const sky = el('sky');
  const mine = el('mine');
  const sell = el('sell');
  const tap = el('tap');
  const readout = el('readout');
  const pressure = el('pressure');
  const clock = el('time');
  const sound = new Sound();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let game = new Exchange();
  let input = null;
  let displayedAt = 0;
  let noticeTimer;
  let best = 0;
  try {
    best = Number(localStorage.getItem('market-best')) || 0;
    sound.enabled = localStorage.getItem('market-sound') === 'on';
    tap.checked = localStorage.getItem('market-tap') === 'on';
  } catch { /* The market still opens without persistent storage. */ }

  function save(key, value) {
    try { localStorage.setItem('market-' + key, value); } catch { /* Session only. */ }
  }

  function say(message, tone = '') {
    if (readout.textContent !== message) readout.textContent = message;
    if (readout.dataset.tone !== tone) readout.dataset.tone = tone;
  }

  function announce(message) {
    const notice = el('yield');
    notice.textContent = message;
    notice.hidden = false;
    for (const animation of notice.getAnimations()) {
      animation.currentTime = 0;
      animation.play();
    }
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 1400);
  }

  const rows = laws.map(quote);
  const stubs = Array.from({ length: PULLS }, () => document.createElement('i'));
  el('quotes').append(...rows);
  el('stubs').append(...stubs);
  el('sound').setAttribute('aria-pressed', sound.enabled);
  say('Opening the market…');
  const scene = new Scene(sky, await loadArt());
  scene.resize();

  function showClock() {
    const { index, amendment } = game;
    let label = '';
    if (amendment === 1 || (index === 1 && amendment === null)) {
      const local = scene.worlds[index].time;
      const tenths = Math.floor(Math.abs(local) * 10);
      const minutes = Math.floor(tenths / 600) % 100;
      const seconds = Math.floor(tenths / 10) % 60;
      label = ` ${local < 0 ? '−' : ''}${minutes}:${String(seconds).padStart(2, '0')}`;
      if (!motion.matches) label += '.' + tenths % 10;
    }
    if (clock.textContent !== label) clock.textContent = label;
  }

  function survey() {
    const { index, supply, amendment } = game;
    const law = laws[index];
    const reserve = supply[index];
    const percent = 100 * reserve / SUPPLY;
    el('planet').textContent = law.planet;
    el('condition').textContent = amendment === 1 ? 'Reverse' : laws[amendment]?.rewrite ??
      conditions[index][Math.ceil(3 * (SUPPLY - reserve) / SUPPLY)];
    showClock();
    el('law').textContent = law.name;
    el('percent').textContent = Math.round(percent) + '%';
    el('deposit').firstElementChild.style.width = percent + '%';
  }

  function desk() {
    const { index, supply, bids, next, held, pulls } = game;
    survey();
    el('cash').textContent = money(game.cash);
    el('pulls').textContent = pulls;
    stubs.forEach((stub, i) => stub.classList.toggle('spent', i >= pulls));
    rows.forEach((row, i) => {
      const [asset, price, future, stock] = row.children;
      asset.querySelector('small').textContent = supply[i] ? laws[i].planet : 'Depleted';
      price.textContent = money(bids[i]);
      future.textContent = money(next[i]);
      future.className = next[i] > bids[i] ? 'pm-rise' : next[i] < bids[i] ? 'pm-fall' : 'pm-flat';
      stock.textContent = held[i];
      stock.className = 'pm-held' + (held[i] ? '' : ' empty');
      row.setAttribute('aria-pressed', i === index);
      row.setAttribute('aria-label', `${laws[i].name}, ${laws[i].planet}. ${supply[i]} left.
        Bid ${price.textContent}, next ${future.textContent}. ${held[i]} held.`);
    });
    const max = Math.min(4, supply[index]);
    for (let i = 0; i < 4; i++) {
      const marker = pressure.children[i];
      marker.textContent = max ? Math.min(max, i + 1) : '–';
      marker.classList.toggle('full', max > 0 && i + 1 >= max);
    }
    mine.disabled = !game.canMine;
    mine.querySelector('span').textContent = !supply[index] ? 'Depleted' : tap.checked ? 'Tap to mine' : 'Hold to mine';
    sell.disabled = !game.sale;
    sell.textContent = game.sale ? 'Sell ' + money(game.sale) : 'Sell';
    const trading = game.phase === 'trade';
    el('trade').hidden = el('restart').hidden = !trading;
    el('outcome').hidden = trading;
    if (!trading) return outcome();
    if (!supply[index]) say(held[index] ? 'Sell your stock or pick another law.' : 'Depleted. Pick another law.');
    else if (pulls === 1) say('Last pull. All stock sells at the next bids.');
    else if (held[index]) say(next[index] > bids[index] ? 'Bid rising. Mine again or sell now.' :
      next[index] < bids[index] ? 'Bid falling. Sell before the next pull.' : 'Bid steady. Sell now or mine more.');
    else {
      say(tap.checked ? 'Tap again in green. Red vents the load.' :
        `Release in green for ${max} unit${max === 1 ? '' : 's'}. Red vents the load.`);
    }
  }

  function outcome() {
    const { amendment, phase, cash } = game;
    const won = phase === 'choose';
    const signed = phase === 'signed';
    if (cash > best) {
      best = cash;
      save('best', best);
    }
    el('end-title').textContent = won ? 'Rewrite one law' : signed ? laws[amendment].rewrite : 'Market closed';
    el('summary').textContent = won ? 'Your choice takes effect on every planet.' :
      signed ? laws[amendment].effect + ' Visit the other worlds to see it.' :
      `${money(GOAL - cash)} short. All remaining stock sold. Try mining the highest next bid and releasing in green.`;
    el('decrees').hidden = !won;
    el('again').hidden = won;
    el('visits').hidden = !signed;
    el('launch').hidden = !signed || amendment !== 0;
    el('record').textContent = 'Best balance · ' + money(best);
    el('record').hidden = won;
    el('end-title').focus({ preventScroll: true });
  }

  function visit(i) {
    if (!game.select(i)) return;
    survey();
    visits.forEach((button, j) => button.setAttribute('aria-pressed', j === i));
    if (game.amendment === 0) {
      scene.worlds[i].launch();
      el('launch').textContent = 'Launch test moons';
      el('yield').hidden = true;
    }
  }

  function sign(i) {
    if (!game.rewrite(i)) return;
    visit(i);
    scene.index = i;
    scene.launch(i);
    sound.sign();
    desk();
  }

  const visits = laws.map((law, i) => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.innerHTML = `<b>${law.rewrite}</b><small>${law.effect}</small>`;
    choice.addEventListener('click', () => sign(i));
    el('decrees').append(choice);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = law.planet;
    button.addEventListener('click', () => visit(i));
    el('visits').append(button);
    return button;
  });

  function choose(i, focusMine) {
    if (game.phase === 'signed') return visit(i);
    if (game.phase !== 'trade' || !game.select(i)) return;
    sound.arm();
    sound.note([165, 220, 294][i], .46, .072, 'triangle');
    el('yield').hidden = true;
    desk();
    if (focusMine && game.canMine) mine.focus({ preventScroll: true });
  }

  function cashOut() {
    const proceeds = game.sell();
    if (!proceeds) return;
    sound.arm();
    sound.payout();
    announce('+' + money(proceeds));
    desk();
    if (game.phase === 'trade' && game.canMine) say('Sold. Each pull changes every bid.');
  }

  function begin(source) {
    if (input === 'tap') {
      finish();
      return;
    }
    if (!game.begin(performance.now())) return;
    displayedAt = game.started;
    input = tap.checked || source === 'click' ? 'tap' : source;
    el('yield').hidden = true;
    sell.disabled = true;
    mine.classList.add('engaged');
    pressure.classList.add('engaged');
    mine.querySelector('span').textContent = input === 'tap' ? 'Tap to stop' : 'Release';
    sound.arm();
    sound.pump(0, 0);
    scene.burst = false;
  }

  function finish(cancel = false) {
    if (!game.active) return;
    input = null;
    sound.stop();
    mine.classList.remove('engaged');
    pressure.classList.remove('engaged');
    pressure.style.removeProperty('--position');
    if (cancel) game.cancel();
    const result = game.release(displayedAt);
    desk();
    if (!result) {
      if (!cancel) say(tap.checked ? 'Wait for green before tapping again.' : 'Hold longer. Release in green.');
      return;
    }
    scene.flash = 1;
    scene.burst = !result.units;
    if (result.units) {
      sound.note(110, .48, .12);
      sound.note(392, .35, .068, 'triangle');
      announce(`+${result.units} ${laws[game.index].name.toLowerCase()}`);
      if (navigator.vibrate && !motion.matches) navigator.vibrate(12);
    } else {
      sound.note(72, .67, .075, 'sawtooth');
      announce('Load vented');
      say('Lost the load. Release before red.', 'warn');
    }
  }

  function toggleSound() {
    sound.enabled = !sound.enabled;
    el('sound').setAttribute('aria-pressed', sound.enabled);
    save('sound', sound.enabled ? 'on' : 'off');
    if (sound.enabled) {
      sound.arm();
      sound.note(494, .35, .08);
    } else sound.mute();
  }

  function restart() {
    finish(true);
    game = new Exchange();
    scene.reset();
    el('yield').hidden = true;
    desk();
    mine.focus({ preventScroll: true });
  }

  const confirm = el('confirm');
  function askRestart() {
    if (game.phase !== 'trade') return;
    confirm.returnValue = 'cancel';
    confirm.showModal();
  }
  confirm.addEventListener('close', () => {
    if (confirm.returnValue === 'reset') restart();
  });
  el('guide').addEventListener('click', () => {
    const manual = el('manual');
    manual.showModal();
    manual.querySelector('ol').scrollTop = 0;
  });
  tap.addEventListener('change', () => {
    save('tap', tap.checked ? 'on' : 'off');
    if (game.phase === 'trade') desk();
  });
  el('sound').addEventListener('click', toggleSound);
  el('restart').addEventListener('click', askRestart);
  el('again').addEventListener('click', restart);
  el('launch').addEventListener('click', () => {
    scene.launch(game.index, motion.matches);
    const ready = scene.worlds[game.index].moons.length > 0;
    el('launch').textContent = ready ? 'Launch test moons' : 'Reset test moons';
    if (motion.matches) announce(ready ? 'Test moons ready' : 'Test moons repelled');
    sound.sign();
  });
  rows.forEach((row, i) => row.addEventListener('click', event => choose(i, event.detail > 0)));
  sell.addEventListener('click', cashOut);
  for (const control of [sky, mine]) {
    control.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      control.setPointerCapture(event.pointerId);
      begin(event.pointerId);
    });
    control.addEventListener('pointerup', event => {
      if (input === event.pointerId) finish();
    });
    for (const type of ['lostpointercapture', 'pointercancel']) {
      control.addEventListener(type, event => {
        if (input === event.pointerId || (type === 'pointercancel' && input === 'tap')) finish(true);
      });
    }
    control.addEventListener('contextmenu', event => event.preventDefault());
  }
  mine.addEventListener('click', event => {
    if (!event.detail) begin('click');
  });

  let paused = false;
  let last = performance.now();
  function pause() {
    paused = document.hidden || !!document.querySelector('dialog[open]');
    if (paused) finish(true);
    last = performance.now();
  }
  const observer = new MutationObserver(pause);
  document.querySelectorAll('dialog').forEach(dialog => observer.observe(dialog, { attributeFilter: ['open'] }));
  document.addEventListener('visibilitychange', pause);
  window.addEventListener('blur', () => finish(true));
  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || paused) return;
    if (event.code === 'Space' && (game.phase !== 'trade' ||
        (event.target instanceof HTMLButtonElement && event.target !== mine))) return;
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Space') begin('space');
    else if (event.key === 'Escape') finish(true);
    else if (/^[123]$/.test(event.key)) choose(Number(event.key) - 1, true);
    else if (event.code === 'KeyS') cashOut();
    else if (event.code === 'KeyM') toggleSound();
    else if (event.code === 'KeyR') askRestart();
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space' && input === 'space') finish();
  });

  function draw(now) {
    const dt = Math.min(.08, Math.max(0, now - last) / 1000);
    if (game.active) displayedAt = advanceGauge(displayedAt, now - Math.max(last, game.started));
    last = now;
    let level = game.level(displayedAt);
    if (game.active && level >= VENT) {
      finish();
      level = 0;
    }
    if (game.active) {
      const units = displayedAt - game.started < MIN_HOLD_MS ? 0 : unitsAt(level, game.supply[game.index]);
      const max = Math.min(4, game.supply[game.index]);
      const full = units === max;
      const verb = input === 'tap' ? 'Tap' : 'Release';
      say(full ? `${verb} now!  +${units} ${laws[game.index].name.toLowerCase()}` :
        `${units} / ${max}  ·  ${verb.toLowerCase()} in green`, full ? 'full' : '');
      pressure.style.setProperty('--position', level);
      sound.pump(level, units);
    }
    scene.draw(game, level, dt, motion.matches);
    showClock();
  }
  function frame(now) {
    if (!paused) draw(now);
    requestAnimationFrame(frame);
  }
  new ResizeObserver(() => { scene.resize(); draw(performance.now()); }).observe(sky);
  desk();
  pause();
  frame(last);
}
