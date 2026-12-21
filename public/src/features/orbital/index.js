import { Crossing, WELDS } from './crossing.js';
import { loadArt, paint, lobby } from './scene.js';
import { Sound } from './sound.js';

export async function mountOrbital(section) {
  const get = id => section.querySelector('#or-' + id);
  const canvas = get('sky');
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas unavailable');
  const guide = get('guide');
  const sound = new Sound();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const start = get('start'), weld = get('weld'), retry = get('retry');
  const hud = get('hud'), controls = get('controls'), result = get('result');
  const command = get('command'), call = get('call');
  const zone = get('zone'), needle = get('needle');
  const speed = get('speed'), score = get('score'), count = get('count');
  const marker = get('line').firstElementChild;
  let art, run, last, width, height, requested = false;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const density = Math.min(devicePixelRatio, 2.5, Math.sqrt(3_000_000 / (width * height)));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    c.setTransform(density, 0, 0, density, 0, 0);
    draw();
  }

  function draw() {
    if (run) paint(c, art, run, width, height, motion.matches);
    else if (!motion.matches) lobby(c, width, height, performance.now() / 1000);
    else c.clearRect(0, 0, width, height);
  }

  function station() {
    run = null;
    start.querySelector('span').textContent = 'Start crossing';
    section.dataset.scene = 'station';
    hud.hidden = controls.hidden = result.hidden = get('pause').hidden = true;
    get('departure').hidden = false;
    start.focus({ preventScroll: true });
    draw();
  }

  function depart(express = false) {
    if (!art) {
      requested = true;
      start.querySelector('span').textContent = 'Boarding…';
      return;
    }
    run = new Crossing(express);
    last = performance.now();
    section.dataset.scene = 'journey';
    get('departure').hidden = result.hidden = true;
    hud.hidden = controls.hidden = get('pause').hidden = false;
    score.textContent = '0';
    count.textContent = '0 / ' + WELDS;
    sound.whistle();
    update();
    draw();
  }

  function finish() {
    const won = run.phase === 'docked';
    section.dataset.scene = 'result';
    get('pause').hidden = controls.hidden = true;
    get('cause').textContent = won ? 'Cinder Station' : run.reason;
    result.querySelector('h2').textContent = won ? 'All aboard safely' : 'Now a spacecraft';
    result.querySelector('p').textContent = won
      ? run.perfect + ' perfect welds  ·  ' + run.points + ' points  ·  ' + Math.round(run.time) + ' seconds'
      : run.welds + ' of ' + WELDS + ' welds. ' + (run.reason === 'Missing rail'
        ? 'The engine ran out of track.' : 'Wait for the needle to enter green.');
    retry.textContent = won ? (run.express ? 'Run express again' : 'Try the express') : 'Retry crossing';
    result.hidden = false;
    if (won) sound.whistle();
    else sound.launch();
  }

  function guidebook(pause = false) {
    if (document.querySelector('dialog[open]')) return;
    get('guide-heading').textContent = pause ? 'Line paused' : 'How to play';
    guide.querySelector('.or-ticket').textContent = pause ? 'Resume' : 'Got it';
    get('reset').hidden = !run;
    guide.showModal();
  }

  function strike() {
    if (run?.phase !== 'aim') return;
    run.weld();
    if (run.reason) sound.play(186, .13, .57, 0, 'triangle', 67);
    else sound.weld(run.clean);
    if (touch.matches && !motion.matches) navigator.vibrate?.(run.reason ? 65 : 18);
    score.textContent = run.points.toLocaleString();
    count.textContent = run.welds + ' / ' + WELDS;
    update();
    draw();
  }

  function update() {
    const { phase, position, fit } = run;
    marker.style.width = run.progress * 100 + '%';
    const kmh = phase === 'docked' ? 0 : Math.round(run.speed * 252);
    if (speed.textContent !== String(kmh)) speed.textContent = kmh;
    if (!result.hidden) return;
    if (phase === 'flight' || phase === 'docked') return finish();
    const aiming = phase === 'aim';
    const aligned = aiming && fit.aligned;
    if (weld.dataset.phase !== phase) {
      weld.dataset.phase = phase;
      weld.setAttribute('aria-disabled', String(!aiming));
      const prompt = {
        return: [run.clean ? 'Perfect weld!' : 'Rail secured', '+' + (100 + run.streak * 50) + ' pts'],
        lift: ['Robots recycling track', 'Lifting rails'],
        aim: [touch.matches ? 'Tap in the green zone' : 'Weld when the needle is in green', 'Weld'],
        broken: ['Misaligned rail', 'Brace for launch'],
        brake: ['All rails secured', 'Arriving at Cinder'],
      };
      call.textContent = prompt[phase][0];
      command.textContent = prompt[phase][1];
    }
    if (aiming) {
      zone.style.left = (1 + fit.target - fit.tolerance) * 50 + '%';
      zone.style.width = fit.tolerance * 100 + '%';
      needle.style.left = (1 + fit.needle) * 50 + '%';
      if (aligned && weld.dataset.fit !== 'aligned') sound.play(784, .07, .24);
      const hint = run.end - position < .34 ? 'Last chance! Weld in green' :
        touch.matches ? 'Tap in the green zone' : 'Weld when the needle is in green';
      if (call.textContent !== hint) call.textContent = hint;
    } else if (phase === 'lift') {
      zone.style.left = (1 + fit.target - fit.tolerance) * 50 + '%';
      zone.style.width = fit.tolerance * 100 + '%';
      needle.style.left = (1 + fit.needle) * 50 + '%';
    }
    const state = aligned ? 'aligned' : 'open';
    if (weld.dataset.fit !== state) weld.dataset.fit = state;
  }

  function frame(now) {
    const dt = Math.max(0, Math.min(.15, (now - last) / 1000));
    last = now;
    if (!document.hidden && !document.querySelector('dialog[open]')) {
      if (run) {
        const before = Math.floor(run.position * 6);
        for (let left = dt; left > 0; left -= 1 / 120) run.step(Math.min(left, 1 / 120));
        if (before !== Math.floor(run.position * 6)) sound.clack();
        update();
        draw();
      } else if (!motion.matches) draw();
    }
    requestAnimationFrame(frame);
  }

  start.disabled = false;
  start.onclick = () => depart();
  retry.onclick = () => depart(run.express || run.phase === 'docked');
  get('home').onclick = station;
  get('pause').onclick = () => guidebook(true);
  get('help').onclick = () => guidebook();
  get('sound').onclick = () => get('sound').setAttribute('aria-pressed', String(sound.toggle()));
  get('reset').onclick = () => {
    guide.close();
    depart(run.express);
  };
  guide.addEventListener('close', () => { last = performance.now(); });
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (document.hidden && run && result.hidden) guidebook(true);
  });
  window.addEventListener('resize', resize);
  motion.addEventListener('change', draw);
  section.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !run || !result.hidden ||
      event.target.closest('header, dialog') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    strike();
  });
  weld.addEventListener('click', event => { if (event.detail === 0) strike(); });
  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return;
    // A closed dialog restores focus to its opener. Space still runs the welder;
    // Enter continues to activate the focused navigation control.
    if (event.code === 'Space' && run && result.hidden) {
      event.preventDefault();
      if (!event.repeat) strike();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyM') get('sound').click();
    else if (event.key === '?') guidebook();
    else if (event.key === 'Escape' && run && result.hidden) guidebook(true);
    else if (event.code === 'KeyR' && run) depart(run.express);
    else if (event.code === 'Space' || event.key === 'Enter') {
      if (event.target.closest('a,button') && event.target !== weld) return;
      event.preventDefault();
      if (!run) depart();
      else if (!result.hidden) retry.click();
      else strike();
    }
  });
  resize();
  art = await loadArt();
  last = performance.now();
  if (requested) depart();
  requestAnimationFrame(frame);
}
