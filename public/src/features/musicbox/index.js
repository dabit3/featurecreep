import {
  notes, letters, harbors, capacity, score, sample, savedScore, suggestion, tideAfter, stroke, wind,
} from './tide.js';
import { controls } from './controls.js';
import { instrument } from './sound.js';
import { diorama } from './scene.js';
import { sheets } from './sheets.js';

const album = 'featurecreep.musicbox.v1';

function readTunes() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(album)); } catch { /* Private browsing. */ }
  return harbors.map((harbor, i) => savedScore(harbor, saved?.[i]));
}

function button(action, index, label, content) {
  const key = document.createElement('button');
  key.dataset.mb = action;
  key.dataset.index = index;
  key.setAttribute('aria-label', label);
  key.innerHTML = content;
  return key;
}

export async function mountMusicBox(root) {
  const find = selector => root.querySelector(selector);
  const cmd = name => find('[data-mb="' + name + '"]');
  const sheet = find('#mbx-sheet');
  const stage = find('.mbx-case');
  const route = find('.mbx-route');
  const pins = find('.mbx-pins');
  const prompt = find('.mbx-cue p');
  const art = await diorama(root);
  const music = instrument();
  const pages = sheets(root, sheet, act);
  let saved = readTunes();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  root.toggleAttribute('data-reduced', motion.matches);
  const comb = notes.map((name, index) => {
    const shortcut = (index + 1) + ' · ' + letters[index];
    const key = button('note', index, 'Pluck ' + name + ' (' + shortcut + ')',
      '<span>' + name + '</span><kbd>' + shortcut + '</kbd>');
    key.style.setProperty('--tooth', (100 * index / 7) + '%');
    find('.mbx-comb').append(key);
    return key;
  });

  let level, site, song;
  let replaying = false;
  let hint = null;
  let forecast = null;
  let editor;
  let epoch = 0;
  let shown = 0;
  let celebrated = false;
  let frozen = null;
  let pausedTime = 0;
  let lastPaint = -Infinity;
  const now = () => (frozen ?? performance.now()) - pausedTime;
  const elapsed = () => now() - epoch;
  const reduced = () => root.hasAttribute('data-reduced');

  function message(text, tone = '') {
    prompt.textContent = text;
    prompt.parentElement.dataset.tone = tone;
  }

  function update(frame, index) {
    shown = index;
    const gate = site.legs[frame.step];
    const full = song.pins.length === capacity(site);
    const play = cmd('play');
    const caption = replaying ? 'Stop' : song.end.won ? 'Replay' : 'Play Tune';
    root.toggleAttribute('data-playing', replaying);
    find('.mbx-play-label').textContent = caption;
    play.disabled = !song.pins.length;
    cmd('undo').disabled = replaying || !song.pins.length;
    cmd('hint').disabled = replaying || song.end.won || full;
    find('.mbx-range strong').textContent = gate ? gate.low + '–' + gate.high : 'Free';
    find('.mbx-port').setAttribute('aria-label', site.name + '. Tide ' + frame.tide +
      '. Ship passage ' + frame.step + ' of ' + site.legs.length +
      (gate ? '. Aim for ' + gate.low + ' to ' + gate.high + '.' : '. Safe at sea.'));
    for (const [i, light] of [...route.children].entries()) {
      light.classList.toggle('mbx-passed', frame.step > i);
    }
    for (const [i, key] of comb.entries()) {
      key.disabled = replaying || full || song.end.won;
      key.toggleAttribute('data-hint', hint === i);
      key.title = notes[i] + ' · Tide ' + tideAfter(frame.tide, i);
    }
    for (const [i, key] of [...pins.children].entries()) {
      const pin = song.pins[i];
      key.disabled = replaying || !pin;
      key.toggleAttribute('data-filled', !!pin);
      key.toggleAttribute('data-impact', !!song.frames[i + 1]?.impact);
      key.firstElementChild.textContent = pin ? notes[pin.note] : '';
      const label = pin ? 'Edit pin ' + (i + 1) + ': ' + notes[pin.note] + ', ' + pin.delay + ' ms'
        : 'Empty pin ' + (i + 1);
      key.setAttribute('aria-label', label);
      key.title = label;
    }
    if (replaying) {
      message(index ? 'Playing ' + notes[frame.note] + ' · Pin ' + index + ' of ' + song.pins.length : 'Winding the cylinder…');
    } else if (song.end.won) {
      message('Safe at sea. Wind the key to play your rescue.');
    } else if (full) {
      message('Cylinder full. Undo a note, edit a pin or retry.', 'impact');
    } else if (hint !== null) {
      const tide = tideAfter(frame.tide, hint);
      const setup = tide < gate.low || tide > gate.high;
      message(setup ? 'Use a spare pin: pluck ' + notes[hint] + ' to set up the next pull.'
        : 'Pluck ' + notes[hint] + ' (key ' + (hint + 1) + ') to reach tide ' + tide + '.', 'hint');
    } else if (frame.impact) {
      message({
        ground: 'Keel stuck. Try a higher note or undo.',
        rocks: 'Washed onto the rocks! Lower the tide or undo.',
        arch: 'Mast hit stone! Pluck lower or undo.',
      }[frame.impact], 'impact');
    } else {
      message(gate.cue);
    }
  }

  function display() {
    hint = null;
    const index = replaying ? 0 : song.pins.length;
    update(song.frames[index], index);
    lastPaint = -Infinity;
  }

  function setHarbor(index) {
    music.hush();
    level = index;
    site = harbors[level];
    song = score(site, []);
    replaying = celebrated = false;
    epoch = now();
    cmd('harbors').querySelector('small').textContent = 'Harbor ' + site.number;
    cmd('harbors').querySelector('span').textContent = site.name;
    cmd('harbors').setAttribute('aria-label', 'Harbor ' + site.number + ': ' + site.name + '. Choose a harbor');
    route.replaceChildren(...site.legs.map(() => document.createElement('i')));
    pins.replaceChildren(...Array.from({ length: capacity(site) }, (_, i) => button('edit', i, '', '<span></span>')));
    display();
  }

  function pluck(note) {
    if (replaying || song.end.won || song.pins.length === capacity(site)) return;
    if (!song.pins.length) epoch = now();
    celebrated = false;
    const delay = song.pins.length ? Math.min(86400000, Math.max(0, Math.floor(elapsed()) - song.end.at)) : 0;
    song = score(site, [...song.pins, { note, delay }]);
    music.play(song.end);
    display();
  }

  function playback() {
    if (!song.pins.length) {
      message('Pluck a note to pin it to the cylinder.');
      return;
    }
    replaying = !replaying;
    celebrated = !replaying;
    epoch = now() + (replaying ? wind : -song.duration);
    if (replaying) music.schedule(song, -wind);
    else music.hush();
    display();
  }

  function save() {
    const latest = readTunes();
    latest[level] = song;
    try {
      localStorage.setItem(album, JSON.stringify(latest.map(tune => tune?.pins)));
      saved = latest;
    } catch {
      saved[level] = song;
    }
  }

  function act(action, index) {
    if (action === 'preview') return music.play({ note: index });
    if (action === 'sound') {
      if (music.toggle()) {
        cmd('sound').setAttribute('aria-pressed', String(music.enabled));
        cmd('sound').querySelector('span').textContent = music.enabled ? 'Mute' : 'Unmute';
        if (sheet.open) sheet.querySelector('[data-mb=sound]').textContent = music.enabled ? 'Mute' : 'Unmute Music Box';
        if (replaying && music.enabled) music.schedule(song, elapsed());
      } else message('Audio is unavailable in this browser.');
      return;
    }
    if (action === 'note') return pluck(index);
    if (action === 'help') return pages.help();
    if (action === 'pause') return pages.pause();
    if (action === 'motion') {
      root.toggleAttribute('data-reduced');
      return pages.pause();
    }
    if (action === 'reset') return pages.reset();
    if (action === 'harbors') return pages.harbors(level, saved);
    if (action === 'edit') {
      editor = pages.editor(song.pins, index);
      return;
    }
    if (['earlier', 'later', 'pitch', 'apply'].includes(action)) return editor(action, index);
    if (sheet.open) sheet.close();
    if (action === 'clear') {
      saved.fill(null);
      try { localStorage.removeItem(album); } catch { /* Session only. */ }
      setHarbor(0);
    } else if (action === 'harbor') {
      if (level !== index || song.end.won) setHarbor(index);
    } else if (action === 'retry') {
      setHarbor(level);
    } else if (action === 'play') {
      playback();
    } else if (action === 'saved') {
      setHarbor(index);
      song = saved[index];
      playback();
    } else if (action === 'edited') {
      song = score(site, index);
      playback();
    } else if (action === 'undo' && !replaying && song.pins.length) {
      music.hush();
      song = score(site, song.pins.slice(0, -1));
      epoch = now() - song.duration;
      celebrated = false;
      display();
    } else if (action === 'hint' && !cmd('hint').disabled) {
      hint = suggestion(site, song.end, song.pins.length);
      update(song.end, song.pins.length);
      if (hint === null) message('Undo the last pull and try another note.', 'hint');
    }
  }

  function draw() {
    const time = now();
    const pos = elapsed();
    const idle = !replaying && (!song.pins.length || lastPaint - epoch >= song.duration);
    if (idle && reduced() && lastPaint !== -Infinity) return;
    if (time - lastPaint < (idle ? 30 : 12)) return;
    lastPaint = time;
    const pose = sample(song, pos, reduced());
    if (pose.index !== shown) update(pose.frame, pose.index);
    const preview = forecast !== null && !comb[forecast].disabled ? tideAfter(pose.frame.tide, forecast) : null;
    art.render(level, site, song, pose, time, pos, reduced(), preview);
    const glowing = new Set();
    for (const [i, key] of [...pins.children].entries()) {
      const frame = song.frames[i + 1];
      const lit = frame && frame.at <= pos && pos - frame.at < stroke;
      key.toggleAttribute('data-playing', Boolean(lit));
      if (lit) glowing.add(frame.note);
    }
    comb.forEach((key, i) => key.toggleAttribute('data-glow', glowing.has(i)));
    if (frozen !== null) return;
    if (pos >= song.duration && replaying) {
      replaying = false;
      display();
    }
    if (song.end.won && pos >= song.duration && !celebrated) {
      celebrated = true;
      save();
      music.bell();
      pages.victory(level, song, saved, music.enabled);
    }
  }

  setHarbor(0);
  const clear = controls(root, sheet, act, note => {
    forecast = note;
    lastPaint = -Infinity;
  });
  const dialogs = [sheet, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  function visibility() {
    const blocked = document.hidden || dialogs.some(dialog => dialog.open);
    if (blocked && frozen === null) {
      clear();
      frozen = performance.now();
    } else if (!blocked && frozen !== null) {
      pausedTime += performance.now() - frozen;
      frozen = null;
      lastPaint = -Infinity;
    }
    music.pause(blocked && (document.hidden || !sheet.open || !['won', 'edit'].includes(sheet.dataset.page)));
  }
  const observer = new MutationObserver(visibility);
  dialogs.forEach(dialog => observer.observe(dialog, { attributes: true, attributeFilter: ['open', 'data-page'] }));
  document.addEventListener('visibilitychange', visibility);
  motion.addEventListener('change', () => {
    root.toggleAttribute('data-reduced', motion.matches);
    lastPaint = -Infinity;
  });
  new ResizeObserver(() => {
    art.resize();
    lastPaint = -Infinity;
    draw();
  }).observe(stage);
  visibility();
  function tick() {
    if (frozen === null) draw();
    requestAnimationFrame(tick);
  }
  tick();
  root.dataset.ready = '';
}
