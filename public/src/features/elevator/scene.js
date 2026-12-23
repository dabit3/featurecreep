import { ROOF, buildings, names, landing, safe, total, won } from './tower.js';

const art = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const image = name => `<img alt="" src="${art(name)}" draggable="false">`;
const signs = {
  stairs: '<path d="M2 24h28V5h-7v5h-7v5H9v5H2zM2 14 19 2m-6 0h6v6"/>',
  window: '<path d="M4 3h23v22H4zM15 3v22M4 14h23M27 3l4-2v26l-4-2"/>',
  porter: '<rect x="6" y="11" width="20" height="15" rx="2"/><path d="M10 11V8a6 6 0 0 1 12 0v3M16 17v4"/>',
};
const labels = { stairs: 'Stairs', window: 'Window', porter: 'Key' };
const angle = n => (n - 3.5) * 26 * Math.PI / 180;
const dialX = n => Math.sin(angle(n)) * 91;
const dialY = n => Math.cos(angle(n)) * 50;
const rotate = n => `rotate(${Math.atan2(dialX(n), dialY(n))}rad) scaleY(${Math.hypot(dialX(n), dialY(n)) / 82})`;
const guestsX = (floor, i) => 54 + (i - (floor.people.length - 1) / 2) * 9;
const translate = (x, y) => `translate(${x}%, ${y}%)`;

function stock(item, slot, n, current, cargo) {
  if (!item) return '';
  const label = (current && cargo ? 'Swap for ' : 'Take ') + names[item] + ' on floor ' + n;
  return `<button class="lb-item" data-lb="take" data-slot="${slot}" data-item="${item}"
      aria-label="${label}" title="${label}" ${current && cargo !== item ? '' : 'disabled'}>
      ${image(item)}${item === 'porter' ? '<i>?</i>' : ''}
      <span>${names[item]}</span>
    </button>`;
}

function gate(state, n, room, current) {
  if (room.used) {
    const rise = room.to - n;
    return `<div class="lb-route lb-${room.used}" style="--rise:${rise}" aria-hidden="true">
      ${room.used === 'porter' ? '<i></i>' : image(room.used)}
    </div>${room.used === 'porter' ? '<div class="lb-unlock"></div><div class="lb-mop"></div>' : ''}`;
  }
  if (!room.exit) return '';
  const to = landing(state, n);
  const label = `Floor ${n}: use the ${names[room.exit]} to reach floor ${to}`;
  const fits = current && state.cargo === room.exit;
  return `<button class="lb-gate" data-lb="place" data-exit="${room.exit}" data-fits="${fits}"
      aria-label="${label}" title="${label}" ${current ? '' : 'disabled'}>
      <svg viewBox="0 0 32 28" aria-hidden="true">${signs[room.exit]}</svg>
      <span>${labels[room.exit]} <b>↑${to}</b></span>
    </button>`;
}

function story(state, n, leaving = false) {
  const room = state.floors[n];
  const current = state.at === n && !leaving;
  const roof = n === ROOF;
  const common = `style="--story:${n}" data-floor="${n}"`;
  if (!room) {
    return `<div class="lb-void" ${common} aria-label="Floor ${n} vanished"><i></i></div>`;
  }
  const residents = room.people.map((id, i) =>
    `<div class="lb-walker" data-guest="${id}" style="transform:${translate(guestsX(room, i), 0)};--i:${i}">
      ${image(id)}</div>`).join('');
  const active = current && !state.failure;
  const items = room.items.map((item, slot) => stock(item, slot, n, active, state.cargo)).join('');
  const place = roof ? 'Roof terrace' : 'Floor ' + n;
  return `<section class="lb-story ${leaving ? 'lb-leaving' : ''}" ${common}
      aria-label="${place}, ${room.people.length} people" data-current="${current}">
      <div class="lb-interior">
        ${roof ? '<div class="lb-garden"></div>' : '<div class="lb-suite"></div>'}
        ${items}${gate(state, n, room, active)}${residents}
      </div>
      ${roof ? '' : `<span class="lb-floor-number" aria-hidden="true">${n}</span>`}
    </section>`;
}

