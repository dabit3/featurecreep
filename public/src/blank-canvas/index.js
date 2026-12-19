import { createLaser } from './vendor/laser.js';

/** Temporary decoration only; the page always stays in the regular DOM. */
export function mountBlankCanvas(content) {
  const layer = document.createElement('div');
  layer.className = 'blank-canvas';
  layer.setAttribute('aria-hidden', 'true');
  const output = document.createElement('canvas');
  output.className = 'blank-canvas-output';
  layer.append(output);
  document.body.prepend(layer);

  const offset = () => Math.min(window.innerHeight * 0.18, 160);
  let laser;
  try {
    // Deliberately detached: use Canvas UI's overlay renderer, not experimental
    // HTML capture. The title, footer and history work across browsers unchanged.
    laser = createLaser({ source: document.createElement('canvas'), content, output }, {
      color: [0.7, 0.7, 0.7],
      speed: 0.2,
      offset: offset(),
      thickness: 2.5,
      core: 0.8,
      radius: 18,
      glow: 0.9,
      wave: 5,
      width: 0.95,
      flicker: 0.08,
      reveal: 180,
      heat: 0.5,
      shimmer: 0,
      sparkle: 0.1,
      reactivity: 0,
    });
  } catch {
    // Static CSS light is the fallback for unavailable WebGL/shader support.
  }

  if (!laser) {
    output.remove();
    return;
  }
  layer.dataset.renderer = 'webgl';

  const resize = () => laser.setOptions({ offset: offset() });
  const dispose = () => {
    laser.destroy();
    window.removeEventListener('resize', resize);
    window.removeEventListener('pagehide', onPageHide);
    output.removeEventListener('webglcontextlost', onContextLost);
    delete layer.dataset.renderer;
    output.remove();
  };
  const onContextLost = () => dispose();
  const onPageHide = (event) => {
    if (!event.persisted) dispose();
  };
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pagehide', onPageHide);
  output.addEventListener('webglcontextlost', onContextLost);
}
