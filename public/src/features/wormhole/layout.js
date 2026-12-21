import { W, H, clamp } from './flight.js';

export const TRAVEL = 42;
export const SNAP = 19;
export const POPUP_STEP = 16;

// Positions along the facing edges use the same units as ship.y. A grip
// pushed against a stop slides the other pane instead of stranding a gate.
export function slide(offsets, room, delta, shift) {
  const next = offsets.slice();
  const sign = room ? -1 : 1;
  const start = offsets[0] - offsets[1];
  const difference = clamp(start + sign * delta, -2 * TRAVEL, 2 * TRAVEL);
  const crossed = (start - shift) * (difference - shift) < 0;
  const snapped = crossed || Math.abs(difference - shift) <= SNAP ? shift : difference;
  next[room] = clamp(offsets[1 - room] + sign * snapped, -TRAVEL, TRAVEL);
  next[1 - room] = next[room] - sign * snapped;
  return next;
}

export function desk(width, height, bar, stacked, offsets, nudges) {
  const along = stacked ? height - 2 * bar : width;
  const across = stacked ? width : height - bar;
  const gap = clamp(along * .066, 26, 120);
  const length = Math.min((along - gap) * .47, across * (stacked ? .75 : 1.54), 990);
  const breadth = Math.min(across * H / (H + 2 * TRAVEL) - 2, length * (stacked ? 2.2 : .81));
  const range = Math.min((along - length * 2 - gap) / 2, gap * .3);
  return offsets.map((offset, i) => {
    const u = (along - length * 2 - gap) / 2 + i * (length + gap) + range * nudges[i];
    const v = (across - breadth) / 2 + offset / H * breadth;
    return stacked
      ? { left: v, top: u + i * bar, width: breadth, height: length + bar }
      : { left: u, top: v, width: length, height: breadth + bar };
  });
}

export function point(rect, x, y, stacked) {
  const u = (x - rect.left) / rect.width;
  const v = (y - rect.top) / rect.height;
  return { x: W * (stacked ? v : u), y: H * (stacked ? u : v) };
}

// screenX/Y refer to the outer window. Account for the address bar and
// window borders before comparing the two actual canvas edges on the desktop.
export function viewport(win) {
  const border = Math.max(0, (win.outerWidth - win.innerWidth) / 2);
  return {
    left: win.screenX + border, top: win.screenY + Math.max(0, win.outerHeight - win.innerHeight - border),
    width: win.innerWidth, height: win.innerHeight,
  };
}

export function edge(win, rect, room) {
  const view = viewport(win);
  return {
    x: view.left + (room ? rect.left : rect.right),
    y: view.top + rect.top, height: rect.height,
  };
}

export function alignment(a, b, shift) {
  const dx = b.x - a.x;
  const dy = b.y + b.height * (.5 + shift / H) - (a.y + a.height / 2);
  // Even the shortest window must have a link range at least one key step wide.
  const tolerance = Math.max(POPUP_STEP / 2, Math.min(a.height, b.height) * .055);
  const horizontal = dx < -16 || dx > Math.max(190, a.height * .75);
  return { linked: !horizontal && Math.abs(dy) <= tolerance, horizontal, dx, dy };
}
