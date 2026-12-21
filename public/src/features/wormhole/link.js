import { alignment, edge, viewport } from './layout.js';

// A runs the only flight simulation. B sends controls and screen-space
// measurements, and paints A's snapshots even while it owns keyboard focus.
export function windowPair({ canvases, resize, receive, command, notice }) {
  const id = location.hash.match(/^#vault=([a-f0-9]{32})$/)?.[1];
  const pair = { role: '', opening: false, remote: null };
  let channel, popup, timeout, heartbeat;
  let lastSeen = 0, lastEdge;
  function send(data) {
    channel?.postMessage(data);
  }
  function disconnect() {
    clearInterval(heartbeat);
    clearTimeout(timeout);
    channel?.close();
    channel = null;
    pair.opening = false;
    pair.role = '';
    pair.remote = null;
    if (popup && !popup.closed) popup.close();
    popup = null;
    document.body.style.removeProperty('--desk-width');
    resize();
  }
  function fallback() {
    disconnect();
    notice('Pop-up unavailable · Drag the windows here');
  }
  function join() {
    if (pair.role === 'b') {
      send({ leave: true });
      window.close();
    } else {
      disconnect();
    }
  }
  function open() {
    if (pair.role) return join();
    if (pair.opening) return;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      n => n.toString(16).padStart(2, '0')).join('');
    const view = viewport(window);
    const right = (screen.availLeft || 0) + screen.availWidth;
    const space = right - view.left;
    // A script cannot resize a regular tab. If it fills the monitor,
    // reserve the left half for its canvas and place the popup over the rest.
    const dockWidth = space - innerWidth >= 400 ? innerWidth :
      Math.min(innerWidth, Math.max(360, Math.floor(space / 2) - 12));
    const width = Math.max(360, Math.min(960, space - dockWidth - 24));
    const height = Math.max(400, Math.min(innerHeight, screen.availHeight * .76, width * .77 + 220));
    const left = Math.round(view.left + dockWidth + 4);
    const top = Math.max(screen.availTop || 0, window.screenY + 17);
    try {
      channel = new BroadcastChannel('wormhole:' + id);
      popup = window.open('/?game=dual-window-wormhole#vault=' + id, 'vault-' + id,
        'popup=yes,resizable=yes,width=' + width + ',height=' + height + ',left=' + left + ',top=' + top);
    } catch {
      return fallback();
    }
    if (!popup) return fallback();
    pair.opening = true;
    timeout = setTimeout(fallback, 8500);
    channel.onmessage = ({ data }) => {
      if (data.leave) return disconnect();
      if (data.edge) {
        if (pair.opening) {
          if (document.hidden) return fallback();
          clearTimeout(timeout);
          pair.opening = false;
          pair.role = 'a';
          document.body.style.setProperty('--desk-width', 'min(100vw, ' + dockWidth + 'px)');
          resize();
        }
        pair.remote = data.edge;
        lastSeen = performance.now();
      }
      if (data.command && pair.role) command(...data.command);
    };
    heartbeat = setInterval(() => {
      if (popup.closed) disconnect();
      else if (!pair.opening && performance.now() - lastSeen > 5000) fallback();
    }, 400);
  }
  function measure() {
    const e = edge(window, canvases[1].getBoundingClientRect(), 1);
    // Shear toward the side with less free space, leaving room to slide
    // the window the other way even when A is maximized.
    const above = screenY - (screen.availTop || 0);
    e.shift = above > screen.availHeight - outerHeight - above ? 58 : -58;
    if (!lastEdge || lastEdge.x !== e.x || lastEdge.y !== e.y || lastEdge.height !== e.height || lastEdge.shift !== e.shift ||
        performance.now() - lastSeen > 500) {
      lastSeen = performance.now();
      lastEdge = e;
      send({ edge: e });
    }
  }
  function connect() {
    if (!id || !window.opener || !window.BroadcastChannel) return;
    channel = new BroadcastChannel('wormhole:' + id);
    pair.role = 'b';
    resize();
    channel.onmessage = ({ data }) => {
      if (data.snapshot) receive(data.snapshot);
    };
    measure();
    heartbeat = setInterval(() => {
      if (!window.opener || window.opener.closed) window.close();
      else measure();
    }, 250);
  }
  function compare(shift) {
    return alignment(edge(window, canvases[0].getBoundingClientRect(), 0), pair.remote, shift);
  }
  function move(dx, dy) {
    const vault = pair.role === 'b' ? window : popup;
    vault?.moveBy(dx, dy);
  }
  window.addEventListener('pagehide', () => {
    if (pair.role === 'b') send({ leave: true });
    if (channel) disconnect();
  });
  return Object.assign(pair, { open, connect, compare, measure, move, send, focus: () => popup?.focus() });
}
