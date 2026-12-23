import { biteTime, canEat, danger, duration, moveTime, problem, report, risky, rowLabel } from './lesson.js';

const asset = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const teacher = { writing: 'write', turning: 'turn', watching: 'watch', question: 'ask', moving: 'smile' };
const portraits = { caught: 'caught', wrong: 'gulp', stealth: 'smug', honor: 'proud', gold: 'proud' };

function seating(room) {
  const camera = room.querySelector('.ff-camera');
  const aisle = room.querySelector('.ff-class');
  const seats = Array.from({ length: 8 }, (_, i) => {
    const desk = document.createElement('div');
    desk.className = 'ff-pupil';
    const pupil = new Image();
    pupil.src = asset('mate-' + (i + 1));
    desk.append(pupil);
    aisle.append(desk);
    return desk;
  });
  let position;
  const phone = matchMedia('(max-aspect-ratio: 4/5)');

  function move(row, force = false) {
    if (!force && row === position) return;
    position = row;
    const zoom = (5 - row) * (phone.matches ? .038 : .088);
    camera.style.transform = 'scale(' + (1 + zoom) + ')';
    // Each pair straddles the aisle. The nearest desks sweep past the camera.
    seats.forEach((desk, i) => {
      const distance = row - 1 - Math.floor(i / 2);
      desk.hidden = distance <= 0;
      if (desk.hidden) return;
      const depth = (4 - distance) / 3;
      const pass = Math.max(0, 1 - distance);
      const side = i % 2 ? 1 : -1;
      const offset = 18.8 + depth * 25 + pass * 33;
      const width = 14.5 + depth * 15 + pass * 33;
      const top = phone.matches ? 70 + 3 * depth : 62 - 14 * depth;
      desk.style.transform = 'translate3d(' + side * offset + 'cqw,' +
        (top + pass * 19) + 'cqh,0) scale(' + width / 28 + ')';
    });
  }

  phone.addEventListener('change', () => move(position, true));
  return (run, still) => {
    const moving = run.phase === 'moving' && run.calls <= 4 && !still;
    const t = Math.max(0, Math.min(1, (run.elapsed / moveTime - .15) / .68));
    move(run.row + (moving ? 1 - t * t * (3 - 2 * t) : 0));
  };
}

function instructions(run, hint) {
  if (danger(run)) return ['Hand up!', 'Flick or press Space'];
  if (run.phase === 'question') {
    const [math, answer] = problem(run);
    if (hint) return [math + ' = ' + answer, 'Show ' + answer + (answer === 1 ? ' finger' : ' fingers')];
    return run.choice ? ['Showing ' + run.choice, 'Lock it in!'] : ['Your turn!', 'Pick 1–5 fingers'];
  }
  if (run.phase === 'moving') return ['Excellent!', run.row === 1 ? 'Front row!' : 'Move up a row!'];
  if (run.phase !== 'writing') return ['Act normal.', 'Wait for green'];
  if (run.fry !== null && !run.bite) return ['To my mouth!', 'Or hold for gold'];
  if (run.bite > 0) return ['Shhh…', risky(run) ? 'Get ready to flick!' : 'Almost gone!'];
  if (hint) return ['Go for gold!', 'Eat late, then flick'];
  return risky(run) ? ['Risk it?', 'Eat now, then flick'] : ['Drag a fry here!', 'Or tap to eat'];
}

function signal(run, hint) {
  switch (run.phase) {
    case 'turning': return danger(run) ? ['raise', '↑ Flick up now!'] : ['watch', 'He’s turning!'];
    case 'watching': return ['watch', 'Don’t eat!'];
    case 'question': return ['quiz', hint ? 'Answer: ' + problem(run)[1] : 'How many fingers?'];
    case 'moving': return ['pass', run.calls === 5 ? 'Top of the class!' : 'Excellent! Move up a row!'];
    case 'result': return ['done', 'Class dismissed'];
    default:
      if (run.bite && !risky(run)) return ['safe', 'Chew quietly…'];
      return risky(run) ? ['gold', 'Risk a close call!'] : ['safe', 'Safe to eat'];
  }
}

