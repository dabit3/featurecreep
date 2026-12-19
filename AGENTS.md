# FeatureCreep

The current laser is temporary blank-canvas decoration, not a community feature.
In the PR that adds the first approved feature to `public/src/features/registry.js`:

1. Delete `public/src/blank-canvas/` entirely, including Canvas UI and its license.
2. Remove the conditional `blank-canvas` import block from `public/src/main.js`.
3. Remove the temporary `.blank-canvas` CSS block from `public/styles.css`.
4. Remove the temporary-effect section from `README.md`.

Do not add a registry/history entry for the laser. Keep the title/history usable
without WebGL and preserve reduced-motion support.

Production is built with `python3 scripts/build.py` into ignored `dist/`.
Edit `public/`, never generated files. Keep JS imports and CSS/JS asset references
relative so they stay under the content-versioned `/assets/<hash>/` directory.
Run `python3 -m unittest discover -s tests` after changing the build or assets.
