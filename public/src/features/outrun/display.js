import { missions, moons, podColors, podLetter } from './rescue.js';

export const number = value => String(value).padStart(2, '0');

const portrait = index => `<span class="ot-face" aria-hidden="true" style="background-position:${index % 3 * 50}% ${Math.floor(index / 3) * 100}%"></span>`;
const rank = score => `<span class="ot-rank" role="img" aria-label="${score} of 3 marks">${[1, 2, 3].map(i => `<i class="${i <= score ? 'lit' : ''}"></i>`).join('')}</span>`;
const field = '<div class="ot-field"></div>';
const pilot = signal => `<div class="ot-pilot">${portrait(signal.index)}<div><span>Pilot</span><b>${signal.pilot}</b></div></div>`;
const pod = signal => `<strong style="color:${podColors[signal.pod]}">Pod ${podLetter(signal.pod)}</strong>`;

function telemetry(rescue) {
  const { signal, distance } = rescue;
  const when = distance ? distance + ' min ago' : 'Present';
  return `<div class="ot-telemetry">
    <span><b>${number(signal.index + 1)}</b> / ${number(missions.length)}<i></i>${signal.name}</span>
    <span class="ot-time" data-past="${!!distance}">${when}</span>
  </div>`;
}

export function echoText(rescue) {
  const { view, distance } = rescue;
  if (!rescue.wrongExit) return '';
  const event = { wreck: 'Only debris.', transit: 'Still in flight.', station: 'No launch yet.',
    launch: 'Still launching.', landing: 'The pod has landed.' }[view];
  const later = distance > rescue.goal;
  return event + (later ? ' Jump closer for later light.' : ' Jump farther for earlier light.');
}

function receiver(rescue) {
  const { signal, stage, visits } = rescue;
  const search = stage === 'search';
  const intro = `${signal.station} Station is gone. Its last launch was <strong>${signal.launch} minutes ago</strong>.`;
  const track = `${signal.pilot.split(' ')[0]} left in ${pod(signal)} <strong>${signal.launch} min ago</strong>. The flight took <strong>${signal.travel} min</strong>.`;
  const hint = search ? 'One light-minute away shows you one minute ago.' : 'Jump closer. How long ago did the pod land?';
  const echo = echoText(rescue);
  return telemetry(rescue) + `
    <div class="ot-copy">
      ${pilot(signal)}
      <h2>${search ? 'Find the launch' : 'Follow the pod'}</h2>
      <p>${search ? intro : track} ${hint}</p>
      ${echo ? `<p class="ot-echo" role="status">${echo}</p>` : ''}
    </div>
    ${field}
    <div class="ot-tuner">
      <div class="ot-scale">
        <div class="ot-legend"><span>Wormhole exit <span class="ot-units">· light-minutes</span></span>
          <span id="ot-reading" aria-live="polite">Select distance</span></div>
        <div class="ot-exits" role="group" aria-label="Distance in light-minutes">
          ${signal.exits.map(distance => `<button aria-pressed="false" data-exit="${distance}"
            aria-label="${distance} light-minutes${visits.has(distance) ? ', visited' : ''}"
            class="${visits.has(distance) ? 'visited' : ''}">${distance}</button>`).join('')}
        </div>
      </div>
      <button class="ot-primary" data-command="jump" disabled>Jump</button>
    </div>`;
}

function chart(rescue) {
  const { signal, stage, ruledOut } = rescue;
  const past = stage === 'landing';
  const pilotName = signal.pilot.split(' ')[0];
  const latest = [...ruledOut].at(-1);
  const message = latest !== undefined ? `No signal on ${moons[latest].name}. Try another moon.`
    : 'The moons have moved. Select one to fly there.';
  return telemetry(rescue) + `
    <div class="ot-orbit-heading">
      <h2>${past ? 'Watch the landing' : 'Which moon?'}</h2>
      <p role="status">${past ? `Remember the moon where ${pilotName} landed in ${pod(signal)}.` : message}</p>
    </div>
    <div class="ot-field">
      ${!past ? signal.present.map((id, i) => `<button class="ot-moon" data-moon="${id}"
        aria-label="${moons[id].name}, ${moons[id].surface}${ruledOut.has(id) ? ', no signal' : ''}"
        ${ruledOut.has(id) ? 'disabled' : ''}>
        <span><small>${i + 1}</small>${moons[id].name}</span>
      </button>`).join('') : ''}
      ${past ? `<span class="ot-sr">${signal.tracks.map((id, i) => `Pod ${podLetter(i)} lands on ${moons[id].surface}.`).join(' ')}</span>` : ''}
    </div>
    <div class="ot-actions">
      ${past ? '<button class="ot-primary" data-command="jump">Return to present</button>'
        : '<button class="ot-secondary" data-command="jump">Replay landing</button>'}
    </div>`;
}

