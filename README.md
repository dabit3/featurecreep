# FeatureCreep

A community-driven game, starting with nothing and growing one unreasonable idea
at a time. The first mission is a playable 3D galaxy and spacecraft expedition.

## Run locally

No dependencies are required. With Python 3 installed, preview the source:

```sh
python3 -m http.server 5173 --directory public
```

Open http://localhost:5173. ES modules need an HTTP server, not a `file://` URL.
Production uses a small dependency-free build:

```sh
python3 scripts/build.py
python3 -m http.server 5173 --directory dist
```

Vercel runs the same build and serves `dist/` using `vercel.json`. Every public
file contributes to a content hash. HTML loads CSS, the module entry point, and
the favicon from `/assets/<hash>/`; relative static and dynamic imports stay
inside that versioned directory, including the effect's vendor module. A change
anywhere in `public/` gives the entire graph new URLs, avoiding Cloudflare and
browser caches without manual version bumps or relying on query-string policy.
HTML revalidates on each visit. Use relative URLs for local JS imports and
assets referenced from CSS/JS to keep them in the versioned namespace.

Run build regression checks with `python3 -m unittest discover -s tests`.
Run history data checks with `node --test tests/history.test.mjs` (Node 22+).

## Web Analytics

To start tracking page views on `/` and `/rules`, enable Web Analytics in the
FeatureCreep project's **Analytics** tab in Vercel before deploying. Vercel
serves the analytics script after deployment; the local Python server does not.

## Structure

- `public/index.html` — the shell and accessible native history dialog.
- `public/rules.html` — concise rules and how it works, served at `/rules` by
  Vercel's clean URLs (use `/rules.html` with the local Python server).
- `public/styles.css` — responsive visual design and reduced-motion support.
- `public/src/main.js` — the small entry point for wiring future modules.
- `public/src/history.js` — feature-history rendering and dialog behavior.
- `public/features.json` — live community-feature history, empty until an idea is selected.
- `public/src/starting-state.js` — immutable v0.0.0 screenshot record, composed into history locally.
- `public/src/features/registry.js` — validates and fetches fresh history data.

