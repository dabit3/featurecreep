import { biteAt, flipAt, splashAt, tides } from './catch.js';

function message(game) {
  if (game.phase === 'cast') {
    if (game.age < splashAt) return ['Straight up!'];
    if (game.age < biteAt) return ['Wait for it…'];
    if (game.age < flipAt + .18) return ['A bite!'];
  }
  if (game.phase === 'focus') return game.ready && game.centered
    ? ['Snap now!', 'Devin’s centered.', 'good']
    : ['Take his picture', 'Snap when the frame turns green.'];
  if (game.phase !== 'reel') return [];
  if (!game.started) return ['You’re the fish!', 'Hold anywhere. Let go before red.'];
  if (game.warning) return game.pulling
    ? ['Let go!', 'Devin’s about to kick.', 'alarm']
    : ['Kick incoming', 'Wait for the ring to clear.'];
  if (game.hot) return game.pulling
    ? ['Let go!', 'The line’s about to snap.', 'alarm']
    : ['Line easing', 'Wait for green.'];
  if (game.reaction < .73) return game.escaped
    ? ['Nice dodge!', 'Reel in  ·  1.5 m gained', 'good']
    : ['He pulled back!', 'Let the line cool.', 'alarm'];
  if (game.slack > .57) return ['Reel in!', 'He’s drifting away.'];
  if (game.pulling) return ['Reeling…', 'Let go before red.'];
  return ['Line easing', 'Hold to reel again.'];
}

function label(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export class Hud {
  constructor(root) {
    this.root = root;
    for (const node of root.querySelectorAll('[id^="rd-"]')) {
      this[node.id.slice(3)] = node;
    }
    this.arrows = [...this.tides.querySelectorAll('button')];
    this.headline = this.call.querySelector('strong');
    this.caption = this.call.querySelector('span');
    if (matchMedia('(pointer: coarse)').matches) this.input.textContent = 'anywhere on the water';
  }

  load(busy) {
    this.offline.hidden = true;
    for (const button of [this.next, this.retry, this.home]) button.disabled = busy;
    // Native disabling drops keyboard focus. The loading guard blocks these pier actions.
    for (const button of [this.cast, ...this.arrows]) {
      button.disabled = false;
      button.setAttribute('aria-disabled', String(busy));
    }
    if (busy) this.next.textContent = 'Loading…';
    this.cast.textContent = busy ? 'Loading…' : 'Cast up';
  }

  start(game) {
    this.load(false);
    this.tides.querySelector('b').textContent = game.tide.name;
    this.tides.querySelector('span span').textContent = game.tide.length + ' m';
    this.runs.replaceChildren(...game.tide.kicks.map(() => document.createElement('i')));
    this.render(game);
  }

  guide(playing) {
    this.heading.textContent = playing ? 'Paused' : 'How to play';
    this.continue.textContent = playing ? 'Resume' : 'Got it';
    this.restart.hidden = this.leave.hidden = !playing;
    this.book.showModal();
    this.continue.focus();
  }

  event(event, game) {
    if (event === 'dodge' || event === 'yank') {
      this.runs.children[game.kicks - 1].dataset.kick = event;
    }
    if (event === 'photo') {
      this.print.setAttribute('aria-label', 'Devin, ' + game.cm + ' centimeters. ' + game.stars + ' of 3 stars.');
    }
  }

  resultScreen(game) {
    const { phase, tide } = game;
    const fail = phase === 'broken';
    const release = phase === 'released';
    this.print.hidden = this.save.hidden = fail;
    this.home.hidden = phase === 'photo';
    this.retry.hidden = !release;
    if (fail) {
      this.verdict.textContent = 'The line snapped!';
      this.summary.textContent = game.reaction < .35 ? 'Let go when Devin kicks. Wait until the ring is gone.'
        : 'Let go before red. Short pulls will bring him in.';
      this.next.textContent = 'Try again';
    } else if (release) {
      this.verdict.textContent = 'Back on the pier!';
      this.summary.textContent = tide.name + '  ·  ' + game.elapsed.toFixed(1) + ' s  ·  '
        + game.dodged + '/' + tide.kicks.length + ' kicks dodged  ·  ' + game.stars + '/3 stars';
      this.next.textContent = 'Next: ' + tides[(tides.indexOf(tide) + 1) % tides.length].name;
    } else {
      this.verdict.textContent = 'Too small to keep!';
      this.summary.textContent = 'Minimum size: 30 cm. This one goes back.';
      this.next.textContent = 'Throw back';
    }
  }

  render(game) {
    const { phase } = game;
    const result = phase === 'photo' || phase === 'released' || (phase === 'broken' && game.age > .52);
    if (this.result.hidden === result) {
      this.result.hidden = !result;
      if (result) this.resultScreen(game);
    }
    if (this.phase !== phase) {
      this.phase = this.root.dataset.phase = phase;
      this.title.hidden = this.nav.hidden = phase !== 'shore';
      this.pause.hidden = !['cast', 'reel', 'focus', 'throw'].includes(phase);
      this.readout.hidden = this.hold.hidden = phase !== 'reel';
      this.view.hidden = this.shutter.hidden = phase !== 'focus';
    }
    if (phase === 'reel') {
      const letGo = game.warning || game.hot;
      label(this.line, game.line.toFixed(1) + ' m');
      label(this.hold, letGo ? (game.pulling ? 'Let go!' : 'Wait…') : game.pulling ? 'Reeling' : 'Hold to reel');
      this.hold.dataset.down = game.pulling;
      this.hold.dataset.danger = letGo;
    }
    if (phase === 'focus') {
      this.view.dataset.center = game.centered && game.ready;
      this.shutter.disabled = !game.ready;
    }
    if (phase === 'photo') this.next.disabled = game.age < .5;
    const [head = '', text = '', mood = ''] = message(game);
    if (this.headline.textContent !== head) {
      this.call.dataset.mood = mood;
      label(this.headline, head);
    }
    label(this.caption, text);
  }
}
