import { line } from './paint.js';

const key = 'featurecreep:swap:postcard';

function stamp(ctx, bird, date) {
  ctx.save();
  ctx.translate(1279, 735);
  ctx.rotate(.078);
  ctx.fillStyle = '#fff6d7';
  ctx.strokeStyle = '#b29a75';
  ctx.setLineDash([8, 5]);
  ctx.lineWidth = 5;
  ctx.fillRect(-77, -98, 154, 196);
  ctx.strokeRect(-77, -98, 154, 196);
  ctx.setLineDash([]);
  ctx.fillStyle = '#6a2429';
  ctx.fillRect(-67, -88, 134, 176);
  ctx.drawImage(bird, -64, -55, 128, 115);
  ctx.fillStyle = '#ffde9c';
  ctx.textAlign = 'center';
  ctx.font = '600 24px "SS Type", serif';
  ctx.fillText('38¢', 0, -59);
  ctx.font = '700 15px "SS Sans", sans-serif';
  ctx.fillText('C R E E P   P O S T', 0, 79);
  ctx.translate(-167, 0);
  ctx.rotate(-.27);
  ctx.globalAlpha = .85;
  ctx.strokeStyle = ctx.fillStyle = '#78332a';
  for (const r of [85, 77]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.font = '700 19px "SS Sans", sans-serif';
  ctx.fillText('MUSEUM', 0, -38);
  ctx.fillText('OF OOPS', 0, 52);
  ctx.fillText(date, 0, 7);
  for (const y of [-19, 19]) line(ctx, -66, y, 66, y, '#78332a', 2);
  for (let y = -24; y <= 24; y += 12) {
    ctx.beginPath();
    ctx.moveTo(87, y);
    ctx.bezierCurveTo(126, y - 30, 139, y + 20, 192, y - 6);
    ctx.stroke();
  }
  ctx.restore();
}

function print(run, snapshot, bird) {
  const { act, exhibit } = run;
  const card = document.createElement('canvas');
  card.width = 1440;
  card.height = 900;
  const ctx = card.getContext('2d');
  ctx.fillStyle = '#f4e2bb';
  ctx.fillRect(0, 0, 1440, 900);
  ctx.strokeStyle = '#925d40';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 1400, 860);
  ctx.drawImage(...snapshot, 46, 46, 1348, 610);
  ctx.fillStyle = '#da9e5340';
  ctx.fillRect(46, 46, 1348, 610);
  ctx.strokeRect(40, 40, 1360, 622);
  ctx.fillStyle = '#802a29';
  ctx.font = '700 23px "SS Sans", sans-serif';
  ctx.fillText('LAST-SECOND SWAP    /    ' + exhibit.label.toUpperCase() + '    /    ' + act.title.toUpperCase(), 61, 709);
  ctx.fillStyle = '#38241c';
  ctx.font = '600 68px "SS Type", Georgia, serif';
  ctx.fillText(exhibit.name, 57, 784, 905);
  ctx.font = 'italic 600 35px "SS Type", Georgia, serif';
  ctx.fillText(act.caption, 62, 841, 890);
  stamp(ctx, bird, exhibit.date || new Date().toISOString().slice(0, 10));
  const grain = document.createElement('canvas');
  grain.width = grain.height = 120;
  const paper = grain.getContext('2d');
  const noise = paper.createImageData(120, 120);
  for (let i = 3; i < noise.data.length; i += 4) noise.data[i] = Math.random() * 24;
  paper.putImageData(noise, 0, 0);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, 1440, 900);
  return {
    image: card.toDataURL('image/jpeg', .92),
    label: exhibit.name + ' — ' + act.title + ' ' + act.caption,
    damage: act.damage,
  };
}

function read() {
  try {
    const card = JSON.parse(localStorage.getItem(key));
    if (card?.image?.startsWith('data:image/jpeg;base64,') && Number.isFinite(card.damage)) return card;
  } catch { /* Private mode: keep prints in this tab. */ }
  return null;
}

export function giftShop(root, stage, bird) {
  const drawer = root.querySelector('#lss-drawer');
  const rack = drawer.querySelector('#lss-print');
  const empty = drawer.querySelector('#lss-empty');
  const image = rack.querySelector('img');
  const status = rack.querySelector('p');
  const keep = rack.querySelector('#lss-keep');
  const view = rack.querySelector('#lss-view');
  const download = rack.querySelector('a');
  let kept = read();
  let worst = kept;
  let saved = true;

  function refreshKept() {
    const stored = read();
    if (!stored || (kept && stored.damage <= kept.damage)) return;
    kept = stored;
    saved = true;
    if (!worst || worst.damage <= kept.damage) worst = kept;
  }

  function display(card) {
    rack.hidden = !card;
    empty.hidden = !!card;
    if (!card) return;
    image.src = download.href = card.image;
    image.alt = card.label;
    keep.hidden = card === kept;
    view.hidden = !kept || kept === worst;
    view.textContent = card === kept ? 'View new worst' : 'View kept';
    view.onclick = () => display(card === kept ? worst : kept);
    status.textContent = card !== kept ? 'Your worst disaster so far. Keep it on this device?'
      : saved ? 'Kept on this device.' : 'Kept in this tab only. Download a copy to save it.';
  }

  keep.onclick = () => {
    refreshKept();
    if (kept !== worst) {
      try {
        localStorage.setItem(key, JSON.stringify(worst));
        saved = true;
      } catch {
        saved = false;
      }
      kept = worst;
    }
    display(kept);
    download.focus();
  };
  return {
    capture(run) {
      refreshKept();
      if (worst && worst.damage >= run.act.damage) return false;
      worst = print(run, stage.snapshot(), bird);
      return true;
    },
    open() {
      refreshKept();
      display(worst);
      drawer.showModal();
    },
  };
}
