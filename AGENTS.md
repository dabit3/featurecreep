# FeatureCreep

The current decrypt-reveal is temporary blank-canvas decoration, not a community feature.
In the PR that ships the first approved feature in `public/features.json`:

1. Delete `public/src/blank-canvas/` entirely, including Canvas UI and its license.
2. Remove the conditional `blank-canvas` import block from `public/src/main.js`.
3. Remove the temporary `.blank-canvas` CSS block from `public/styles.css`.
4. Remove the temporary-effect section from `README.md`.

The `baseline` history entry in `public/src/starting-state.js` preserves a real screenshot of the starting canvas;
it is not a shipped community feature. Keep it at v0.0.0 and at the bottom of the
history, excluded from feature counts and the current shipped version. Retain
its screenshot after removing the temporary effect. Keep the title/history
usable without WebGL and preserve reduced-motion support. Keep the baseline out
of `public/features.json` so older open tabs can still parse the live feature feed.

When a community feature is selected, first publish an `in_progress` entry in
`public/features.json` with its description, full public prompt, original tweet
URL, and `startedAt`. Merge/deploy that status-only PR before implementation so
visitors see the work begin. Keep its stable id and change it to `shipped` with
`shippedAt` and the new version in the implementation PR. Never publish internal
instructions or secrets as a prompt. Do not add demo entries to production.
If an earlier feature is still being built, publish the new winner as a `queued`
entry (`author`, `plannedVersion`, `queuedAt`) so it is visible immediately, then
move that same entry to `in_progress` with `startedAt` when its build begins.

For each shipped community feature, include a few screenshots and one short
video demo of that exact gameplay state in its history entry. Use the optional
`screenshots` / `video` fields documented in README.md. If captures would delay
shipping, merge the game first and attach them in a follow-up PR to the same
entry, without bumping its version. Keep media in immutable, release-specific
`public/media/<version>/` paths (referenced as `/media/...`) or stable public
HTTPS URLs. Do not substitute screenshots of the history UI for gameplay.

Production is built with `python3 scripts/build.py` into ignored `dist/`.
Edit `public/`, never generated files. Keep JS imports and CSS/JS asset references
relative so they stay under the content-versioned `/assets/<hash>/` directory.
Run `python3 -m unittest discover -s tests` after changing the build or assets.
