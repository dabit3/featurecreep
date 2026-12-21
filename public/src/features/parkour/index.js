import { Journey, routes, stride } from './journey.js';
import { loadArt, makeView } from './view.js';
import { carAudio } from './audio.js';

function readBest({ sky }) {
  try { return Number(localStorage.getItem('parkour:' + sky)) || 0; }
  catch { return 0; }
}

export async function mountParkour(root) {
  const $ = id => root.querySelector('#cw-' + id);
  const canvas = $('window');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const art = await loadArt();
  const audio = carAudio();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const modes = [...$('modes').querySelectorAll('button')];
  const action = $('action');
  const label = action.querySelector('span');
  const guide = $('guide');
  const best = routes.map(readBest);
  let index, run, draw, input, last, clock, frame;

  function select(next) {
    if (index !== next) {
      index = next;
      draw = makeView(ctx, art, routes[index].sky);
      root.dataset.sky = routes[index].sky;
      modes.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    }
    run = new Journey(routes[index]);
    showPhase();
  }

  function showPhase() {
    const { phase, route, score } = run;
    const active = phase === 'running';
    const ready = phase === 'ready';
    const paused = phase === 'paused';
    root.dataset.phase = phase;
    root.querySelector('h1').hidden = !ready && !active;
    $('result').hidden = ready || active;
    $('stats').hidden = !active;
    $('modes').hidden = active;
    $('drive').hidden = !active;
    $('pause').hidden = !active;
    $('mode').textContent = route.name;
    action.querySelector('svg').toggleAttribute('hidden', active);
    label.textContent = ready ? 'スタート' : paused ? '再開' : 'もう一回';
    if (ready) {
      $('brief').textContent = route.hint;
    } else if (paused) {
      $('result').textContent = '一時停止';
      $('brief').textContent = route.name + '　' + score + ' / ' + route.houses.length + ' 軒';
    } else if (phase === 'won') {
      $('result').textContent = 'クリア！';
      $('brief').textContent = score + '軒連続！　' + score + '点　ベスト ' + best[index];
    } else if (phase === 'miss') {
      const messages = { roof: '屋根に当たった！', wall: '壁に当たった！', short: 'あと少し！' };
      $('result').textContent = messages[run.impact.hit];
      $('brief').textContent = run.impact.cleared + '軒でストップ　ベスト ' + best[index];
    }
    audio.drive(active);
    input = null;
    last = performance.now();
    clock = run.time;
    updateHUD();
    paint();
  }

  function updateHUD() {
    const { route, score, cue, power, hold, air } = run;
    const charging = route.charge && hold !== null;
    const next = cue ? 'now' : charging ? 'charging' : 'off';
    if (root.dataset.cue !== next) {
      root.dataset.cue = next;
      $('cue').hidden = !cue;
      $('cue').textContent = route.charge ? 'いま' : 'ジャンプ！';
    }
    if ($('combo').textContent !== String(score)) $('combo').textContent = score;
    if ($('best').textContent !== String(best[index])) $('best').textContent = best[index];
    if (run.phase !== 'running') return;
    const goal = route.houses.length;
    const fill = route.charge ? power : score / goal;
    $('fill').style.transform = 'scaleX(' + fill + ')';
    const hint = route.charge
      ? air ? '着地まであと少し' : charging ? '「いま」で離そう' : '長押しでためよう'
      : score + ' / ' + goal + ' 軒　タップ・スペースでジャンプ';
    const text = air ? 'ジャンプ中' : !route.charge ? 'ジャンプ'
      : !charging ? '長押し' : cue ? '離す' : 'ため中…';
    if ($('tip').textContent !== hint) $('tip').textContent = hint;
    if (label.textContent !== text) label.textContent = text;
  }

  function play(retry = false) {
    audio.unlock();
    if (retry || run.phase !== 'paused') run = new Journey(routes[index]);
    run.start();
    showPhase();
  }

  function pause() {
    if (run.phase !== 'running') return;
    run.pause();
    showPhase();
  }

  function press(id) {
    if (input !== null) return;
    if (run.phase === 'paused') return play();
    if (run.phase !== 'running') {
      play();
      if (!run.route.charge) return;
    }
    input = id;
    run.press();
    if (run.air?.start === run.time) audio.jump();
    updateHUD();
  }

  function release(id) {
    if (id !== input) return;
    input = null;
    if (run.hold === null) return;
    run.release();
    if (run.air) audio.jump();
    updateHUD();
  }

  function toggleSound() {
    $('audio').setAttribute('aria-pressed', audio.toggle());
    audio.drive(run.phase === 'running');
  }

  function help() {
    pause();
    guide.showModal();
  }

  for (const target of [canvas, action]) {
    target.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary || input !== null) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      press(event.pointerId);
    });
    target.addEventListener('pointerup', e => release(e.pointerId));
    target.addEventListener('pointercancel', e => {
      if (input === e.pointerId) pause();
    });
    target.addEventListener('contextmenu', e => e.preventDefault());
  }
  action.addEventListener('click', e => {
    if (e.detail === 0) { press('enter'); release('enter'); }
  });
  modes.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', event => {
      select(i);
      if (event.detail) button.blur();
    });
  });
  action.disabled = false;
  $('audio').addEventListener('click', event => {
    toggleSound();
    if (event.detail) $('audio').blur();
  });
  $('info').addEventListener('click', help);
  guide.querySelector('button').addEventListener('click', () => guide.close());
  $('pause').addEventListener('click', pause);
  root.querySelector('.games-button').addEventListener('click', pause);
  document.querySelector('#history-trigger').addEventListener('click', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return;
    if (event.code === 'Space') {
      if (event.target !== action && event.target.matches('button:focus-visible,a:focus-visible')) return;
      event.preventDefault();
      if (!event.repeat) press('space');
    } else if (!event.repeat) {
      switch (event.key.toLowerCase()) {
        case 'escape': if (run.phase === 'paused') play(); else pause(); break;
        case 'r': play(true); break;
        case 'm': toggleSound(); break;
        case '?': help(); break;
      }
    }
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space') release('space'); });

  function advance(dt) {
    const { score, cue, distance } = run;
    run.advance(dt);
    clock = run.time;
    if (run.phase === 'miss') {
      audio.miss();
      if (!reduced.matches) navigator.vibrate?.(32);
    } else if (score < run.score) {
      audio.land(run.phase === 'won');
      const saved = readBest(run.route);
      best[index] = Math.max(run.score, best[index], saved);
      if (best[index] > saved) {
        try { localStorage.setItem('parkour:' + run.route.sky, best[index]); }
        catch { /* Private browsing: keep the best for this tab. */ }
      }
    } else if (!cue && run.cue) audio.cue();
    else if (!run.air && Math.floor(2 * distance / stride) !== Math.floor(2 * run.distance / stride)) audio.step();
    if (run.phase !== 'running') showPhase();
    else updateHUD();
  }

  function paint() {
    draw(run, clock, reduced.matches);
    cancelAnimationFrame(frame);
    if (run.phase === 'running' || (!reduced.matches && (run.phase === 'ready' ||
      (run.phase !== 'paused' && clock - run.time < .55)))) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
    if (run.phase === 'ready' && dt < 1 / 24) {
      frame = requestAnimationFrame(tick);
      return;
    }
    last = now;
    if (run.phase === 'running') {
      advance(dt);
      if (run.phase !== 'running') return;
    } else clock += dt;
    paint();
  }

  select(0);
  new ResizeObserver(() => {
    const width = Math.round(Math.min(1920, Math.max(960, canvas.clientWidth * devicePixelRatio)) / 16) * 16;
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = width * 9 / 16;
      paint();
    }
  }).observe(canvas);
  reduced.addEventListener('change', paint);
}
