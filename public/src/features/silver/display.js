import { athletes, budget, contract, finals, limits } from './rules.js';
import { kits } from './track.js';

const metres = cm => (cm / 100).toFixed(2) + ' m';
const places = ['Foul', 'Gold', 'Silver', 'Bronze', 'Fourth'];
const label = rank => places[rank ?? 0];
const portrait = new URL('./art/sponsor.webp', import.meta.url).href;
const furious = new URL('./art/fired.webp', import.meta.url).href;
const medal = new URL('./art/medal.svg', import.meta.url).href;

export function display(root, get) {
  const set = (id, value) => { get(id).textContent = value; };
  const rows = athletes.map((name, index) => {
    const row = document.createElement('div');
    if (index === 2) row.className = 'slv-player';
    row.style.setProperty('--kit', kits[index]);
    const number = document.createElement('i');
    number.textContent = index + 1;
    const info = document.createElement('small');
    const record = document.createElement('strong');
    row.append(number, name, info, record);
    get('marks').append(row);
    return { info, record };
  });

  function scoreboard({ mode, index, meet, posted, jumps, active }) {
    set('final', 'Final ' + (index + 1) + ' / ' + finals.length);
    set('meet', meet.name);
    set('wind', (meet.wind > 0 ? '+' : '−') + (Math.abs(meet.wind) / 10).toFixed(1) + ' m/s');
    const ranks = jumps.map(jump => jump.mark).slice(0, posted);
    for (const [i, { info, record }] of rows.entries()) {
      const { mark } = jumps[i];
      const known = i < posted;
      const preview = !known && mode === 'plan';
      const rank = 1 + ranks.filter((n, j) => n > mark || (j < i && n === mark)).length;
      const current = active?.bib === i + 1;
      info.textContent = known ? (mark === null ? '' : label(rank)) :
        preview ? 'Est.' : current ? 'Up' : '';
      record.dataset.foul = String((known || preview) && mark === null);
      record.textContent = known || preview ? (mark === null ? 'FOUL' : metres(mark)) : '—';
    }
  }

  function desk(state) {
    const { index, results, mode, plan, jumps } = state;
    const [you, knox] = jumps.slice(2);
    const { stamina, reserve, cap } = budget(state);
    const left = finals.length - index - 1;
    const slider = get('effort');
    const edit = mode === 'plan';
    set('cost', plan.effort);
    set('stamina', stamina);
    set('reserve', left ? reserve + ' left for ' + left + (left === 1 ? ' final' : ' finals') : reserve + ' left after this final');
    set('silvers', contract(results).silvers + ' / 3');
    slider.disabled = !edit || !cap;
    slider.max = cap;
    slider.value = plan.effort;
    slider.style.setProperty('--fill', (cap ? plan.effort / cap * 100 : 0) + '%');
    get('more').disabled = !edit || plan.effort === cap;
    get('less').disabled = !edit || !plan.effort;
    get('back').disabled = !edit || plan.start === limits.far;
    get('forward').disabled = !edit || plan.start === limits.near;
    set('distance', metres(plan.start));
    get('start').setAttribute('aria-valuenow', plan.start);
    get('start').setAttribute('aria-valuetext', metres(plan.start));
    set('speed', (you.speed / 100).toFixed(2) + ' m/s');
    for (const [id, { toe }] of [['you', you], ['knox', knox]]) {
      get(id).dataset.foul = String(toe > 0);
      set(id, toe > 0 ? 'Foul +' + toe + ' cm' : toe < 0 ? -toe + ' cm back' : 'On line');
    }
  }

  function result({ results, jumps }) {
    const { place } = results.at(-1);
    const { status, silvers } = contract(results);
    const fired = status === 'fired';
    const won = status === 'won';
    const missed = status === 'missed';
    const outcome = label(place);
    const title = fired ? 'You’re fired!' : won ? 'Deal sealed!' : missed ? 'Deal lost' : outcome;
    const note = fired ? '“Gold? I make SILVER medals!”' :
      won ? silvers + ' silvers. Your sponsor renews!' :
      missed ? 'You needed three silvers. Retry or undo a final.' :
      place === 2 ? (jumps[3].mark === null ? 'Knox fouled. You split the field.' : 'Knox took gold. Just as planned.') :
      silvers < results.length - 1 ? 'Undo a final to get back in the running.' :
      'That’s your one miss. Only silver from here.';
    get('verdict').dataset.outcome = status;
    get('prize').src = fired ? furious : won || place === 2 ? medal : portrait;
    set('kicker', 'Final ' + results.length + (status === 'active' ? ' · Official' : ' · ' + outcome));
    set('title', title);
    set('detail', note);
    set('phase', outcome);
    set('message', fired ? 'Gold ends the deal. Retry this final or start over.' :
      won ? 'Contract renewed! Four finals without a gold.' :
      missed ? 'Not enough silvers. Retry or start a new championship.' :
      'Up next: ' + finals[results.length].name + '. Retry refunds this run’s effort.');
    set('action', status === 'active' ? 'Next' : 'New meet');
  }

  function call({ mode, active, tip, jumps }) {
    if (mode === 'rivals') {
      set('phase', athletes[active.bib - 1]);
      set('message', 'Rivals jump first. Aim for second, not first.');
      set('action', 'Wait');
    } else if (mode === 'run') {
      set('phase', active.bib === 3 ? 'Your run' : 'Knox +1');
      set('message', active.bib === 3 ? 'Six steps to takeoff. Knox follows your prints.' :
        'One extra stride. A toe past the line is a foul.');
      set('action', 'Live');
    } else if (mode === 'plan') {
      set('action', 'Jump');
      if (tip) {
        set('phase', 'Hint');
        set('message', tip.empty ? 'Too tired for silver. Undo a final or save your effort.' :
          metres(tip.start) + ' · Effort ' + tip.effort + ' · ' + (tip.clean ? 'Let Knox take gold.' : 'Make Knox foul.'));
      } else {
        set('phase', 'Your turn');
        set('message', jumps[2].toe > 0 ? 'You’ll foul! Drag left or lower your effort.' :
          jumps[3].toe > 0 ? 'Knox will foul. Land between Ríos and Park for silver.' :
          'Knox will pass you. Beat both rivals for silver.');
      }
    }
  }

  function update(state) {
    const { mode, tip } = state;
    root.dataset.mode = mode;
    get('handle').hidden = mode !== 'plan';
    get('hint').disabled = mode !== 'plan';
    get('hint').setAttribute('aria-pressed', String(!!tip));
    get('retry').disabled = mode === 'rivals';
    get('run').disabled = mode !== 'plan' && mode !== 'result';
    get('verdict').hidden = mode !== 'result';
    get('boss').src = contract(state.results).status === 'fired' ? furious : portrait;
    scoreboard(state);
    desk(state);
    if (mode === 'result') result(state);
    else call(state);
  }

  function show(page, state) {
    const dialog = get('dialog');
    const { results, index } = state;
    const confirm = page === 'confirm';
    dialog.dataset.page = page;
    set('heading', confirm ? 'Start over?' : page === 'help' ? 'Sponsor brief' : 'Paused');
    set('resume', confirm ? 'Cancel' : 'Resume');
    get('brief').hidden = page !== 'help';
    get('record').hidden = page !== 'pause';
    get('confirm').hidden = !confirm;
    get('undo').hidden = confirm;
    get('undo').disabled = !results.length;
    set('reset', confirm ? 'Yes, reset championship' : 'Reset championship');
    set('budget', budget(state).stamina + ' stamina · ' + contract(results).silvers + ' of 3 silvers');
    get('finals').replaceChildren(...finals.map((meet, i) => {
      const entry = document.createElement('li');
      const note = document.createElement('b');
      const result = results[i];
      note.textContent = result ? label(result.place) + ' · −' + result.effort : i === index ? 'Current' : '—';
      entry.append(meet.name, note);
      return entry;
    }));
    if (!dialog.open) dialog.showModal();
    else get('resume').focus();
    dialog.scrollTop = 0;
  }

  return { update, show };
}
