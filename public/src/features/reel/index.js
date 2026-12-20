import { Catch, tides } from './catch.js';
import { artwork } from './art.js';
import { Scene } from './scene.js';
import { Hud } from './hud.js';
import { Soundscape } from './sound.js';

export async function mountReel(root) {
  const hud = new Hud(root);
  const audio = new Soundscape();
  let game = new Catch();
  const scene = new Scene(hud.world, hud.ocean, await artwork(game.tide));
  let clock = 0;
  let previous = performance.now();
  let pointer = null;
  let key = false;
  let loading = false;
  const playing = () => ['cast', 'reel', 'focus', 'throw'].includes(game.phase);
  const blocked = () => document.hidden || document.querySelector('dialog[open]');

  function clearInput() {
    key = false;
    pointer = null;
    game.pull(false);
  }

  function reset(tide, cast) {
    const stayOnPier = !cast && game.phase === 'shore';
    clearInput();
    game = new Catch(tide);
    if (cast) game.cast();
    hud.start(game);
    if (!stayOnPier) hud.world.focus({ preventScroll: true });
  }

  async function changeTide(direction, cast) {
    if (loading) return;
    loading = true;
    hud.load(true);
    const index = (tides.indexOf(game.tide) + direction + tides.length) % tides.length;
    try {
      scene.art = await artwork(tides[index]);
      reset(tides[index], cast);
    } catch {
      reset(game.tide, false);
      hud.offline.hidden = false;
    } finally {
      loading = false;
    }
  }

  function takePhoto() {
    if (!game.ready) return;
    scene.print(hud.print, game, clock);
    hud.render(game);
    hud.world.focus({ preventScroll: true });
  }

  function advance() {
    if (blocked() || loading) return;
    switch (game.phase) {
      case 'shore':
        reset(game.tide, true);
        break;
      case 'focus':
        takePhoto();
        break;
      case 'broken':
        if (!hud.result.hidden) reset(game.tide, true);
        break;
      case 'photo':
        game.release();
        hud.world.focus({ preventScroll: true });
        break;
      case 'released':
        changeTide(1, true);
        break;
    }
  }

  hud.save.addEventListener('click', () => {
    const download = document.createElement('a');
    download.download = 'devin-' + game.tide.name.toLowerCase() + '.png';
    download.href = hud.print.toDataURL();
    download.click();
  });
  hud.cast.addEventListener('click', advance);
  hud.next.addEventListener('click', advance);
  hud.shutter.addEventListener('click', takePhoto);
  hud.retry.addEventListener('click', () => reset(game.tide, true));
  hud.home.addEventListener('click', () => reset(game.tide, false));
  hud.arrows.forEach((button, i) => button.addEventListener('click', event => {
    if (event.detail > 0) hud.world.focus({ preventScroll: true });
    changeTide(i ? 1 : -1, false);
  }));

  function guide() {
    if (blocked()) return;
    clearInput();
    hud.guide(playing());
    audio.pause(true);
  }
  hud.help.addEventListener('click', guide);
  hud.pause.addEventListener('click', guide);
  hud.close.addEventListener('click', () => hud.book.close());
  hud.continue.addEventListener('click', () => hud.book.close());
  hud.restart.addEventListener('click', () => {
    hud.book.close();
    reset(game.tide, true);
  });
  hud.leave.addEventListener('click', () => {
    hud.book.close();
    reset(game.tide, false);
  });
  hud.book.addEventListener('close', () => {
    if (playing()) hud.world.focus({ preventScroll: true });
    audio.pause(document.hidden);
  });

  function sound(event) {
    audio.toggle();
    hud.sound.setAttribute('aria-pressed', String(audio.enabled));
    if (playing() || event?.detail > 0) hud.world.focus({ preventScroll: true });
  }
  hud.sound.addEventListener('click', sound);

  for (const surface of [hud.world, hud.hold]) {
    surface.addEventListener('pointerdown', event => {
      if (blocked() || event.button !== 0 || !event.isPrimary) return;
      if (game.phase === 'reel') {
        event.preventDefault();
        pointer = event.pointerId;
        surface.setPointerCapture(pointer);
        game.pull(true);
      } else if (game.phase === 'focus') {
        takePhoto();
      }
    });
    const up = event => {
      if (event.pointerId === pointer) {
        pointer = null;
        game.pull(key);
      }
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, up);
    }
  }
  hud.hold.addEventListener('contextmenu', event => event.preventDefault());
  hud.world.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('keydown', event => {
    if (blocked() || event.metaKey || event.ctrlKey || event.altKey || event.repeat || loading) return;
    if (event.code === 'KeyM') sound();
    if (event.code === 'Escape' && playing()) {
      event.preventDefault();
      guide();
    }
    if (game.phase === 'shore' && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      changeTide(event.code === 'ArrowLeft' ? -1 : 1, false);
    }
    if (!['Space', 'Enter'].includes(event.code)) return;
    if (event.target.closest('button, a') && event.target !== hud.hold) return;
    event.preventDefault();
    if (game.phase === 'reel') {
      key = true;
      game.pull(true);
    } else {
      advance();
    }
  });
  window.addEventListener('keyup', event => {
    if (['Space', 'Enter'].includes(event.code)) {
      key = false;
      game.pull(pointer !== null);
    }
  });

  function interrupt() {
    clearInput();
    if (playing() && !hud.book.open) {
      hud.guide(true);
      audio.pause(true);
    }
  }
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
    previous = performance.now();
    audio.pause(document.hidden || hud.book.open);
  });
  new ResizeObserver(() => {
    scene.resize();
    scene.paint(game, clock);
  }).observe(root);

  function tick(now) {
    const delta = Math.min(.08, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (!blocked()) {
      clock += delta;
      game.step(delta);
      for (const event of game.events) {
        audio.play(event);
        hud.event(event, game);
      }
      game.events.length = 0;
      audio.update(game, clock);
      scene.paint(game, clock);
      hud.render(game);
    }
    requestAnimationFrame(tick);
  }

  hud.start(game);
  document.fonts.load('700 70px Caveat');
  requestAnimationFrame(tick);
}
