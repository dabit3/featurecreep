# FeatureCreep

The current decrypt-reveal is temporary blank-canvas decoration, not a community feature.
In the PR that ships the first approved feature in `public/features.json`:

1. Delete `public/src/blank-canvas/` entirely, including Canvas UI and its license.
2. Remove the conditional `blank-canvas` import block from `public/src/main.js`.
3. Remove the temporary `.blank-canvas` CSS block from `public/styles.css`.
4. Remove the temporary-effect section from `README.md`.

Do not add a registry/history entry for the effect. Keep the title/history usable
without WebGL and preserve reduced-motion support.

When a community feature is selected, first publish an `in_progress` entry in
`public/features.json` with its description, full public prompt, original tweet
URL, and `startedAt`. Merge/deploy that status-only PR before implementation so
visitors see the work begin. Keep its stable id and change it to `shipped` with
`shippedAt` and the new version in the implementation PR. Never publish internal
instructions or secrets as a prompt. Do not add demo entries to production.

Production is built with `python3 scripts/build.py` into ignored `dist/`.
Edit `public/`, never generated files. Keep JS imports and CSS/JS asset references
relative so they stay under the content-versioned `/assets/<hash>/` directory.
Run `python3 -m unittest discover -s tests` after changing the build or assets.
