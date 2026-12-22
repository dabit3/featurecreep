import { advance, honk, newDrive, Rewind, routes } from './drive.js';
import { controls } from './controls.js';
import { loadArt, Scene } from './scene.js';
import { Guide } from './guide.js';
import { Sound } from './sound.js';

export async function mountKnit(root) {
  const guide = new Guide(root);
  const p = guide.parts;
  const sound = new Sound();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new Scene(p.road, await loadArt());
  let s, rewind;
  let then = performance.now();
  let idle = 0;
  let end = 0;
  let dirty = true;
  let motion = !reduced.matches;
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const blocked = () => document.hidden || history.open || games.open || p.menu.open;
  const input = controls(root, play, blocked);

  function restart(stage) {
    input.clear();
    sound.quiet();
    s = newDrive(stage);
    rewind = new Rewind();
    guide.route(s);
    end = idle = 0;
    dirty = true;
  }

  function play(action) {
    if (action === 'undo' && rewind.frames.length) {
      input.clear();
      sound.quiet();
      s = rewind.undo(s);
      end = 0;
      dirty = true;
    } else if (action === 'retry') {
      restart(s.stage);
    } else if (action === 'honk' && (s.mode === 'ready' || s.mode === 'drive')) {
      rewind.record(s, true);
      honk(s);
      sound.horn(s.ice);
      dirty = true;
    } else if (action === 'gas' && s.mode === 'ready') {
      rewind.record(s);
      advance(s, input.read(), .001);
      then = performance.now();
    } else if (action === 'pause' || action === 'help') {
      menu(action);
    }
  }

  function menu(page) {
    input.clear();
    sound.quiet();
    p.heading.textContent = { help: 'How to drive', pause: 'Pit stop', routes: 'Scenic routes' }[page];
    p.options.hidden = page !== 'pause';
    p.rules.hidden = page !== 'help';
    p.choices.hidden = page !== 'routes';
    p.resume.textContent = s.mode === 'drive' ? 'Resume' : 'Back to the road';
    [...p.choices.children].forEach((choice, i) => {
      if (i === s.stage) choice.setAttribute('aria-current', 'true');
      else choice.removeAttribute('aria-current');
    });
    p.menu.returnValue = '';
    if (!p.menu.open) p.menu.showModal();
    p.menu.scrollTop = 0;
  }

  for (const [i, route] of routes.entries()) {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = 'route-' + i;
    button.className = 'kr-stitch';
    const name = document.createElement('strong');
    name.textContent = (i + 1) + '. ' + route.name;
    const tip = document.createElement('small');
    tip.textContent = route.length + ' m · ' + route.tip;
    button.append(name, tip);
    p.choices.append(button);
  }
  p.menu.addEventListener('close', () => {
    const choice = p.menu.returnValue;
    if (choice === 'retry') restart(s.stage);
    if (choice === 'reset') restart(0);
    if (choice.startsWith('route-')) restart(Number(choice.slice(6)));
    then = performance.now();
  });
  p.menu.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'p' && !event.repeat) {
      event.preventDefault();
      p.menu.close();
    }
  });
  p.sound.addEventListener('click', () => {
    sound.toggle();
    p.sound.setAttribute('aria-pressed', String(sound.enabled));
    p.sound.title = sound.enabled ? 'Mute sound' : 'Enable sound';
  });
  function setMotion(on) {
    motion = on;
    root.classList.toggle('kr-still', !motion);
    p.motion.setAttribute('aria-pressed', String(!motion));
    p.motion.querySelector('span').textContent = motion ? 'Off' : 'On';
    dirty = true;
  }
  setMotion(motion);
  reduced.addEventListener('change', () => setMotion(!reduced.matches));
  p.motion.addEventListener('click', () => setMotion(!motion));
  p.help.addEventListener('click', () => menu('help'));
  p.pause.addEventListener('click', () => menu('pause'));
  p.route.addEventListener('click', () => menu('routes'));
  p.switch.addEventListener('click', () => menu('routes'));
  p.undo.addEventListener('click', () => play('undo'));
  p.back.addEventListener('click', () => play('undo'));
  p.again.addEventListener('click', () => restart(s.stage));
  p.next.addEventListener('click', () => restart((s.stage + 1) % routes.length));
  for (const trigger of [document.querySelector('#history-trigger'), root.querySelector('.games-button')]) {
    trigger.addEventListener('click', () => sound.quiet());
  }
  window.addEventListener('blur', () => {
    if (!blocked() && s.mode === 'drive') menu('pause');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    input.clear();
    sound.quiet();
    if (s.mode === 'drive' && !games.open && !history.open) menu('pause');
  });
  new ResizeObserver(() => {
    scene.resize();
    dirty = true;
  }).observe(p.road);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min((now - then) / 1000, .15));
    then = now;
    if (!blocked()) {
      if (s.mode === 'drive') {
        const beat = Math.floor(s.beat);
        const sleeves = s.sleeves.length;
        rewind.record(s);
        advance(s, input.read(), dt);
        sound.sync(s, beat, sleeves);
        if (s.mode !== 'drive') input.clear();
        dirty = true;
      } else if (s.mode === 'ready') {
        idle += dt;
        if (s.horn > 0) {
          s.horn = Math.max(0, s.horn - dt);
          dirty = true;
        }
        if (motion && Math.floor(idle * 24) !== Math.floor((idle - dt) * 24)) dirty = true;
      } else if (motion && end < (s.mode === 'won' ? 4 : .5)) {
        end += dt;
        dirty = true;
      }
    }
    if (!dirty) return;
    dirty = false;
    scene.paint(s, motion, idle, end);
    guide.update(s, Boolean(rewind.frames.length));
  }
  restart(0);
  p.loading.hidden = true;
  frame(performance.now());
}
