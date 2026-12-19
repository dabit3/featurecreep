import { createCommons } from './commons.js';
import { SEED_SPACES, buildSeedCloud } from './seeds.js';
import { processCapture, projectImage, samplePhoto } from './capture.js';
import { decodeSpace, encodeSpace, toSplat, EYE_HEIGHT } from './scan.js';

const STORAGE_KEY = 'featurecreep.irlSpaces.v1';
const SHARE_POINTS = 6000, STORE_POINTS = 24000, MAX_STORED = 8;

function readStored() {
  try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
}
function writeStored(entries) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); return true; } catch { return false; }
}

export function mountIrlSpaces({ renderer, keys, toast, onExit }) {
  const $ = (selector) => document.querySelector(selector);
  const main = $('#main'), panel = $('#irl-panel'), list = $('#irl-list'), here = $('#irl-here');
  let commons = null, active = false, fly = false, yaw = 0, pitch = -.05, glide = null, current = null, lastHere = 0;
  const position = { x: 0, y: EYE_HEIGHT, z: 6 };
  const spaces = [];
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');

  function ensureCommons() {
    if (commons) return;
    commons = createCommons(renderer);
    SEED_SPACES.forEach((seed) => addSpace({ id: seed.id, name: seed.name, place: seed.place, cloud: buildSeedCloud(seed, 420), own: false }));
    for (const entry of readStored()) {
      decodeSpace(entry.data).then(({ cloud }) => addSpace({ id: entry.id, name: entry.name, place: entry.place, cloud, own: true, data: entry.data }))
        .catch(() => {});
    }
  }

  function addSpace(space) {
    const existing = spaces.findIndex((item) => item.id === space.id);
    if (existing >= 0) spaces[existing] = space; else spaces.push(space);
    commons.addSpace(space, spaces.indexOf(space));
    renderList();
    return space;
  }

  function removeSpace(space) {
    const index = spaces.indexOf(space); if (index < 0) return;
    spaces.splice(index, 1); commons.removeSpace(space.id);
    // Later plots slide down so the rings stay tidy.
    spaces.slice(index).forEach((item, offset) => commons.addSpace(item, index + offset));
    writeStored(readStored().filter((entry) => entry.id !== space.id));
    current = null; renderList(); renderHere(true);
    toast(`${space.name} removed from this browser.`);
  }

  function renderList() {
    list.replaceChildren(...spaces.map((space) => {
      const item = document.createElement('li');
      const button = document.createElement('button'); button.type = 'button'; button.className = `irl-space${space.own ? ' own' : ''}${current === space ? ' current' : ''}`;
      const name = document.createElement('strong'); name.textContent = space.name;
      const place = document.createElement('small'); place.textContent = space.own ? `Yours / ${space.place}` : space.place;
      const go = document.createElement('span'); go.textContent = 'Visit ↗'; go.setAttribute('aria-hidden', 'true');
      button.append(name, place, go); button.setAttribute('aria-label', `Visit ${space.name}`);
      button.addEventListener('click', () => visit(space));
      item.append(button); return item;
    }));
    $('#irl-count').textContent = String(spaces.length).padStart(2, '0');
  }

  function renderHere(force = false) {
    const near = commons?.nearest(position);
    const space = near && near.distance < 13 ? near.space : null;
    if (space === current && !force) return;
    current = space; renderList();
    here.hidden = !space;
    $('#flight-mode').textContent = space ? `IRL COMMONS / ${space.name.toUpperCase()}` : 'EARTH / IRL COMMONS';
    if (!space) return;
    $('#irl-here-name').textContent = space.name;
    $('#irl-here-place').textContent = space.own ? `Your ${space.kind ? space.kind.toLowerCase() : 'scan'}. Saved in this browser.` : space.place;
    $('#irl-rename').hidden = !space.own; $('#irl-remove').hidden = !space.own;
    $('#irl-rename').value = space.name;
    $('#irl-share-link').hidden = true;
  }

  function setPanelOpen(open) {
    panel.classList.toggle('open', open);
    $('#irl-panel-toggle').setAttribute('aria-expanded', String(open));
  }

  function visit(space, instant = false) {
    const view = commons.viewpoint(space.id); if (!view) return;
    const target = { x: view.x, z: view.z, yaw: view.yaw };
    if (instant || reducedQuery.matches) { Object.assign(position, { x: target.x, z: target.z, y: EYE_HEIGHT }); yaw = target.yaw; pitch = -.05; fly = false; }
    else glide = { time: 0, from: { ...position, yaw }, to: target };
    setPanelOpen(false);
    toast(`Entering ${space.name}.`);
  }

  function enter(spaceId) {
    ensureCommons();
    active = true; keys.clear(); main.classList.add('irl-mode');
    setPanelOpen(false);
    setTouchLabels(true);
    panel.hidden = false; $('#irl-hint').hidden = false;
    $('#location-label').textContent = 'EARTH';
    Object.assign(position, { x: 4, y: EYE_HEIGHT, z: -4 }); yaw = .12; pitch = -.05; fly = false; current = undefined;
    const target = spaces.find((space) => space.id === spaceId);
    if (target) visit(target, true);
    renderHere(true);
  }

  function exit() {
    active = false; glide = null; keys.clear(); main.classList.remove('irl-mode');
    setTouchLabels(false);
    panel.hidden = true; here.hidden = true; $('#irl-hint').hidden = true;
    $('#location-label').textContent = 'SOL SYSTEM';
  }

  function setTouchLabels(walking) {
    for (const [code, flight, walk] of [['KeyW', 'Thrust', 'Walk'], ['ShiftLeft', 'Boost', 'Run']]) {
      const button = $(`#mobile-controls [data-key="${code}"]`);
      button.textContent = walking ? walk : flight;
      button.setAttribute('aria-label', button.textContent);
    }
  }

  function toggleFly() {
    fly = !fly; if (!fly) position.y = EYE_HEIGHT;
    toast(fly ? 'Free camera. Look up or down and W to drift. V to walk again.' : 'Back on your feet.');
  }

  function look(dx, dy) {
    glide = null;
    yaw -= dx * .0042; pitch = Math.max(-1.45, Math.min(1.45, pitch - dy * .0042));
  }

  function update(dt) {
    if (!active) return;
    if (glide && dt > 0) {
      glide.time += dt; const t = Math.min(1, glide.time / 1.4), ease = t * t * (3 - 2 * t);
      position.x = glide.from.x + (glide.to.x - glide.from.x) * ease; position.z = glide.from.z + (glide.to.z - glide.from.z) * ease;
      position.y = EYE_HEIGHT + Math.sin(t * Math.PI) * (fly ? 0 : 4) + (glide.from.y - EYE_HEIGHT) * (1 - ease);
      let turn = glide.to.yaw - glide.from.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      yaw = glide.from.yaw + turn * ease; pitch *= 1 - ease * .2;
      if (t >= 1) { glide = null; fly = false; }
    } else if (dt > 0) {
      const has = (...codes) => codes.some((code) => keys.has(code));
      if (has('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE')) glide = null;
      yaw += ((has('KeyA', 'ArrowLeft') ? 1 : 0) - (has('KeyD', 'ArrowRight') ? 1 : 0)) * dt * 1.7;
      const run = has('ShiftLeft', 'ShiftRight'), speed = (fly ? 6 : 2.6) * (run ? 2.6 : 1) * dt;
      const forward = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0), strafe = (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
      const lift = fly ? Math.cos(pitch) : 1;
      position.x += (-Math.sin(yaw) * forward * lift + Math.cos(yaw) * strafe) * speed;
      position.z += (-Math.cos(yaw) * forward * lift - Math.sin(yaw) * strafe) * speed;
      if (fly) position.y = Math.max(.3, Math.min(70, position.y + Math.sin(pitch) * forward * speed + (has('Space') ? speed : 0)));
      const distance = Math.hypot(position.x, position.z);
      if (distance > 160) { position.x *= 160 / distance; position.z *= 160 / distance; }
    }
    lastHere += dt;
    if (lastHere > .25) { renderHere(); lastHere = 0; }
    commons.render(dt, { position, yaw, pitch, reducedMotion: reducedQuery.matches });
  }

  function progress(fraction, label) {
    $('#irl-progress').hidden = fraction >= 1;
    $('#irl-progress-label').textContent = label;
    $('#irl-progress-bar').style.width = `${Math.round(fraction * 100)}%`;
  }

  let busy = false;
  async function persist(space) {
    try {
      space.data = await encodeSpace(space, STORE_POINTS);
      const stored = readStored().filter((entry) => entry.id !== space.id);
      stored.push({ id: space.id, name: space.name, place: space.place, data: space.data, createdAt: space.createdAt });
      while (stored.length > MAX_STORED) stored.shift();
      if (!writeStored(stored)) toast('Browser storage is full, so this space lasts until you close the tab. Share it to keep it.');
    } catch { toast('This browser cannot save spaces. Share it to keep it.'); }
  }

  async function importCapture(run, label) {
    if (busy) return; busy = true; ensureCommons();
    try {
      progress(.02, label);
      const { cloud, kind } = await run();
      const own = spaces.filter((space) => space.own).length + 1;
      const space = addSpace({ id: `scan-${Date.now().toString(36)}`, name: `My space ${own}`, place: kind, kind, cloud, own: true, createdAt: new Date().toISOString() });
      progress(1, 'Done');
      visit(space);
      persist(space);
    } catch (error) {
      progress(1, ''); toast(error instanceof Error && error.message ? error.message : 'That capture could not be read.');
    } finally { busy = false; }
  }

  for (const input of [$('#irl-camera'), $('#irl-file')]) {
    input.addEventListener('change', () => {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      importCapture(() => processCapture(file, { sweep: Number($('#irl-sweep').value), onProgress: progress }), 'Reading capture');
    });
  }
  $('#irl-sample').addEventListener('click', () => {
    const canvas = samplePhoto();
    importCapture(() => projectImage(canvas, canvas.width, canvas.height, progress), 'Projecting sample photo');
  });
  $('#irl-panel-toggle').addEventListener('click', () => {
    setPanelOpen(!panel.classList.contains('open'));
  });
  $('#irl-share').addEventListener('click', async () => {
    if (!current) return;
    try {
      const code = await encodeSpace(current, SHARE_POINTS);
      const url = `${location.origin}${location.pathname}#space=${code}`;
      const field = $('#irl-share-link'); field.value = url; field.hidden = false; field.select();
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: `${current.name} on FeatureCreep`, url });
      else { await navigator.clipboard.writeText(url); toast('Link copied. It includes a copy of your space.'); }
    } catch (error) { if (error?.name !== 'AbortError') toast('Copy the link from the box below.'); }
  });
  $('#irl-download').addEventListener('click', () => {
    if (!current) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([toSplat(current.cloud)], { type: 'application/octet-stream' }));
    link.download = `${current.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'space'}.splat`;
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $('#irl-remove').addEventListener('click', () => { if (current?.own) removeSpace(current); });
  $('#irl-rename').addEventListener('change', (event) => {
    if (!current?.own) return;
    const name = event.target.value.trim().slice(0, 32); if (!name) return;
    current.name = name; commons.addSpace(current, spaces.indexOf(current)); renderList(); renderHere(true);
    const stored = readStored(); const entry = stored.find((item) => item.id === current.id);
    if (entry) { entry.name = name; writeStored(stored); }
  });
  $('#irl-exit').addEventListener('click', () => onExit());

  async function openSharedLink() {
    const match = location.hash.match(/^#space=([\w-]+)$/);
    if (!match) return null;
    try {
      const { name, cloud } = await decodeSpace(match[1]);
      ensureCommons();
      const space = addSpace({ id: `shared-${match[1].slice(-12)}`, name, place: 'Shared with you', cloud, own: false });
      return space.id;
    } catch { toast('That shared space link is damaged. Ask for a fresh one.'); return null; }
  }

  return { get active() { return active; }, enter, exit, update, look, toggleFly, openSharedLink };
}
