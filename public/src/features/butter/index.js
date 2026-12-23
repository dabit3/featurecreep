import { Run, services, step } from './skate.js';
import { scene } from './scene.js';
import { kitchenSound } from './sound.js';
import { controls } from './controls.js';

const misses = {
  wide: ['Slid off the track!', 'Hold left for 1, right for 2.'],
  tight: ['Too tight!', 'Ease off to widen the turn.'],
  melt: ['Melted through!', 'Glide wider to keep the groove cold.'],
  toast: ['Out of time!', 'Push up on the straights.'],
  early: ['Tucked too early!', 'Wait until the needle hits blue.'],
  late: ['Tucked too late!', 'Tuck as the needle enters blue.'],
  miss: ['Missed the plate!', 'Tap in blue to tuck.'],
};

function guidance(run, steer, throttle) {
  const { phase, side, progress, chill } = run;
  if (phase === 'lost') return misses[run.reason];
  if (phase === 'landed') return ['Stuck it!', '★'.repeat(run.stars) + ' · ' + ['Landed', 'Smooth', 'Perfect'][run.stars - 1]];
  if (phase === 'ready') return ['Hold left to start', 'Carve an 8 before the pop!'];
  if (phase === 'spring') return ['Perfect 8!', 'Get ready to tuck in blue.'];
  if (phase === 'flight') {
    if (run.tuck !== null) return ['Tucked!', ''];
    if (Math.abs(run.aim) <= 1) return ['Tuck now!', ''];
    return [run.aim < 0 ? 'Tuck in blue' : 'Too late!', ''];
  }
  const lean = side < 0 ? 'left' : 'right';
  const danger = run.inward / run.service.width;
  if (chill === 0) return ['Groove melted!', 'Too hot to cross. Retry for fresh butter.'];
  if (side < 0 && progress > .84) return ['Switch at center', chill < .5 ? 'Melting! Cross before 0%.' : 'Get ready to hold right.'];
  if (side > 0 && progress < .18) return ['Hold right!', 'Cold crossing! Fresh groove.'];
  if (side > 0 && progress > .87) return ['Here comes the pop!', 'Tuck in blue after launch.'];
  if (danger < -.54 || steer === -side) return ['Hold ' + lean + '!', 'You’re drifting wide.'];
  if (danger > .68 || run.bite > 1.1) return ['Ease off!', 'Briefly release to glide wider.'];
  const title = (side < 0 ? 'Loop 1' : 'Loop 2') + ' · Lean ' + lean;
  if (chill < .45) return [title, 'Melting! Glide wider.'];
  if (throttle) return [title, throttle > 0 ? 'Fast glide · Wider turn' : 'Slow glide · Tighter turn'];
  return [title, side < 0 ? 'Switch right at the crossing.' : 'Finish the 8 through the center.'];
}

function hint(run) {
  if (run.phase === 'lost') return misses[run.reason][1] + ' ' + (run.airborne
    ? 'Watch the needle, not the mouse. Tuck just once in the middle of the blue band.'
    : 'Hold the turn, then briefly release near the top and bottom of each loop. Don’t steer the opposite way until the center.');
  if (run.phase === 'landed') return run.stars === 3
    ? 'Three stars! Try another breakfast service for a warmer rink and a smaller landing window.'
    : 'Stay near the dashes, cross with over 20% chill on each loop and tuck in the middle of the blue band.';
  if (run.phase === 'spring' || run.airborne) return run.tuck === null
    ? 'The toast pops on its own. Watch the red needle: tap the rink or press Space as it reaches the blue band.'
    : 'Your tuck is locked. You’ll touch down in a moment.';
  if (run.phase === 'ready') return run.service === services[0]
    ? 'Start by holding the left arrow through loop 1. When the skates cross the center, switch to the right arrow. The turn happens under your blades.'
    : 'This butter warms quickly. Let go for a quarter second twice on each loop, near the top and the bottom. Keep the center blue.';
  if (run.chill < .2) return 'That cut is nearly liquid. Hold forward to make a fast, wide turn. On your next run, ease off earlier to save chill.';
  if (run.inward < -10) return 'You’re drifting outside the dashes. Hold ' + (run.side < 0 ? 'left' : 'right') + ' and stop accelerating to pull back in.';
  if (run.inward > 15) return 'Your blades are digging in. Release for a beat to drift back out to the dashes, then lean again.';
  return run.side < 0 ? 'Wait until you’re almost at the crossing, then switch to right. The blue groove must still be cold when you hit it.'
    : 'Stay right around 2. Finish through the crossing before the timer runs out, then watch for the blue landing band.';
}

