import { contract, forecast, hint, initialPlan, limits, newDraw, remaining, rivalJumps, score } from './rules.js';
import { pose, timings } from './motion.js';
import { makeTrack } from './track.js';
import { stadiumSound } from './sound.js';
import { controls } from './controls.js';
import { display } from './display.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export async function mountSilver(root) {
  const get = id => root.querySelector('#slv-' + id);
  const track = await makeTrack(get);
  const ui = display(root, get);
  const sound = stadiumSound();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = get('dialog');
  const state = { results: [], active: null };
  let draw = newDraw();
  let raf, lastTime, frozen;

  function paint() {
    ui.update(state);
    track.render(state);
  }

  function freeze(value) {
    frozen = value;
    sound.pause(value);
    cancelAnimationFrame(raf);
    lastTime = null;
    if (!value && state.active) raf = requestAnimationFrame(frame);
  }

  function launch(bib) {
    stopInput();
    state.mode = bib < 3 ? 'rivals' : 'run';
    state.posted = bib - 1;
    state.tip = null;
    const jump = state.jumps[bib - 1];
    const timing = timings(jump, bib, reduced.matches);
    state.active = { bib, timing, elapsed: 0, pose: pose(jump, 0, timing) };
    freeze(frozen);
    paint();
  }

  function plan() {
    stopInput();
    cancelAnimationFrame(raf);
    state.active = null;
    state.posted = 2;
    state.mode = 'plan';
    state.tip = null;
    state.jumps = [...rivalJumps(state.meet), ...forecast(state.meet, state.plan)];
    paint();
  }

  function next() {
    state.index = state.results.length;
    state.meet = draw[state.index];
    state.plan = initialPlan(state.index, remaining(state.results));
    state.jumps = [...rivalJumps(state.meet), ...forecast(state.meet, state.plan)];
    launch(1);
  }

  function finish() {
    const result = score(state.meet, state.plan);
    state.results.push(result);
    state.mode = 'result';
    state.active = null;
    const { status } = contract(state.results);
    sound.cue(status === 'active' ? (result.place === 2 ? 'silver' : 'miss') :
      status === 'missed' ? 'miss' : status);
    paint();
  }

  function frame(time) {
    if (frozen || !state.active) return;
    const active = state.active;
    const { bib, timing } = active;
    const jump = state.jumps[bib - 1];
    active.elapsed += lastTime === null ? 0 : Math.min(time - lastTime, 100);
    lastTime = time;
    const p = pose(jump, active.elapsed, timing);
    if (p.step > active.pose.step && active.elapsed < timing.lift) sound.cue('step');
    if (active.pose.frame < 13 && p.frame >= 13 && jump.mark !== null) sound.cue('lift');
    active.pose = p;
    if (active.elapsed >= timing.touch && state.posted < bib) {
      state.posted = bib;
      sound.cue(jump.mark === null ? 'foul' : 'sand');
      ui.update(state);
    }
    if (active.elapsed >= timing.end) {
      if (bib === 4) finish();
      else if (bib === 2) plan();
      else launch(bib + 1);
      return;
    }
    track.render(state);
    raf = requestAnimationFrame(frame);
  }

  function settings(page) {
    if (dialog.open && (dialog.dataset.page === page || page === 'pause')) dialog.close();
    else ui.show(page, state);
  }

  function reset() {
    draw = newDraw();
    state.results = [];
    next();
  }

  function undo() {
    if (!state.results.length) return;
    const { start, effort } = state.results.pop();
    state.index = state.results.length;
    state.meet = draw[state.index];
    state.plan = { start, effort };
    dialog.close();
    plan();
  }

  const stopInput = controls(get, track, state, {
    freeze,
    change(start, effort) {
      if (state.mode !== 'plan' || frozen) return;
      state.plan = {
        start: clamp(start, limits.near, limits.far),
        effort: clamp(effort, 0, Math.min(remaining(state.results), limits.effort)),
      };
      state.jumps.splice(2, 2, ...forecast(state.meet, state.plan));
      paint();
    },
    run() {
      if (state.mode === 'plan') launch(3);
      else if (state.mode === 'result') {
        if (contract(state.results).status === 'active') next();
        else reset();
      }
    },
    retry() {
      if (state.mode === 'result') return undo();
      if (state.mode === 'rivals') return;
      if (state.mode === 'plan') state.plan = initialPlan(state.index, remaining(state.results));
      plan();
    },
    undo,
    reset() {
      if (dialog.dataset.page !== 'confirm') return ui.show('confirm', state);
      dialog.close();
      reset();
    },
    hint() {
      if (state.mode !== 'plan') return;
      state.tip = state.tip ? null : hint(state.meet, state.index, remaining(state.results)) ?? { empty: true };
      paint();
    },
    help: () => settings('help'),
    pause: () => settings('pause'),
    sound() {
      const enabled = sound.toggle();
      const label = enabled ? 'Mute' : 'Unmute';
      get('sound').setAttribute('aria-pressed', String(enabled));
      get('sound').setAttribute('aria-label', label);
      get('sound').title = label + ' (M)';
    },
  });
  reduced.addEventListener('change', () => {
    if (!reduced.matches || !state.active) return;
    const { bib } = state.active;
    state.active.timing = timings(state.jumps[bib - 1], bib, true);
    state.active.elapsed = 0;
  });
  next();
}
