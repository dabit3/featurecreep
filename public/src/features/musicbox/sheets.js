import { harbors, notes } from './tide.js';

function button(action, text, index = '', primary = false) {
  return `<button data-mb="${action}" data-index="${index}" class="${primary ? 'mbx-gold' : ''}">${text}</button>`;
}

export function sheets(root, dialog, act) {
  const inside = dialog.querySelector('.mbx-content');
  function present(page, brow, heading, content) {
    dialog.dataset.page = page;
    dialog.querySelector('.mbx-brow').textContent = brow;
    dialog.querySelector('h2').textContent = heading;
    inside.innerHTML = content;
    if (!dialog.open) dialog.showModal();
    (inside.querySelector('.mbx-gold') || inside.querySelector('button'))?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
        dialog.close();
      }
    }
  });

  function editor(pins, index) {
    const pin = { ...pins[index] };
    const wait = () => (pin.delay / 1000).toFixed(3) + ' s';
    present('edit', 'Cylinder · Pin ' + (index + 1) + ' of ' + pins.length, 'Change the tune',
      `<p>Choose a replacement note.</p>
      <div class="mbx-editor">${notes.map((name, n) => button('pitch', name, n)).join('')}</div>
      ${index ? `<p>Time since the last pluck</p>
        <div class="mbx-delay">
          <button data-mb="earlier" aria-label="Earlier by 100 milliseconds">−</button>
          <output>${wait()}</output>
          <button data-mb="later" aria-label="Later by 100 milliseconds">+</button>
        </div>` : '<p>The first note starts the tune.</p>'}
      ${button('apply', 'Play Edited Tune', index, true)}
      ${button('close', 'Cancel')}`);
    function redraw() {
      inside.querySelectorAll('[data-mb=pitch]').forEach((b, n) => {
        b.setAttribute('aria-pressed', String(n === pin.note));
      });
      if (index) {
        inside.querySelector('output').textContent = wait();
        inside.querySelector('[data-mb=earlier]').disabled = pin.delay === 0;
        inside.querySelector('[data-mb=later]').disabled = pin.delay >= 60000;
      }
    }
    redraw();
    return (action, n) => {
      if (action === 'pitch') {
        pin.note = n;
        act('preview', n);
      }
      if (action === 'earlier') pin.delay = Math.max(0, pin.delay - 100);
      if (action === 'later') pin.delay += 100;
      if (action === 'apply') {
        const copy = pins.slice();
        copy[index] = pin;
        act('edited', copy);
        return;
      }
      redraw();
    };
  }

  return {
    editor,
    help() {
      present('help', 'The tide keeper’s guide', 'How to play',
        `<div class="mbx-instructions">
          <p><b>Pluck the steel keys.</b> High notes bring the moon close and lift the water. Low notes let it fall. Each pull carries some of the previous tide.</p>
          <p><b>Aim for the green arc.</b> Land within the target range to move one light closer to sea. Too low and the keel sticks. Too high and the mast hits stone. Two spare pins let you recover.</p>
          <p><b>Wind the key.</b> Hear the exact notes and rhythm you played. Tap any recorded pin to change its note or timing. Find saved rescues in the harbor menu.</p>
          <p><b>1–8 or A S D F G H J K</b> pluck · <b>Space / Enter</b> play or stop · <b>U / Z</b> undo · <b>R</b> retry · <b>I</b> hint · <b>P</b> pause · <b>M</b> sound.</p>
        </div>
        ${button('close', 'Back to the box', '', true)}
        <p class="mbx-credit">Suggested by <a href="https://x.com/jhahimanshu653/status/2134476251507360205" target="_blank" rel="noopener noreferrer">@jhahimanshu653</a></p>`);
    },
    pause() {
      present('pause', 'Music Box Moon', 'Paused',
        `${button('close', 'Resume', '', true)}
        ${button('harbors', 'Choose Harbor')}
        ${button('motion', root.hasAttribute('data-reduced') ? 'Use Full Motion' : 'Reduce Motion')}
        ${button('reset', 'Reset Game')}`);
    },
    reset() {
      present('reset', 'Reset game', 'Clear all tunes?',
        `<p>Erase the three harbors’ saved rescues on this device and return to Lantern Shoal.</p>
        ${button('close', 'Keep My Tunes', '', true)}
        ${button('clear', 'Erase and Reset')}`);
    },
    harbors(level, saved) {
      present('harbors', 'The coast at twilight', 'Choose a harbor',
        harbors.map((h, i) => `<div class="mbx-choice">
          <button data-mb="harbor" data-index="${i}" ${level === i ? 'aria-current="true"' : ''}>
            ${h.number}. ${h.name}<span>${h.description}</span>
          </button>
          ${saved[i] ? button('saved', 'Replay', i) : ''}
        </div>`).join(''));
    },
    victory(level, song, saved, sound) {
      const last = level === harbors.length - 1;
      const all = saved.every(Boolean);
      const heading = all ? 'All ships at sea' : 'Ship set free!';
      const message = song.end.step === song.pins.length ? 'A clear passage' : 'Safely past the rocks';
      present('won', harbors[level].name, heading,
        `<img class="mbx-win" src="${new URL('./art/moon.webp', import.meta.url)}" alt="" />
        <p>${message} in ${song.pins.length} notes. Pick a pin to change the note or its timing.</p>
        <div class="mbx-score">${song.pins.map((p, i) => button('edit', notes[p.note], i)).join('')}</div>
        ${button('play', 'Replay Rescue Tune', '', true)}
        <div class="mbx-duet">${button('retry', 'Retry')}${button(last ? 'harbors' : 'harbor', last ? 'Harbors' : 'Next Harbor', level + 1)}</div>
        ${button('sound', sound ? 'Mute' : 'Unmute Music Box')}`);
    },
  };
}
