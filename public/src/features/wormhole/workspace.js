import { gate, H, clamp } from './flight.js';
import { desk, slide, point, POPUP_STEP } from './layout.js';
import { field } from './scene.js';

export function workspace(root, art, controls) {
  const area = root.querySelector('#wh-desk');
  const frames = [...area.querySelectorAll('.wh-window')];
  const canvases = frames.map(el => el.querySelector('canvas'));
  const fields = canvases.map((canvas, i) => field(canvas, i, art));
  const cable = area.querySelector('#wh-cable');
  const spectrum = area.querySelector('#wh-spectrum');
  let stacked, bar, width, height, split, grip, pilot;
  let paintedAt, paintedLink, paintedTarget;
  let offsets = [-36, 36], nudges = [0, 0];
  let shift = 0;

  function position() {
    const rects = desk(width, height, bar, stacked, offsets, nudges);
    frames.forEach((el, room) => {
      const r = rects[room];
      el.style.width = (split ? width : r.width) + 'px';
      el.style.height = (split ? height : r.height) + 'px';
      el.style.transform = split ? '' : 'translate(' + r.left + 'px,' + r.top + 'px)';
    });
    if (split) return;
    const [[x, y], [u, v]] = rects.map((r, i) => {
      const at = gate({ shift }, i) / H;
      return stacked
        ? [r.left + r.width * at, r.top + (i ? 0 : r.height)]
        : [r.left + (i ? 0 : r.width), r.top + bar + (r.height - bar) * at];
    });
    const mx = (x + u) / 2, my = (y + v) / 2;
    const bend = stacked ? [x, my, u, my] : [mx, y, mx, v];
    cable.setAttribute('d', 'M' + x + ' ' + y + ' C' + bend.join(' ') + ' ' + u + ' ' + v);
    Object.entries({ x1: x, y1: y, x2: u, y2: v }).forEach(([k, value]) => spectrum.setAttribute(k, value));
  }

  function resize() {
    split = controls.pair.role;
    if (split) root.dataset.split = split;
    else delete root.dataset.split;
    stacked = !split && matchMedia('(max-aspect-ratio: 1/1)').matches;
    root.toggleAttribute('data-stack', stacked);
    bar = frames[split === 'b' ? 1 : 0].querySelector('button').getBoundingClientRect().height;
    width = area.clientWidth;
    height = area.clientHeight;
    position();
    fields.forEach(f => f.size(stacked));
    paintedAt = undefined;
  }
  function reset() {
    offsets = [-36, 36];
    nudges = [0, 0];
    shift = 0;
    position();
  }
  function portals(delta) {
    if (delta !== shift) {
      shift = delta;
      position();
    }
    if (split) return controls.pair.compare(shift);
    const dy = offsets[1] - offsets[0] + shift;
    return { linked: !dy, dy };
  }
  function nudge(room, amount) {
    if (split) controls.pair.move(0, Math.sign(amount) * POPUP_STEP);
    else {
      offsets = slide(offsets, room, amount, shift);
      position();
    }
  }

  function aim(e) {
    if (e.pointerId !== pilot) return;
    let best, distance = Infinity;
    canvases.forEach((canvas, room) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const dx = e.clientX - clamp(e.clientX, rect.left, rect.right);
      const dy = e.clientY - clamp(e.clientY, rect.top, rect.bottom);
      const d = dx * dx + dy * dy;
      if (d < distance) {
        best = { room, ...point(rect, e.clientX, e.clientY, stacked) };
        distance = d;
      }
    });
    if (best) controls.act('aim', best);
  }

  frames.forEach((el, room) => {
    const grab = el.querySelector('.wh-grab');
    const canvas = canvases[room];
    grab.addEventListener('pointerdown', e => {
      if (grip || e.button !== 0) return;
      e.preventDefault();
      document.activeElement?.blur();
      grab.setPointerCapture(e.pointerId);
      el.setAttribute('data-grab', '');
      grip = { id: e.pointerId, x: e.screenX, y: e.screenY, offsets, start: nudges[room],
        span: stacked ? el.offsetWidth : el.offsetHeight - bar };
    });
    grab.addEventListener('pointermove', e => {
      if (e.pointerId !== grip?.id) return;
      const dx = e.screenX - grip.x, dy = e.screenY - grip.y;
      if (split) {
        controls.pair.move(room ? dx : -dx, room ? dy : -dy);
        grip.x = e.screenX;
        grip.y = e.screenY;
      } else {
        offsets = slide(grip.offsets, room, (stacked ? dx : dy) * H / grip.span, shift);
        nudges[room] = clamp(grip.start + (stacked ? dy : dx) / 48, -1, 1);
        position();
      }
    });
    grab.addEventListener('lostpointercapture', () => {
      grip = null;
      el.removeAttribute('data-grab');
    });
    grab.addEventListener('keydown', e => {
      if (e.code.startsWith('Arrow')) {
        e.stopPropagation();
        e.preventDefault();
        const direction = ['ArrowLeft','ArrowUp'].includes(e.code) ? -1 : 1;
        nudge(room, direction * (split === 'a' ? -24 : 24));
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (!split) nudge(room, (room ? -1 : 1) * (offsets[1] - offsets[0] + shift));
        grab.blur();
      }
    });
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      document.activeElement?.blur();
      pilot = e.pointerId;
      canvas.setPointerCapture(pilot);
      aim(e);
    });
    canvas.addEventListener('pointermove', aim);
    canvas.addEventListener('lostpointercapture', e => {
      if (pilot === e.pointerId) pilot = null;
    });
  });

  const observer = new ResizeObserver(resize);
  observer.observe(area);
  window.addEventListener('resize', resize);
  function draw(flight, t, linked, still, target) {
    // Don't repaint a frozen scene behind a dialog or the inline history video.
    if (paintedAt === t && paintedLink === linked && paintedTarget === target) return;
    paintedAt = t;
    paintedLink = linked;
    paintedTarget = target;
    fields.forEach((field, i) => {
      if (!split || i === Number(split === 'b')) field.paint(flight, t, linked, still, target);
    });
  }
  return { canvases, resize, reset, portals, nudge, draw, get stacked() { return stacked; } };
}
