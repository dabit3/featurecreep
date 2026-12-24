import { columns, rows } from './shuffle.js';

const directions = new Map([
  ['arrowup', [0, -1]], ['w', [0, -1]], ['arrowdown', [0, 1]], ['s', [0, 1]],
  ['arrowleft', [-1, 0]], ['a', [-1, 0]], ['arrowright', [1, 0]], ['d', [1, 0]],
]);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export class Controls {
  constructor(canvas, board, command, speak) {
    this.canvas = canvas;
    this.board = board;
    this.command = command;
    this.speak = speak;
    this.clear();
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    for (const name of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(name, e => { if (this.drag?.id === e.pointerId) this.drop(); });
    }
    canvas.addEventListener('pointerleave', () => { this.hover = null; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('blur', () => {
      this.clear();
      delete canvas.dataset.pointer;
    });
    window.addEventListener('keydown', e => this.key(e));
    window.addEventListener('keyup', e => {
      if (this.held?.code === (e.code || e.key)) this.held = null;
    });
  }

  drop() {
    if (this.drag && this.canvas.hasPointerCapture(this.drag.id)) this.canvas.releasePointerCapture(this.drag.id);
    this.drag = this.selected = this.held = null;
    this.canvas.style.cursor = 'auto';
  }

  clear() {
    this.drop();
    this.cursor = this.hover = null;
  }

  position(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  magnet({ x, y }) {
    const cell = this.board.frame.cell(x, y);
    return this.board.game.at(cell.x, cell.y);
  }

  down(e) {
    if (this.board.game.finished || this.drag || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    this.canvas.dataset.pointer = '';
    this.canvas.focus({ preventScroll: true });
    this.clear();
    const p = this.position(e);
    const m = this.magnet(p);
    if (!m) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = 'grabbing';
    this.drag = { id: e.pointerId, m, ...p, ox: 0, oy: 0, since: e.timeStamp, moved: false };
  }

  move(e) {
    const game = this.board.game;
    if (game.finished) return;
    const p = this.position(e);
    const drag = this.drag;
    if (!drag) {
      if (e.pointerType !== 'mouse' || this.selected) return;
      this.hover = this.magnet(p);
      this.canvas.style.cursor = this.hover ? 'grab' : 'auto';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const frame = this.board.frame;
    let x = (p.x - drag.x) / frame.dx, y = (p.y - drag.y) / frame.dy;
    const speed = Math.max(Math.abs(x), Math.abs(y)) * 165 / Math.max(12, e.timeStamp - drag.since);
    // Resolve long or diagonal sweeps one contact at a time. The anchor
    // moves only on a snap, leaving the remainder under the fingertip.
    for (let i = 0; i < rows + columns && this.drag && Math.max(Math.abs(x), Math.abs(y)) > .53; i++) {
      const dx = Math.abs(x) >= Math.abs(y) ? Math.sign(x) : 0;
      const dy = dx ? 0 : Math.sign(y);
      drag.moved = true;
      drag.since = e.timeStamp;
      if (game.slide(drag.m, dx, dy, e.shiftKey ? .18 : speed)) {
        drag.x += dx * frame.dx;
        drag.y += dy * frame.dy;
        x -= dx;
        y -= dy;
      } else if (dx) {
        drag.x = p.x;
        x = 0;
      } else {
        drag.y = p.y;
        y = 0;
      }
    }
    drag.ox = clamp(x * .65, -.27, .27);
    drag.oy = clamp(y * .65, -.27, .27);
  }

  up(e) {
    if (this.drag?.id !== e.pointerId) return;
    this.move(e);
    const drag = this.drag;
    this.drop();
    if (drag && !drag.moved) {
      if (drag.m.word) this.board.game.pack(drag.m.word);
      else this.board.game.jiggle(drag.m);
    }
  }

  describe() {
    const { x, y } = this.selected || this.cursor;
    const game = this.board.game;
    const m = game.at(x, y);
    const name = m ? m.letter + (m.word ? ', checked ' + m.word : '') : game.fixed(x, y) ? 'fixed' : 'empty';
    this.speak('Row ' + (y + 1) + ', column ' + (x + 1) + ': ' + name + (this.selected ? ', picked up' : ''));
  }

  step([dx, dy], gentle) {
    if (this.selected) {
      this.board.game.slide(this.selected, dx, dy, gentle ? .18 : .71);
    } else {
      this.cursor.x = clamp(this.cursor.x + dx, 0, columns - 1);
      this.cursor.y = clamp(this.cursor.y + dy, 0, rows - 1);
    }
    if (this.cursor && !this.board.game.finished) this.describe();
  }

  key(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const key = e.key.toLowerCase();
    const select = key === ' ' || key === 'enter';
    if (select && e.repeat) { e.preventDefault(); return; }
    if (document.querySelector('dialog[open]')) return;
    if (select && e.target.closest?.('button, a, input, summary')) return;
    const game = this.board.game;
    if (key === 'escape' && (this.drag || this.selected)) {
      e.preventDefault();
      if (this.selected) this.cursor = { x: this.selected.x, y: this.selected.y };
      this.drop();
      return;
    }
    if (['h', 'p', 'l', 'r', 'm', 'q', 'escape'].includes(key)) {
      e.preventDefault();
      if (!e.repeat) this.command(key);
      return;
    }
    const direction = directions.get(key);
    if (game.finished || this.drag || !(direction || select || key === 'x' || key === 'backspace')) return;
    e.preventDefault();
    if (e.repeat) return;
    delete this.canvas.dataset.pointer;
    this.canvas.focus({ preventScroll: true });
    this.hover = null;
    if (key === 'x') {
      game.jiggle(game.bait);
      this.speak('X rattling, row ' + (game.bait.y + 1) + ', column ' + (game.bait.x + 1));
      return;
    }
    this.cursor ??= { x: [2, 1, 4][game.index], y: 1 };
    if (direction) {
      this.held = { code: e.code || e.key, direction, gentle: e.shiftKey, delay: .34 };
      this.step(direction, e.shiftKey);
      return;
    }
    this.held = null;
    if (this.selected) this.cursor = { x: this.selected.x, y: this.selected.y };
    const m = game.at(this.cursor.x, this.cursor.y);
    if (key === 'backspace') {
      if (m?.word && game.pack(m.word)) this.selected = null;
    } else this.selected = this.selected ? null : m;
    this.describe();
  }

  update(dt) {
    if (!this.held || this.board.game.finished) return;
    const hold = this.held;
    hold.delay -= dt;
    if (hold.delay <= 0) {
      hold.delay = .14;
      this.step(hold.direction, hold.gentle);
    }
  }
}

// A second touch can cancel the browser's compatibility click after a drag.
// Synthesize taps only on stationary toolbar buttons, never scrolling menus.
export function toolbarTaps(bar) {
  for (const button of bar.querySelectorAll('button')) {
    let tapped = -Infinity;
    button.addEventListener('touchend', e => {
      const t = e.changedTouches[0];
      const rect = button.getBoundingClientRect();
      if (t.clientX < rect.left || t.clientX > rect.right || t.clientY < rect.top || t.clientY > rect.bottom) return;
      e.preventDefault();
      tapped = performance.now();
      button.click();
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - tapped < 450) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }
}
