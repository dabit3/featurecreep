# FeatureCreep

## Every game update

Follow the [game quality pass](README.md#game-quality-pass) for every feature,
fix and polish change, not just new releases:

1. Start in GPT-6.3 Astra Persistent mode with an explicit time budget. Reserve
   time to play and refine. The 15-minute selection cadence is not a build limit.
2. Inspect reference images, clips or a playable URL. Specify the player action,
   desired feel and visual quality in concrete, observable terms before coding.
3. Delegate separable modeling work to subagents with those references and a
   shared scale, style and performance budget. Check the result in the game.
4. Play an early build with real controls on desktop and touch. Review captured
   frames, motion, state and performance against the target. Improve it and
   replay the same journey before merging. Unit tests alone aren't a playtest.
5. Include the reference, playtest evidence, change made after review and
   retest result in the PR. Report gaps honestly. Only non-game changes such as
   queue/status, media-only or documentation updates skip this pass.

## History and releases

Keep the `baseline` screenshot of the starting canvas in `public/src/starting-state.js`
at v0.0.0 at the bottom of history. It is not a shipped feature: exclude it
from feature counts and the current version. Keep it out of `public/features.json`
so older open tabs can still parse the live feed. Preserve reduced-motion support
and keep the title and history usable without WebGL.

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