The footer uses the official [Devin symbol](https://devin.ai/brand), served locally
from `public/devin-symbol.svg` and tinted to match the version badge.

## Galaxy flight (v0.1.0)

A real-time WebGL expedition through eight planetary destinations. Launch with
**Take flight**, use W/S for thrust, arrow keys or A/D to steer, Q/E to roll,
Shift to boost, Space to brake, and drag the scene to look around. The flight
manual is available from **?**. Touch devices have steering and thrust controls.
**L** guides a surface/cloud-deck approach or returns to orbit, **J** traverses a
wormhole, **M** opens the star chart, **C** changes camera, and **R** resets orbit.

The Earth is a complete geographically textured globe using its 6,371 km mean
radius (100 km per world unit). Other planets retain their radii too. Distances,
spacecraft scale, and velocities are adapted for play, and local landing zones
are procedural rather than street-level geographic terrain. Gas giants allow
cloud-deck approaches, not solid-surface landings. The star field is a seeded
3D spiral-galaxy representation, not a catalog of every Milky Way star.

`api/sector.js` runs as a Vercel serverless function. It assigns separate logical
sectors for orbit, atmosphere, and surface, while the client retains continuous
flight state. It is not a persistent multiplayer backend. A plain Python preview
has no `/api/sector` route, so it clearly shows **LOCAL** and retries in the
background; all exploration remains playable. Production shows the real Vercel
region returned by the router. No API keys or external services are needed.

Three.js r170 is vendored locally with its MIT license. The Earth and cloud
textures are NASA imagery; remaining visuals are procedural. Assets and all
imports stay in the existing content-hashed build graph. Rendering pauses in
hidden tabs and gameplay pauses while dialogs are open. Reduced motion disables
ambient movement and boost FOV effects. Sound is opt-in. Without WebGL, a clear
fallback preserves feature history and the version badge.

Run gameplay and router checks with `node --test tests/*.test.mjs` (Node 22+).

## Add a community feature

1. Moderate suggestions before selection. Reject racism, sexism, violence,
   inappropriate content, copyrighted material, and uncertain cases.
2. Exclude ideas that are not game-related or have already shipped. Rank eligible
   replies by `(likes + 1) * (creativity ** 1.5)`, with creativity rated 1–10 for
   how creative or ridiculous the idea is, and select the highest score every
   15 minutes during the 30-hour contest, starting at the announcement.
   The X post and recurring selection are configured separately;
   this site does not claim that a polling loop is already running.
3. **Before implementation**, append an `in_progress` entry to `public/features.json`
   and merge/deploy that small status-only PR. Include `id` (stable slug), `title`,
   `description` (plain-language scope), `prompt` (the full public feature request),
   `sourceUrl` (the original tweet), and `startedAt` (ISO 8601). For example, the
   shape is `{ "id": "chosen-idea", "status": "in_progress", "title": "…",
   "description": "…", "prompt": "…", "sourceUrl": "https://x.com/author/status/123",
   "startedAt": "2026-12-19T04:00:00Z" }`. This is documentation, not a seed entry.
   If another feature is still being built, publish the new winner right away as a
   `queued` entry instead: the same fields, plus `author`, `plannedVersion` (for
   example `v0.2.0`) and `queuedAt` in place of `startedAt`. Queued picks show a quiet
   "Queued" pill above active builds. When work starts, switch the same entry to
   `in_progress` and add `startedAt`.
4. Implement the chosen idea as a focused module under `public/src/features/`
   and wire it from `main.js`. Add dependencies or a build tool only when needed.
5. In the implementation PR, update the **same** entry to `status: "shipped"`,
   add `shippedAt` and `version` (`v0.1.0` for the first feature, then minor bumps).
   Retain the prompt and tweet for history. The badge and count only reflect shipped
   entries; pending work never bumps the version. Keep entries oldest first.
6. Verify the page and history on desktop and mobile before merging. If work is
   abandoned, remove its pending entry rather than leaving it permanently active.
7. Capture a few screenshots and **one short gameplay demo** of that released
   state and attach them to the same history entry as described below. Media must
   not delay shipping: merge the game first and add the captures in a follow-up
   PR if needed, without changing its version or adding another history entry.

### Gameplay captures in history

The `baseline` entry in `public/src/starting-state.js` records the actual v0.0.0 app at the start of the contest,
using `capturedAt` and a screenshot linked to the announcement post. It stays
below active builds and shipped releases, does not count as a community feature,
and does not disable the blank-canvas effect or change the version badge. Keep
that historical screenshot when the first game feature replaces the canvas.
It stays outside `features.json` so already-open tabs with older validators can
continue receiving community-feature updates without a reload.

Shipped entries may include `screenshots` and a single `video`. Entries without
media keep their current appearance; attachments appear under a collapsed
**View gameplay** disclosure. Screenshots open at full size in a new tab, and
the inline video uses native controls with no autoplay. Media only loads when
expanded, and playback pauses when the disclosure/drawer closes or the tab hides.
History refreshes also pick up media attached after shipping.

Store optimized images and a short, browser-compatible MP4 (H.264) or WebM under
`public/media/<version>/`, or use stable public HTTPS asset URLs. Use root-relative
`/media/...` URLs for repository files: history is a mutable feed outside the
hashed module graph. Give captures descriptive, immutable filenames; do not
overwrite a previous release's assets. Keep clips small and preferably silent;
use a plain-text `caption` to describe what the demo shows. Each screenshot needs
meaningful `alt` text. Capture the released gameplay, not the history drawer or
a later version; if necessary, check out that release in a separate worktree.

Example optional fields on a shipped entry (documentation only, not seed data):

```json
{
  "screenshots": [
    { "src": "/media/v0.1.0/opening.webp", "alt": "The player at the start of the new level" },
    { "src": "/media/v0.1.0/playing.webp", "alt": "The player using the new game mechanic" }
  ],
  "video": {
    "src": "/media/v0.1.0/gameplay.mp4",
    "poster": "/media/v0.1.0/opening.webp",
    "caption": "A short playthrough of the new mechanic."
  }
}
```

`poster` and `caption` are optional. Missing or malformed attachments are ignored
without hiding the feature; media on `in_progress` entries is not displayed.
Only root-relative `/media/` paths and absolute HTTPS URLs are accepted. Do not
use watch-page URLs (for example YouTube) as video sources; use direct media URLs.
Never commit demo history entries or bump the empty canvas above `v0.0.0` for
history infrastructure or media-only updates.

History refreshes on load, when opened, on tab return, and every 15 seconds while
the tab is visible. Updates become visible after the status deployment is live,
without a page reload. The root JSON feed intentionally stays outside the hashed
asset graph, uses `no-store`, and gets a fresh query per request to avoid old CDN
entries. Network failures keep the last successful state and retry automatically.
Unchanged data does not rerender, preserving keyboard focus and expanded prompts.
No deployment or X polling happens in the browser; the selection/build loop must
publish the status PR as its first step. Never include private implementation
instructions, credentials, or unmoderated suggestions in the public prompt.

Registry content is displayed with `textContent`, not raw HTML. No API keys,
moderation services, user-submitted content, or X credentials belong in the client.
