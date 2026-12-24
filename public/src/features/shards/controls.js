const keys = new Map([
  ['arrowleft', 'left'], ['a', 'left'], ['keya', 'left'],
  ['arrowright', 'right'], ['d', 'right'], ['keyd', 'right'],
  ['arrowdown', 'down'], ['s', 'down'], ['keys', 'down'],
  [' ', 'drop'], ['space', 'drop'], ['enter', 'enter'],
  ['escape', 'pause'], ['p', 'pause'], ['keyp', 'pause'],
  ['m', 'mute'], ['keym', 'mute'], ['h', 'help'], ['keyh', 'help'],
]);

export const actionFor = event =>
  keys.get(event.key?.toLowerCase()) || keys.get(event.code?.toLowerCase());
export const keyId = event => event.code || event.key.toLowerCase();

export class Controls {
  constructor(root, studio, play, playing, blocked) {
    this.play = play;
    this.held = new Map();
    this.clear();
    let pointerFocus = false;
    document.addEventListener('pointerdown', () => { if (!blocked()) pointerFocus = true; }, true);
    document.addEventListener('keydown', event => {
      if (event.key === 'Tab' && !blocked()) pointerFocus = false;
      const action = actionFor(event);
      const activation = action === 'enter' || action === 'drop';
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (event.repeat && activation) event.preventDefault();
      if (!action || blocked() || event.defaultPrevented) return;
      if (activation && !pointerFocus && event.target.closest?.('button, a, summary, input')) return;
      event.preventDefault();
      const id = keyId(event);
      if (!event.repeat && !this.held.has(id)) this.press(id, action);
    });
    document.addEventListener('keyup', event => this.held.delete(keyId(event)));

    const canvas = studio.ctx.canvas;
    const aim = event => playing()?.aim(studio.laneAt(event.clientX, event.clientY));
    canvas.addEventListener('pointerdown', event => {
      const game = playing();
      if (!game?.piece || event.button !== 0 || this.drag) return;
      this.drag = { id: event.pointerId, shard: game.piece };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      aim(event);
    });
    canvas.addEventListener('pointermove', event => {
      if (this.drag?.id === event.pointerId && this.drag.shard === playing()?.piece) aim(event);
    });
    canvas.addEventListener('pointerup', event => {
      if (this.drag?.id !== event.pointerId) return;
      const { shard } = this.drag;
      this.drag = null;
      if (shard === playing()?.piece) play(aim(event) ? 'drop' : 'blocked');
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (this.drag?.id === event.pointerId) this.drag = null;
    });

    for (const button of root.querySelectorAll('[data-shift]')) {
      const { shift } = button.dataset;
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !playing()) return;
        button.setPointerCapture(event.pointerId);
        this.press(event.pointerId, shift);
      });
      for (const name of ['lostpointercapture', 'pointerup', 'pointercancel']) {
        button.addEventListener(name, event => this.held.delete(event.pointerId));
      }
      button.addEventListener('click', event => {
        if (event.detail === 0) this.play(shift);
      });
    }
  }

  clear() {
    this.drag = null;
    this.held.clear();
    this.soft = this.repeatIn = 0;
  }

  press(id, action) {
    this.held.set(id, action);
    if (action === 'left' || action === 'right') this.repeatIn = .27;
    if (action === 'down') this.soft = .12;
    this.play(action);
  }

  tick(dt) {
    this.soft -= dt;
    let moving, down = this.soft > 0;
    for (const action of this.held.values()) {
      if (action === 'left' || action === 'right') moving = action;
      if (action === 'down') down = true;
    }
    if (moving && (this.repeatIn -= dt) <= 0) {
      this.repeatIn = .115;
      this.play(moving);
    }
    return down;
  }
}