export function classroom(root) {
  const find = selector => root.querySelector(selector);
  const desk = seating(find('.ff-room'));
  const chips = [...root.querySelectorAll('.ff-fries i')];
  const choices = [...root.querySelectorAll('.ff-hand button')];
  const answer = find('.ff-answer');
  const face = find('.ff-face img');
  const carton = find('.ff-carton');
  const raise = find('.ff-raise');
  const meter = find('.ff-signal .ff-track i');
  const chew = find('.ff-chew');
  const progress = chew.querySelector('i');
  const loose = find('.ff-loose');
  const cover = find('.ff-cover');
  const again = find('[data-ff="again"]');
  const motion = find('#ff-help input');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  motion.checked = reduce.matches;
  reduce.addEventListener('change', () => { motion.checked = reduce.matches; });

  // Pre-decode each new expression before the first timed turn.
  for (const name of [...Object.values(teacher).map(pose => 'teacher-' + pose),
    'chew', 'gulp', 'smug', 'proud', 'caught', 'hand-1', 'hand-2', 'hand-3', 'hand-4', 'hand-5']) {
    const sprite = new Image();
    sprite.src = asset(name);
    sprite.decode().catch(() => {});
  }

  function picture(img, name) {
    if (img.dataset.pose === name) return;
    img.dataset.pose = name;
    img.src = asset(name);
  }

  function looseFry(index, x, y) {
    const box = find('.ff-stage').getBoundingClientRect();
    picture(loose, 'fry-' + [1, 2, 1, 3, 2][index]);
    loose.style.left = x - box.left + 'px';
    loose.style.top = y - box.top + 'px';
    loose.hidden = false;
    root.toggleAttribute('data-drag', true);
  }

  function clearFry() {
    root.removeAttribute('data-drag');
    loose.hidden = true;
  }

  function bite(index) {
    const crumbs = find('.ff-crumbs');
    crumbs.replaceChildren();
    if (motion.checked || reduce.matches) return;
    if (index !== null) {
      const fry = carton.getBoundingClientRect();
      const target = face.getBoundingClientRect();
      const flying = loose.cloneNode();
      picture(flying, 'fry-' + [1, 2, 1, 3, 2][index]);
      flying.hidden = false;
      flying.style.left = flying.style.top = '0px';
      const stage = find('.ff-stage');
      const bounds = stage.getBoundingClientRect();
      stage.append(flying);
      const from = 'translate(' + (fry.left + fry.width * (.15 + .15 * index) - bounds.left) +
        'px,' + (fry.top - fry.height * .32 - bounds.top) + 'px)';
      const to = 'translate(' + (target.left + target.width / 2 - bounds.left) + 'px,' +
        (target.top + target.height * .7 - bounds.top) + 'px)';
      flying.animate([{ transform: from }, { transform: to + ' rotate(85deg) scale(.1)' }],
        { duration: 210, easing: 'ease-out' }).onfinish = () => flying.remove();
    }
    for (let i = 0; i < 9; i++) {
      const crumb = document.createElement('i');
      crumb.style.setProperty('--dx', (Math.random() - .5) * 3200 + '%');
      crumb.style.setProperty('--dy', (Math.random() - .35) * 2400 + '%');
      crumbs.append(crumb);
    }
  }

  function grade(run, paused) {
    cover.hidden = !paused && !run.outcome;
    find('.ff-stage').inert = !cover.hidden;
    if (cover.hidden) return;
    const [mark, title, comment] = paused ?
      ['', 'Class paused', 'Your fries are safe.'] : report(run);
    const total = run.calls + (run.calls === 1 ? ' close call' : ' close calls');
    find('.ff-kicker').textContent = paused ? 'Recess' : ['caught', 'wrong'].includes(run.outcome) ?
      'Office referral' : run.outcome === 'gold' ? 'Award for participation' : 'Report card';
    picture(find('.ff-picture img'), paused ? 'plane' : portraits[run.outcome]);
    const letter = find('.ff-picture b');
    letter.textContent = mark;
    letter.hidden = !mark;
    find('#ff-headline').textContent = title;
    find('.ff-comment').textContent = comment;
    find('.ff-totals').textContent = run.eaten + '/5 fries · ' + total + ' · ' + rowLabel(run);
    again.textContent = paused ? 'Resume' : 'Play again';
    again.focus({ preventScroll: true });
  }

  let previous;
  function draw(run, hint, paused) {
    const { phase, choice, bite, fry, outcome } = run;
    const question = phase === 'question';
    const eating = !!bite || question;
    const [tone, label] = signal(run, hint);
    const still = motion.checked || reduce.matches;
    const remaining = duration(run) - run.elapsed;
    const progressKey = [phase, tone, choice, !!bite, fry, run.eaten, outcome, hint, paused, run.paused, still].join();
    desk(run, still);
    if (Number.isFinite(remaining)) meter.style.transform = 'scaleX(' + remaining / duration(run) + ')';
    if (bite) progress.style.transform = 'scaleX(' + (1 - bite / biteTime) + ')';
    if (previous === progressKey) return;
    previous = progressKey;

    root.dataset.phase = phase;
    root.dataset.tone = tone;
    root.dataset.outcome = outcome || '';
    root.toggleAttribute('data-still', still);
    root.toggleAttribute('data-frozen', run.paused);
    root.toggleAttribute('data-chewing', eating);
    const [math, result] = problem(run);
    root.toggleAttribute('data-long', math.length > 5);
    find('.ff-math span').textContent = math + ' = ' + (phase === 'moving' ? result : '?');
    picture(find('.ff-teacher img'), 'teacher-' + (teacher[phase] || 'watch'));
    find('.ff-signal strong').textContent = label;
    meter.parentElement.hidden = !Number.isFinite(remaining);
    const [note, extra] = instructions(run, hint);
    find('#ff-note').textContent = note;
    find('.ff-script small').textContent = extra;
    find('.ff-score strong').textContent = rowLabel(run);
    find('#ff-eaten').textContent = run.eaten + '/5';
    find('#ff-calls').textContent = run.calls + '/5';
    picture(face, danger(run) ? 'gulp' : eating ? 'chew' :
      phase === 'moving' ? 'proud' : phase === 'writing' ? 'hungry' : 'smug');
    chew.hidden = !eating;
    chew.querySelector('.ff-track').hidden = question;
    chew.querySelector('span').textContent = question ? 'Mmmph…' : 'Chewing';
    chips.forEach((chip, index) => { chip.hidden = run.gone.has(index) || fry === index; });
    carton.setAttribute('aria-disabled', String(!canEat(run)));
    raise.setAttribute('aria-disabled', String(!danger(run) || run.paused));
    answer.hidden = !question;
    if (question) {
      picture(find('.ff-hand img'), 'hand-' + (choice || 5));
      choices.forEach((button, index) => button.setAttribute('aria-pressed', String(choice === index + 1)));
      find('[data-ff="submit"]').disabled = !choice;
    }
    find('[data-ff="hint"]').setAttribute('aria-pressed', String(hint));
    const pause = find('[data-ff="pause"]');
    pause.disabled = !!outcome;
    pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    pause.querySelector('span').textContent = paused ? 'Resume' : 'Pause';
    if (cover.hidden === !!(paused || outcome)) grade(run, paused);
  }

  return { draw, bite, looseFry, clearFry };
}
