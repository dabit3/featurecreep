# Canvas UI Decrypt Reveal (temporary)

- Author: David Haz, https://github.com/DavidHDev/canvas-ui
- Registry source: https://canvasui.dev/r/decrypt-reveal-vanilla.json
- Reference: https://canvasui.dev/playground?c=decrypt-reveal
- Retrieved: 2026-12-19.
- License: MIT + Commons Clause; the full notice is in `LICENSE.md`.

`decrypt-reveal.js` is the dependency-free WebGL vanilla component with
TypeScript annotations stripped using Node's `stripTypeScriptTypes`.
Local patches check shader linking and add an opt-in `elements.snapshot` path:
upload the caller's standard 2D canvas as content, refresh it on `resize()`, and
run the original cipher/reveal shader without experimental HTML capture.
Pointer-down also activates the reveal so stationary touch taps work.
The caller snapshots only the heading; all actual HTML remains in place.
Chromatic aberration and scene colors are disabled for a monochrome result.
No external scripts or runtime dependencies are fetched. Upstream provides
visibility pausing; the wrapper restores plain HTML for reduced motion/errors.

Remove this entire directory together with `blank-canvas/` when the first
community feature ships. Do not turn it into a permanent dependency.