export function scenery(root, sound) {
  const el = id => root.querySelector('#lb-' + id);
  const tower = el('tower'), cab = el('car'), needle = el('needle');
  const buttons = [];
  const animations = new Set();
  const stories = [];
  const stack = el('floors');

  for (let n = 1; n <= ROOF; n++) {
    const button = document.createElement('button');
    button.dataset.lb = 'ride';
    button.dataset.stop = n;
    button.setAttribute('aria-label', 'Ride to floor ' + n + (n === ROOF ? ', roof terrace' : ''));
    button.textContent = n;
    el('buttons').append(button);
    buttons[n] = button;
    el('scale').insertAdjacentHTML('beforeend', `<text x="${150 + dialX(n)}"
      y="${105 - dialY(n)}">${n}</text>`);
  }

  function draw(state, departure) {
    const { at, cargo, floors } = state;
    if (root.dataset.building !== String(state.building)) {
      root.dataset.building = state.building;
      tower.style.setProperty('--rooms', `url("${art(buildings[state.building].art)}")`);
    }
    // Keep the rest of the tower (including animated tenants) in place.
    stack.querySelector('.lb-leaving')?.remove();
    for (let n = 1; n <= ROOF; n++) {
      const html = story(state, n);
      if (stories[n] === html) continue;
      stories[n] = html;
      if (stack.children[n - 1]) stack.children[n - 1].outerHTML = html;
      else stack.insertAdjacentHTML('beforeend', html);
    }
    if (departure) stack.insertAdjacentHTML('beforeend', story(departure, departure.at, true));
    for (const person of stack.querySelectorAll('.lb-climbing')) person.classList.remove('lb-climbing');
    cab.style.setProperty('--story', at);
    if (cab.dataset.item !== (cargo || '')) {
      cab.innerHTML = cargo ? image(cargo) : '';
      cab.dataset.item = cargo || '';
    }
    needle.style.transform = rotate(at);
    el('count').textContent = safe(state) + ' / ' + total;
    el('cargo').textContent = names[cargo] || 'Empty';
    el('inventory').dataset.loaded = Boolean(cargo);
    buttons.forEach((button, n) => {
      button.disabled = !floors[n] || n === at || Boolean(state.failure) || won(state);
      button.dataset.lost = !floors[n];
      button.dataset.here = n === at;
      button.dataset.ready = n === ROOF && safe(state) === total;
    });
    tower.classList.toggle('lb-celebrate', !departure && won(state));
  }

  function animate(node, frames, duration, delay = 0, easing = 'ease-in-out') {
    const animation = node.animate(frames, { duration, delay, easing, fill: 'backwards' });
    animations.add(animation);
    return animation.finished.catch(() => {}).finally(() => animations.delete(animation));
  }

  function ride(prev, state) {
    const delta = state.at - prev.at;
    const duration = 360 + Math.abs(delta) * 90;
    const floor = tower.querySelector('.lb-leaving');
    sound.play('ride', duration / 1000);
    const tasks = [
      animate(cab, [
        { transform: translate(0, delta * 100) },
        { transform: translate(0, -Math.sign(delta) * 3), offset: .85 },
        { transform: translate(0, 0) },
      ], duration),
      animate(needle, [{ transform: rotate(prev.at) }, { transform: rotate(state.at) }], duration),
      animate(floor, [
        { transform: 'none', opacity: 1 },
        { transform: 'translateY(7%) rotate(1deg)', opacity: 1, offset: .23 },
        { transform: 'translateY(40%) rotate(-3deg) scale(.94)', opacity: .8, offset: .55 },
        { transform: 'translateY(115%) rotate(-6deg) scale(.8)', opacity: 0 },
      ], 445, duration, 'ease-in'),
      animate(stack.querySelector(`[data-floor="${prev.at}"].lb-void`), [
        { opacity: 0, transform: 'translateY(18%)' },
        { opacity: 1, transform: 'translateY(4%)', offset: .48 },
        { opacity: 1, transform: 'none' },
      ], 470, duration + 45),
    ];
    return Promise.all(tasks);
  }

  function evacuate(prev, state) {
    const { at, cargo } = prev;
    const room = prev.floors[at];
    const to = landing(prev, at);
    const route = tower.querySelector(`[data-floor="${at}"] .lb-route`);
    const startY = (to - at) * 100;
    const janitor = cargo === 'porter';
    sound.play(janitor ? 'mop' : 'climb');
    const tasks = [animate(route, [
      { opacity: 0, transform: 'scaleY(.12)' }, { opacity: 1, transform: 'none' },
    ], 320, janitor ? 500 : 0)];
    if (janitor) {
      tasks.push(animate(tower.querySelector('.lb-unlock'), [
        { opacity: 0, transform: 'translateX(-100%)' },
        { opacity: 1, transform: 'rotate(10deg)', offset: .4 },
        { opacity: 1, transform: 'rotate(85deg)', offset: .74 },
        { opacity: 0, transform: 'translateY(-40%) rotate(85deg)' },
      ], 670, 150));
      tasks.push(animate(tower.querySelector('.lb-mop'), [
        { opacity: 1, transform: 'scaleX(1)' },
        { opacity: 0, transform: 'scaleX(.12)' },
      ], 300, 260));
    }
    const moving = [...room.people];
    if (janitor) moving.unshift('porter');
    moving.forEach((id, i) => {
      const person = stack.querySelector(`[data-guest="${id}"]`);
      const from = id === 'porter' && janitor ? 1.7 : guestsX(room, room.people.indexOf(id));
      const end = guestsX(state.floors[to], state.floors[to].people.indexOf(id));
      const path = [
        { transform: translate(from, startY) },
        { transform: translate(80, startY), offset: .31 },
        { transform: translate(cargo === 'window' ? 94 : 85, startY / 2 - 5), offset: .52 },
        { transform: translate(89, 0), offset: .72 },
        { transform: translate(end, 0) },
      ];
      if (janitor && i === 0) {
        path.splice(1, 1,
          { transform: translate(76, startY), offset: .22 },
          { transform: translate(84, startY - 3), offset: .29 },
          { transform: translate(79, startY), offset: .35 });
      }
      person.classList.add('lb-climbing');
      tasks.push(animate(person, path, 950 + (to - at) * 110, i * 105 + (janitor && i ? 170 : 0), 'linear'));
    });
    return Promise.all(tasks);
  }

  return {
    draw,
    async perform(prev, state, action) {
      const reduce = el('motion').checked;
      const riding = action.type === 'ride';
      draw(state, riding && !reduce ? prev : null);
      sound.play('click');
      if (action.type === 'take') {
        if (state.cargo === 'porter') sound.play('porter');
        if (!reduce) animate(cab.firstChild, [
          { transform: `translate(${action.slot ? 425 : 245}%,-20%) rotate(9deg)` }, { transform: 'none' },
        ], 230);
      } else if (reduce) {
        sound.play(riding ? 'bell' : prev.cargo === 'porter' ? 'mop' : 'climb');
      } else if (riding) {
        await ride(prev, state);
      } else {
        el('count').textContent = safe(prev) + ' / ' + total;
        await evacuate(prev, state);
      }
    },
    stop() {
      for (const anim of animations) anim.cancel();
      animations.clear();
    },
    pause(paused) {
      root.dataset.frozen = paused;
      for (const anim of animations) {
        if (paused) anim.pause();
        else anim.play();
      }
    },
  };
}
