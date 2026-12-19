# Canvas UI Laser (temporary)

- Author: David Haz, https://github.com/DavidHDev/canvas-ui
- Registry source: https://canvasui.dev/r/laser-vanilla.json
- Reference: https://canvasui.dev/playground?c=laser
- Retrieved: 2026-12-19; upstream repository HEAD:
  `004b8332a4cc63b49a0d56c62a5f34e1245c75ee`.
- License: MIT + Commons Clause; the full notice is in `LICENSE.md`.

`laser.js` is the dependency-free WebGL vanilla component with TypeScript
annotations stripped using Node's `stripTypeScriptTypes`. The only runtime
patch checks shader linking, cleans up on failure, and returns `null` so the
static fallback stays visible on unsupported drivers. We use its overlay
fallback intentionally, so no experimental
HTML-in-canvas APIs or origin-trial token are needed. No external scripts or
runtime dependencies are fetched. Reduced-motion and page-visibility handling
are provided by the upstream engine.

Remove this entire directory together with `blank-canvas/` when the first
community feature ships. Do not turn it into a permanent dependency.