function label(node, text) {
  if (!node.firstChild) node.append(document.createTextNode(''));
  if (node.firstChild.nodeValue !== text) node.firstChild.nodeValue = text;
}

export async function mountButter(root) {
  const get = selector => root.querySelector(selector);
  const stage = await scene(root);
  const sound = kitchenSound();
  const audio = get('#be-sound');
  const order = get('#be-order');
  const orders = get('#be-orders');
  const still = get('#be-still');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  still.checked = reduce.matches;
  reduce.addEventListener('change', () => { still.checked = reduce.matches; });
  const dialogs = [document.querySelector('#history-dialog'), document.querySelector('#games-menu'),
    ...root.querySelectorAll('dialog')];
  const paused = () => document.hidden || dialogs.some(dialog => dialog.open);
  const input = controls(root, paused, stage.middle, act);
  const steer = root.querySelectorAll('[data-lean]');
  const jump = get('#be-jump'), again = get('#be-again'), next = get('#be-next');
  const timing = get('#be-timing'), needle = timing.querySelector('b'), target = timing.querySelector('i');
  const chill = get('#be-chill strong'), timer = get('#be-time strong');
  const gauges = get('.be-gauges');
  const cold = get('#be-chill i'), toast = get('#be-time i');
  const prompt = get('#be-call'), tip = get('#be-tip');
  let run, last = 0, clock = 0, remainder = 0;

  const menu = services.map((service, index) => {
    const button = document.createElement('button');
    const seconds = document.createElement('small');
    seconds.textContent = service.seconds + 's';
    button.append(service.name, seconds);
    button.addEventListener('click', () => {
      orders.close();
      if (run.service !== service) reset(index);
    });
    get('#be-list').append(button);
    return button;
  });

  function reset(index) {
    input.release();
    run = new Run(services[index]);
    last = remainder = 0;
    label(get('#be-order span'), run.service.name);
    order.setAttribute('aria-label', 'Breakfast service: ' + run.service.name);
    menu.forEach((item, i) => item.setAttribute('aria-current', String(i === index)));
    label(next, index === services.length - 1 ? 'Services' : 'Next service');
    target.style.left = (run.service.target - run.service.margin) * 100 + '%';
    target.style.width = run.service.margin * 200 + '%';
    buttons();
    update();
    stage.draw(run, clock, still.checked);
  }

  function buttons() {
    const flying = run.phase === 'flight';
    const skating = run.phase === 'ready' || run.phase === 'skate';
    for (const button of steer) button.hidden = !skating;
    jump.hidden = run.finished || skating;
    label(jump.querySelector('span'), flying ? (run.tuck === null ? 'Tuck' : 'Tucked') : 'Pop!');
    jump.disabled = run.tuck !== null;
    next.hidden = run.phase !== 'landed';
    again.hidden = !run.finished;
    timing.hidden = !flying;
    gauges.toggleAttribute('data-flying', flying || run.phase === 'spring');
    prompt.toggleAttribute('data-won', run.phase === 'landed');
    tip.hidden = flying;
    get('#be-break').disabled = run.finished;
  }

  function update() {
    const [call, advice] = guidance(run, input.steer, input.throttle);
    label(prompt, call);
    label(tip, advice);
    label(chill, Math.ceil(run.chill * 100) + '%');
    label(timer, run.spring || run.reason === 'toast' ? 'POP!' : (Math.ceil(run.remaining * 10) / 10).toFixed(1) + 's');
    cold.style.transform = 'scaleX(' + run.chill + ')';
    toast.style.transform = 'scaleX(' + (run.spring ? 0 : run.remaining / run.service.seconds) + ')';
    chill.parentElement.toggleAttribute('data-warm', run.chill < .45);
    if (run.phase === 'flight') {
      needle.style.left = (run.tuck ?? run.flight) * 100 + '%';
      jump.toggleAttribute('data-hit', Math.abs(run.aim) <= 1);
    } else jump.removeAttribute('data-hit');
    sound.update(run);
  }

  function act(action) {
    if (paused()) return;
    const index = services.indexOf(run.service);
    if (action === 'sound' && !audio.hidden) {
      const enabled = sound.toggle();
      audio.setAttribute('aria-pressed', String(enabled));
      audio.setAttribute('aria-label', enabled ? 'Mute' : 'Unmute');
      audio.title = (enabled ? 'Mute' : 'Unmute') + ' (M)';
      sound.update(run);
    } else if (action === 'retry' || action === 'again' || (run.finished && action === 'action')) {
      reset(index);
    } else if (action === 'next' && index < services.length - 1) {
      reset(index + 1);
    } else if (action === 'order' || action === 'next') {
      orders.showModal();
    } else if (action === 'info') {
      get('#be-guide').dataset.opener = action;
      get('#be-guide').showModal();
    } else if (action === 'hint' || action === 'break') {
      if (run.finished && action === 'break') return;
      const panel = get('#be-note');
      panel.dataset.opener = action;
      label(get('#be-note-title'), action === 'hint' ? 'Skating tip' : 'Paused');
      label(get('#be-note p'), action === 'hint' ? hint(run) : run.service.name + ' · ' + prompt.textContent);
      label(get('#be-note button'), run.finished || run.phase === 'ready' ? 'Back' : 'Resume');
      panel.showModal();
    } else if (run.phase === 'ready' || action === 'action' || action === 'press') {
      const { phase, tuck } = run;
      run.action();
      if (phase === 'ready') last = performance.now();
      if (phase !== run.phase) sound.cue(run.phase);
      if (run.tuck !== tuck) sound.cue('tuck');
      buttons();
      update();
    }
  }

  for (const name of ['sound', 'retry', 'break', 'info', 'hint', 'order', 'again', 'next']) {
    get('#be-' + name).addEventListener('click', () => act(name));
  }
  if (!window.AudioContext) audio.hidden = true;
  function syncPause() {
    last = 0;
    input.release();
    sound.pause(paused());
  }
  const modal = new MutationObserver(syncPause);
  for (const dialog of dialogs) modal.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', syncPause);

  function advance(dt) {
    const { phase, cross, remaining } = run;
    remainder += dt;
    while (remainder >= step && !run.finished) {
      run.tick(input.steer, input.throttle);
      remainder -= step;
    }
    if (run.phase !== phase) {
      input.release();
      buttons();
      if (run.reason === 'toast') sound.cue('toast');
      sound.cue(run.phase);
    } else if (run.cross !== cross) sound.cue('cross');
    else if (Math.ceil(run.remaining) !== Math.ceil(remaining)) sound.cue('tick');
    update();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused()) return;
    const idle = run.finished || run.phase === 'ready';
    if (last && idle && (still.checked || run.phase === 'lost' || now - last < 1000 / 24)) return;
    const dt = last ? Math.min(.12, Math.max(0, now - last) / 1000) : 0;
    last = now;
    clock += dt;
    if (!idle) advance(dt);
    stage.draw(run, clock, still.checked);
  }

  stage.resize();
  reset(0);
  const layout = new ResizeObserver(() => {
    stage.resize();
    stage.draw(run, clock, still.checked);
  });
  layout.observe(get('#be-stage'));
  layout.observe(get('.be-dish'));
  requestAnimationFrame(frame);
}