function flight(rescue) {
  const { signal } = rescue;
  return `<div class="ot-telemetry">
      <span><b>${moons[signal.target].name}</b><i></i>Present</span>
      <span id="ot-beacons"></span>
    </div>
    ${field}
    <div class="ot-instruments">
      <div class="ot-flight-time"><i></i></div>
      <b role="status" id="ot-guidance"></b>
      <span>Tap or drag to steer <span class="ot-keys">· WASD or arrows</span></span>
    </div>`;
}

function report(rescue, scores) {
  const { stage, signal, flight, score } = rescue;
  const rescued = stage === 'rescued';
  const following = scores.findIndex((score, i) => i > signal.index && !score);
  const next = following < 0 ? scores.findIndex(score => !score) : following;
  const complete = next < 0;
  return `${field}<div class="ot-end">
    <div class="ot-report">
      <span class="ot-overline">${rescued ? 'Rescue complete' : 'Approach interrupted'} / ${moons[signal.target].name}</span>
      <h2>${rescued ? signal.pilot.split(' ')[0] + ' is safe' : 'Signal lost'}</h2>
      ${rescued ? `<div class="ot-quote">${portrait(signal.index)}<p>“${signal.reply}”<b>${signal.pilot}</b></p></div>
        <div class="ot-summary">${rank(score)} <span>${complete ? 'All pilots home' : scores.filter(Boolean).length + ' of ' + missions.length + ' rescued'}</span></div>
        <p class="ot-result">${!rescue.errors ? 'Perfect route' : 'Route corrected'} · ${!flight.missed ? 'All beacons cleared' : flight.missed + ' missed'}</p>`
      : `<p>${flight.final ? 'Stay over the pilot until the lift reaches 100%.' :
        'Three missed beacons. Keep the ship inside the ring until the countdown ends.'}</p>`}
      <div class="ot-actions">
        ${rescued ? (complete ? '<button class="ot-primary" data-command="home">Finish</button>'
            : `<button class="ot-primary" data-mission="${next}">Next mission</button>`)
          : '<button class="ot-primary" data-command="retry">Retry flight</button>'}
        <button class="ot-secondary" data-command="restart">Replay mission</button>
      </div>
      <button class="ot-link" data-command="missions">All missions</button>
    </div>
  </div>`;
}

export function screen(rescue, scores) {
  switch (rescue.stage) {
    case 'search': case 'track': return receiver(rescue);
    case 'landing': case 'chart': return chart(rescue);
    case 'flight': return flight(rescue);
    default: return report(rescue, scores);
  }
}

export function panelContent(page, rescue, scores) {
  const resume = '<button class="ot-primary" data-command="close">Resume</button>';
  if (page === 'help') return `
    <span class="ot-overline">Flight manual</span>
    <h2 id="ot-panel-title">How to play</h2>
    <ol class="ot-guide">
      <li><b>Outrun the light</b>Jump through a wormhole. At 48 light-minutes from a station, you see it as it was 48 minutes ago.</li>
      <li><b>Catch the landing</b>Note your pilot’s pod letter. Subtract its flight time from the launch age. Jump to that distance to see it land.</li>
      <li><b>Choose a moon</b>Remember the surface, not the position. Return to the present and select the same moon.</li>
      <li><b>Bring the pilot home</b>Tap, drag or use WASD / arrows to stay in each ring as time runs out. Three misses break the signal. Hover over the pilot to lift them aboard.</li>
    </ol>
    <p class="ot-note">Earn a mark for the rescue, a clean route and a flight without misses.</p>
    <button class="ot-primary" data-command="close">Got it</button>`;
  if (page === 'missions') return `
    <span class="ot-overline">${scores.filter(Boolean).length} / ${missions.length} pilots home</span>
    <h2 id="ot-panel-title">Missions</h2>
    <div class="ot-roster">${missions.map((mission, index) => `
      <button data-mission="${index}">
        <span>${number(index + 1)}</span>${portrait(index)}
        <span><b>${mission.name}</b><small>${mission.pilot} · ${mission.pods} pod${mission.pods === 1 ? '' : 's'}</small></span>
        ${rank(scores[index])}
      </button>`).join('')}</div>`;
  return `
    <span class="ot-overline">Mission ${number(rescue.signal.index + 1)} / ${rescue.signal.name}</span>
    <h2 id="ot-panel-title">Paused</h2>
    <div class="ot-options">
      ${resume}
      <button class="ot-secondary" data-command="restart">Restart mission</button>
      <button class="ot-secondary" data-command="missions">All missions</button>
      <button class="ot-secondary" data-command="help">How to play</button>
      <button class="ot-secondary" data-command="home">Title screen</button>
    </div>`;
}
