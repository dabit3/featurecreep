import { Flight, parts, laws, inventions, sites, minAngle, maxAngle, step, sampleSteps, trace } from './flight.js';
import { Logbook, countPlans } from './logbook.js';
import { Scene, preview, loadArt, artUrl } from './scene.js';
import { soundboard } from './sound.js';

const firstAngles = [[43, 57, 57], [39, 57, 57], [42, 47, 56]];
const samplePeriod = sampleSteps * step;
const misses = {
  drum: ['Jammed the works', 'Steer clear of the spinning gears. Moving ones follow the striped rails.'],
  down: ['Back to earth', 'Aim higher or let the runaway toaster pop you up.'],
  high: ['Lost in orbit', 'Lower the launch angle. A little less lift should do it.'],
  empty: ['Empty delivery', 'The blue ring needs at least one gold plan to start up.'],
  past: ['Missed the ring', 'Adjust the angle or change your invention to reach the blue ring.'],
};

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export async function mountSalvage(root) {
  const el = id => root.querySelector('#sp-' + id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const log = Logbook.load();
  const sound = soundboard(el('sound'));
  const canvas = el('sky');
  const slider = el('angle');
  const action = el('fire');
  const sheet = el('sheet');
  const aim = root.querySelector('.sp-aim');
  const meter = root.querySelector('.sp-telemetry');
  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const blocked = () => sheet.open || games.open || history.open || document.hidden;
  let siteIndex = Math.min(log.cleared, sites.length - 1);
  let site = sites[siteIndex];
  let part, law, flight, path;
  let phase = 'gate';
  let time = 0, fittedAt = -1, elapsed = 0, bank = 0;

  const machine = () => inventions[parts.indexOf(part)][laws.indexOf(law)];
  const number = i => String(i + 1).padStart(2, '0');
  const sector = () => 'Site ' + number(siteIndex) + ' / ' + number(sites.length - 1);
  const copy = el('copy');

  function page(stamp, heading, paragraphs, primary, secondary) {
    el('stamp').textContent = stamp;
    el('heading').textContent = heading;
    copy.replaceChildren(...paragraphs.map(text => element('p', text)));
    function bind(button, option) {
      button.hidden = !option;
      if (!option) return;
      const [title, callback] = option;
      button.textContent = title;
      button.onclick = () => {
        sheet.close();
        callback?.();
      };
    }
    bind(el('accept'), primary);
    bind(el('alt'), secondary);
    if (!sheet.open) sheet.showModal();
    el('accept').focus({ preventScroll: true });
    sheet.scrollTop = 0;
  }

  function guide() {
    page('Field guide', 'How to play', [
      'Salvage a failed invention and a law of physics. Combine them into a flying machine.',
      'Collect at least one gold paper plane and reach the blue ring. Avoid gears. Each delivery wakes a lost city.',
      'Drag in the sky or use the arrow keys to aim. Press Launch or Space, then press again on green to use your invention once. If the route says coast, let it fly.',
    ], ['Got it'], phase === 'aim' ? ['Show a route', hint] : null);
    const note = element('a', '“If this tweet loses, at least put it near the entrance.” — @DrAkshayR_7');
    note.href = 'https://x.com/DrAkshayR_7/status/2134347131918090731';
    note.target = '_blank';
    note.rel = 'noopener noreferrer';
    copy.append(note);
  }
  el('help').onclick = el('guide').onclick = guide;
  const art = await loadArt();
  const scene = new Scene(canvas, art);
  el('start').disabled = false;
  el('start').textContent = log.cleared ? 'Continue' : 'Play';
  el('start').onclick = () => shop(siteIndex);

  function screen(name) {
    root.dataset.screen = name;
    for (const id of ['shop', 'range', 'gate']) el(id).hidden = id !== name;
    el('log').hidden = name === 'gate';
    el('pause').hidden = name !== 'range';
  }

  function logbook() {
    page(log.total + ' / 18 plans', 'Logbook', [], ['Back']);
    const entries = sites.map((s, i) => {
      const entry = document.createElement('button');
      entry.className = 'sp-entry';
      entry.disabled = i > log.cleared;
      const label = element('span', number(i) + '  ' + s.title);
      const saved = s.ideas.filter((_, j) => log.plans[i] & (1 << j));
      if (saved.length) label.append(element('small', saved.join(' · ')));
      entry.append(label, element('small', entry.disabled ? 'Locked' : saved.length + ' / 3'));
      entry.onclick = () => {
        sheet.close();
        shop(i);
      };
      return entry;
    });
    const names = [...log.built];
    copy.append(...entries, element('p', 'Working machines: ' + names.length + ' / 9'));
    if (names.length) copy.append(element('p', names.join(' · ')));
  }
  el('log').onclick = logbook;

  function rack(id, items) {
    return items.map(item => {
      const button = document.createElement('button');
      button.className = 'sp-item';
      const icon = new Image();
      icon.alt = '';
      icon.src = artUrl('scrap-' + item.id);
      const label = document.createElement('span');
      const caption = element('small', item.effect);
      label.append(element('strong', item.name), caption);
      button.append(icon, label);
      button.onclick = () => {
        if (id === 'parts') part = item;
        else law = item;
        fittedAt = time;
        sound.fit();
        selection();
      };
      el(id).append(button);
      return { item, button, caption };
    });
  }
  const slots = [...rack('parts', parts), ...rack('laws', laws)];

  function selection() {
    for (const { item, button, caption } of slots) {
      button.setAttribute('aria-pressed', item === part || item === law);
      button.disabled = log.cleared < (item.unlock ?? 0);
      caption.textContent = button.disabled ? 'Recover at site ' + item.unlock : item.effect;
    }
    el('build').disabled = !part || !law;
    el('name').textContent = part && law ? machine() : 'Salvage pod';
    let tip = 'Pick one broken machine and one broken rule.';
    if (part && law) tip = part.fault + ' · ' + law.effect;
    else if (law) tip = 'Now salvage a failed invention.';
    else if (part) tip = part.fault + '. Pick a law of physics.';
    el('instruction').textContent = tip;
    draw();
  }

  function shop(index, rebuild = false) {
    phase = 'shop';
    site = sites[index];
    siteIndex = index;
    if (!rebuild) part = law = null;
    screen('shop');
    el('stop').textContent = sector();
    el('site').textContent = site.title;
    el('story').textContent = site.story;
    selection();
  }
  el('rebuild').onclick = () => shop(siteIndex, true);

  function resize() {
    if (el('range').hidden) return;
    const bounds = canvas.getBoundingClientRect();
    const top = root.querySelector('.sp-mast').getBoundingClientRect().bottom - bounds.top;
    const bottom = root.querySelector('.sp-console').getBoundingClientRect().top - bounds.top;
    scene.resize(top, Math.max(bottom, top + 100));
    draw();
  }

  function score() {
    const icon = new Image();
    icon.src = artUrl('plane');
    icon.alt = 'Gold plans';
    el('score').replaceChildren(icon, countPlans(flight.plans) + ' / 3');
  }

  function adjust(angle) {
    slider.value = angle;
    const value = slider.valueAsNumber;
    el('degrees').textContent = value + '°';
    flight = new Flight(site, part.id, law.id, value);
    path = trace(site, part.id, law.id, value);
    el('cue').textContent = path.coast ? 'On target! Collect a gold plan and coast into the blue ring.'
      : path.samples.some(p => p.fire) ? 'Collect gold plans. Use ' + part.action + ' on green to reach the blue ring.'
      : 'Adjust the angle to find green, or try another build.';
  }

  slider.min = minAngle;
  slider.max = maxAngle;
  slider.oninput = () => adjust(slider.valueAsNumber);
  function setup(angle) {
    phase = 'aim';
    elapsed = bank = 0;
    scene.reset();
    screen('range');
    aim.hidden = false;
    meter.hidden = true;
    action.classList.remove('hot');
    action.disabled = false;
    action.textContent = 'Launch';
    el('sector').textContent = sector() + '  ·  ' + site.title;
    el('location').textContent = machine();
    el('idea').textContent = '';
    adjust(angle);
    score();
    resize();
    canvas.focus({ preventScroll: true });
  }

  function hint() {
    const [p, l, a] = site.hint;
    part = parts[p];
    law = laws[l];
    setup(a);
  }

  el('build').onclick = () => {
    sound.fit();
    setup(siteIndex === 0 ? firstAngles[parts.indexOf(part)][laws.indexOf(law)] : site.hint[2]);
  };

  function telemetry() {
    const bar = el('time');
    const needle = bar.querySelector('i');
    bar.replaceChildren(needle);
    for (const sample of path.samples) {
      if (path.coast || !sample.fire) continue;
      const band = document.createElement('b');
      band.style.left = (sample.time - samplePeriod / 2) * 100 / path.duration + '%';
      band.style.width = samplePeriod * 100 / path.duration + '%';
      bar.append(band);
    }
    needle.style.left = 0;
    el('call').textContent = path.coast ? 'Coast' : 'In flight';
  }

  function fire() {
    if (phase === 'aim') {
      phase = 'fly';
      aim.hidden = true;
      meter.hidden = false;
      telemetry();
      action.textContent = part.action;
      el('cue').textContent = path.coast ? 'On course. No boost needed.' : part.effect + ' once. Press on green!';
      scene.kick = 3;
      scene.burst(flight.x, flight.y + 24, '#ffac48', 22, -60, -50);
      sound.launch();
    } else if (phase === 'fly' && flight.fire()) {
      action.disabled = true;
      action.classList.remove('hot');
      action.textContent = 'Used';
      el('call').textContent = part.action + '!';
      el('cue').textContent = 'Fly through the blue ring with at least one gold plan.';
      scene.kick = 2;
      scene.burst(flight.x - 12, flight.y, law.color, 18, -60, 30);
      sound.boost(part.id);
    }
  }
  action.onclick = fire;

  function finish() {
    const won = flight.result === 'lit';
    if (won) {
      const before = log.cleared;
      log.deliver(siteIndex, machine(), flight.plans);
      log.save();
      const last = siteIndex === sites.length - 1;
      const earned = slots.find(({ item }) => item.unlock === log.cleared && log.cleared > before);
      const lines = [machine() + ' delivered ' + countPlans(flight.plans) + ' / 3 plans. ' + site.restore];
      if (earned) lines.push('Salvaged: ' + earned.item.name + '. ' + earned.item.effect + ' on your next build.');
      if (last) lines.push(log.total + ' / 18 plans saved · ' + log.built.size + ' / 9 machines flown.');
      page(sector(), last ? 'Planet restored' : 'It works!', lines,
        last ? ['Logbook', logbook] : ['Next site', () => shop(siteIndex + 1)], ['Fly again', retry]);
    } else {
      const [title, reason] = misses[flight.result];
      page('Flight report', title, [reason], ['Try again', retry], ['Show a route', hint]);
    }
    phase = 'report';
  }
  function retry() { setup(flight.angle); }
  sheet.addEventListener('close', () => {
    if (phase === 'report' && !sheet.open) retry();
  });

  function pause() {
    if (phase !== 'fly' && phase !== 'aim') return;
    page(site.title, 'Paused', [machine() + ' · ' + part.action + ' · ' + law.name],
      ['Resume'], ['Rebuild', () => shop(siteIndex, true)]);
  }
  el('pause').onclick = pause;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'fly' && !sheet.open && !games.open && !history.open) pause();
  });

  function steer(event) {
    const rect = canvas.getBoundingClientRect();
    adjust(scene.aim(event.clientX - rect.left, event.clientY - rect.top, site));
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (phase === 'fly') fire();
    else if (phase === 'aim') {
      canvas.setPointerCapture(event.pointerId);
      steer(event);
    }
  };
  canvas.onpointermove = event => {
    if (phase === 'aim' && canvas.hasPointerCapture(event.pointerId)) steer(event);
  };
  document.addEventListener('keydown', event => {
    if (blocked() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      pause();
    }
    if (phase !== 'aim' && phase !== 'fly') return;
    if (event.target.closest('button, a') && event.target !== action) return;
    if (event.code === 'Space' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) fire();
    }
    if (phase === 'aim' && ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(event.key)) {
      event.preventDefault();
      adjust(flight.angle + (['ArrowUp', 'ArrowRight'].includes(event.key) ? 1 : -1));
    }
  });

  function tick() {
    const { bounces, plans } = flight;
    flight.tick();
    if (plans !== flight.plans) {
      const index = Math.log2(flight.plans ^ plans);
      const [x, y] = site.plans[index];
      el('idea').textContent = '+ ' + site.ideas[index];
      scene.burst(x, y, '#ffdf68', 22, 0, -50);
      sound.plan(countPlans(flight.plans));
      score();
    }
    if (bounces !== flight.bounces) {
      scene.burst(flight.x, flight.y, '#ffaf4d', 14, 20, -110);
      sound.bounce();
    }
    if (!flight.result) return;
    const won = flight.result === 'lit';
    phase = 'resolve';
    action.disabled = true;
    action.classList.remove('hot');
    scene.burst(flight.x, flight.y, won ? '#7fffe0' : '#ff8d47', 58, 0, -60);
    scene.kick = won ? 2 : 6;
    sound.finish(won);
  }

  const needle = el('time').querySelector('i');
  function fly(dt) {
    bank += dt * .8;
    while (phase === 'fly' && bank >= step) {
      tick();
      bank -= step;
    }
    needle.style.left = Math.min(100, 100 * flight.time / path.duration) + '%';
    if (flight.fired !== null || flight.result) return;
    const hot = !path.coast && flight.canDeliverNow();
    action.classList.toggle('hot', hot);
    const call = hot ? part.action + ' now!' : path.coast ? 'Coast' : 'In flight';
    if (el('call').textContent !== call) el('call').textContent = call;
  }

  function draw(dt = 0) {
    const still = reduced.matches;
    if (phase === 'shop') {
      preview(el('model'), art, part, law, still ? 0 : time, still ? 1 : time - fittedAt);
    } else if (!el('range').hidden && scene.frame) {
      scene.draw(flight, law, path, phase !== 'aim', still ? 0 : time, dt, elapsed, still);
    }
  }
  new ResizeObserver(resize).observe(el('view'));
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .06);
    last = now;
    if (blocked() || phase === 'gate') return;
    time += dt;
    if (phase === 'fly') fly(dt);
    if (phase === 'resolve') {
      elapsed += dt;
      if (elapsed >= .68) finish();
    }
    draw(dt);
  }
  requestAnimationFrame(frame);
}
