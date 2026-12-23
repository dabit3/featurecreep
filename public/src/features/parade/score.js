import { notes } from './band.js';
import { finished, players, turns } from './march.js';

const lungs = `<svg viewBox="0 0 26 22" aria-hidden="true">
  <path d="M10 5C7 3 2 11 2 17c0 4 9 2 9-1V9l-4 4m9-8c3-2 8 6 8 12 0 4-9 2-9-1V9l4 4"/>
  <path fill="none" d="M13 1v6l-5 5m5-5 5 5"/>
</svg>`;

function partButton(name, i) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.part = i;
  const image = new URL('./art/' + name.toLowerCase() + '-badge.webp', import.meta.url);
  const arrow = turns[i] < 0 ? '‹' : '›';
  button.innerHTML = `
    <kbd>${i + 1}</kbd><img src="${image}" alt="" />
    <span class="omr-part">
      <span class="omr-name">${name}<b>${arrow.repeat(Math.abs(turns[i]) > 6 ? 2 : 1)}</b></span>
      <span class="omr-air">${lungs}<span class="omr-gauge"><i></i></span><small></small></span>
    </span>`;
  return button;
}

function drawBeat(ctx, x, y, gap, part, pitches) {
  // Bass clef centres on D3, treble on B4. Adjacent degrees share half a space.
  const heights = pitches.map(n => y - (n - (part < 2 ? -6 : 6)) * gap / 2);
  const dir = heights.reduce((total, h) => total + h - y, 0) > 0 ? 1 : -1;
  const base = dir * gap * 2.85;
  let prev;
  heights.forEach((h, i) => {
    const u = x + (i - (pitches.length - 1) / 2) * gap * 2.35;
    const stem = u + dir * gap * .57;
    const top = h - base;
    ctx.beginPath();
    ctx.ellipse(u, h, gap * .71, gap * .5, -.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.2, gap * .22);
    ctx.moveTo(stem, h);
    ctx.lineTo(stem, top);
    ctx.stroke();
    if (prev) {
      ctx.lineWidth = gap * .64;
      ctx.beginPath();
      ctx.moveTo(prev.stem, prev.top);
      ctx.lineTo(stem, top);
      ctx.stroke();
    }
    prev = { stem, top };
    for (let n = 3; n * gap <= Math.abs(h - y) + .01; n++)
      ctx.fillRect(u - gap, y + Math.sign(h - y) * n * gap, gap * 2, 1);
  });
}

export function score(root, art) {
  const sheet = root.querySelector('#omr-score');
  const parts = root.querySelector('#omr-parts');
  const canvas = root.querySelector('#omr-music');
  const token = root.querySelector('#omr-rest');
  const ctx = canvas.getContext('2d');
  const rows = players.map(partButton);
  parts.append(...rows);
  const fields = rows.map(row => ({
    fill: row.querySelector('i'),
    count: row.querySelector('small'),
  }));
  let w, h, gap, slot, origin, cursor, capacity;

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    gap = Math.min(h / 34, w / 32);
    const clef = gap * 5.2;
    capacity = Math.max(2, Math.floor((w - clef) / Math.max(h * .21, gap * 8)));
    slot = (w - clef) / capacity;
    origin = clef + slot * .5;
  }

  function paint(s, scroll = 0) {
    ctx.clearRect(0, 0, w, h);
    if (!w || !h) return;
    // Scroll the page beneath the slider, then play through the final bars
    // without pushing the remaining notation off the edge of the paper.
    const index = Math.min(s.beat, s.length - 1);
    if (s.beat === s.length) scroll = 0;
    const at = beat => Math.max(0, Math.min(beat - (w < 320 ? 0 : 1), s.length - capacity));
    const first = at(index - 1) * scroll + at(index) * (1 - scroll);
    const xNow = Math.min(w - h * .132, origin + (index - first - scroll) * slot);
    if (cursor !== xNow) {
      canvas.parentNode.style.setProperty('--cursor', xNow + 'px');
      cursor = xNow;
    }
    for (let part = 0; part < players.length; part++) {
      const mid = (part + .5) * h / 4;
      const clef = part < 2 ? art.bass : art.treble;
      const size = (part < 2 ? 3.8 : 7.4) * gap;
      ctx.fillStyle = '#5b3d26b8';
      for (let line = -2; line <= 2; line++)
        ctx.fillRect(0, Math.round(mid + line * gap), w, Math.max(.85, gap * .16));
      ctx.drawImage(clef, gap, mid - size / 2 - (part < 2 ? .25 : 0) * gap,
        size * clef.width / clef.height, size);
      ctx.save();
      ctx.beginPath();
      ctx.rect(4.7 * gap, 0, w, h);
      ctx.clip();
      for (let beat = Math.floor(first); beat < s.length; beat++) {
        const x = origin + (beat - first) * slot;
        if (x > w + slot) break;
        const past = beat < s.beat;
        ctx.globalAlpha = past ? .38 : 1;
        ctx.fillStyle = ctx.strokeStyle = '#2d1a12';
        if (beat % 4 === 0)
          ctx.fillRect(x - slot / 2, mid - gap * 2, 1.6, 4 * gap);
        if (beat === s.length - 1) {
          for (const dx of [0, 4])
            ctx.fillRect(x + slot / 2 + dx, mid - gap * 2, dx ? 3 : 1, 4 * gap);
        }
        if (past && s.history[beat].selected === part) continue;
        if (s.beat === beat && s.selected === part) continue;
        drawBeat(ctx, x, mid, gap, part, notes(part, beat, s.length));
      }
      ctx.restore();
    }
  }

  function update(s) {
    if (!sheet.classList.contains('omr-drag')) token.style.top = (s.selected + .5) * 25 + '%';
    for (const [i, row] of rows.entries()) {
      const air = s.air[i];
      const side = turns[i] < 0 ? 'left' : 'right';
      row.setAttribute('aria-pressed', String(i === s.selected));
      row.setAttribute('aria-label', `${players[i]}, turn ${side} ${Math.abs(turns[i])}°, air ${air} of ${s.route.air}`);
      row.disabled = finished(s);
      row.classList.toggle('omr-low', air <= 2);
      fields[i].count.textContent = air;
      fields[i].fill.style.width = 100 * air / s.route.air + '%';
    }
    parts.style.setProperty('--capacity', s.route.air);
    paint(s);
  }
  return { paint, resize, update };
}
