import { createDecryptReveal } from './vendor/decrypt-reveal.js';

/** Temporary decoration only; never capture or move the live page into canvas. */
export async function mountBlankCanvas(content) {
  const title = content.querySelector('h1');
  if (!title) return;
  await document.fonts.ready;
  // Let the one-time title entrance finish before taking its layout snapshot.
  await Promise.all(content.getAnimations({ subtree: true }).map((animation) =>
    animation.finished.catch(() => {})));
  // Restoring the DOM after a renderer failure must not replay its fade-in.
  title.parentElement.style.animation = 'none';

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const source = document.createElement('canvas');
  const context = source.getContext('2d');
  if (!context) return;

  let effect;
  let output;
  let failed = false;
  let frame = 0;

  function paintTitle() {
    const bounds = content.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2,
      8192 / Math.max(bounds.width, bounds.height),
      Math.sqrt(16777216 / (bounds.width * bounds.height)));
    source.width = Math.max(1, Math.round(bounds.width * ratio));
    source.height = Math.max(1, Math.round(bounds.height * ratio));
    context.scale(ratio, ratio);
    context.fillStyle = getComputedStyle(document.body).backgroundColor;
    context.fillRect(0, 0, bounds.width, bounds.height);

    // Measure the actual heading to retain font, pair-specific kerning, and period styling.
    const nodes = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      context.fillStyle = style.color;
      context.textBaseline = 'alphabetic';
      for (let index = 0; index < node.length; index++) {
        // Canvas does not inherit the heading's CSS text transform.
        const glyph = style.textTransform === 'uppercase'
          ? node.data[index].toUpperCase() : node.data[index];
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = range.getBoundingClientRect();
        const metrics = context.measureText(glyph);
        if (!Number.isFinite(metrics.fontBoundingBoxAscent)) {
          throw new Error('Font metrics unavailable');
        }
        context.fillText(glyph, rect.left - bounds.left,
          rect.top - bounds.top + metrics.fontBoundingBoxAscent);
      }
    }
  }

  function stop() {
    content.classList.remove('blank-canvas-active');
    effect?.destroy();
    effect = undefined;
    output?.remove();
    output = undefined;
  }

  function sync() {
    if (motion.matches || failed) {
      stop();
      return;
    }
    try {
      paintTitle();
      if (effect) {
        effect.setOptions({ radius: Math.min(250, window.innerWidth * 0.4) });
        effect.resize();
        return;
      }
      output = document.createElement('canvas');
      output.className = 'blank-canvas';
      output.setAttribute('aria-hidden', 'true');
      content.append(output);
      effect = createDecryptReveal({ source, content, output, snapshot: true }, {
        color: '#dedede',
        colored: 0,
        background: getComputedStyle(document.body).backgroundColor,
        radius: Math.min(250, window.innerWidth * 0.4),
        cell: 7,
        passthrough: 0.15,
        aberration: 0,
        scramble: 0.1,
        edgeGlow: 1,
      });
      if (!effect) throw new Error('Renderer unavailable');
      output.addEventListener('webglcontextlost', () => {
        failed = true;
        stop();
      }, { once: true });
      content.classList.add('blank-canvas-active');
    } catch {
      failed = true;
      stop(); // Plain, accessible HTML is the no-WebGL/error fallback.
    }
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(sync);
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(content);
  observer.observe(title);
  document.fonts.addEventListener('loadingdone', schedule);
  motion.addEventListener('change', schedule);
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.fonts.removeEventListener('loadingdone', schedule);
    motion.removeEventListener('change', schedule);
    window.removeEventListener('resize', schedule);
    stop();
  });
  sync();
}
