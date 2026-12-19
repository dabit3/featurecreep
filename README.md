# FeatureCreep

A community-driven game, starting with nothing. The initial site is intentionally
only a name, an empty state, and a quiet feature-history drawer.

## Run locally

No build step or dependencies are required. With Python 3 installed:

```sh
python3 -m http.server 5173 --directory public
```

Open http://localhost:5173. ES modules need an HTTP server, not a `file://` URL.
Vercel serves `public/` directly using `vercel.json`. Connect this repository to
Vercel to deploy each merged change automatically.

## Structure

- `public/index.html` — the shell and accessible native history dialog.
- `public/styles.css` — responsive visual design and reduced-motion support.
- `public/src/main.js` — the small entry point for wiring future modules.
- `public/src/history.js` — feature-history rendering and dialog behavior.
- `public/src/features/registry.js` — shipped features, empty until one ships.

## Temporary blank canvas

The monochrome laser uses Canvas UI's dependency-free vanilla WebGL component,
vendored under `public/src/blank-canvas/` with its license and source attribution.
The title and controls stay regular HTML. WebGL-unavailable browsers get a static
light line; reduced motion freezes the effect and hidden tabs pause rendering.

This is decoration, not a shipped community feature. The effect only loads while
the registry is empty. **In the first feature PR, delete the entire
`public/src/blank-canvas/` directory, its conditional import in `main.js`, the
marked temporary CSS block, and this README section.** See `AGENTS.md`.

## Add a community feature

1. Moderate suggestions before selection. Reject racism, sexism, violence,
   inappropriate content, copyrighted material, and uncertain cases.
2. Exclude ideas that have already shipped; select the remaining reply with the
   most likes. The X post and recurring selection are configured separately;
   this site does not claim that a polling loop is already running.
3. Implement the chosen idea as a focused module under `public/src/features/`
   and wire it from `main.js`. Add dependencies or a build tool only when needed.
4. Append an entry to `features` with `id`, `title`, `description`, `shippedAt`
   (ISO date), and optionally `sourceUrl`. History displays newest first and
   derives the feature count from the same registry. Do not add placeholder entries.
5. Open a PR and verify the page and history on desktop and mobile before merging.

Registry content is displayed with `textContent`, not raw HTML. No API keys,
moderation services, user-submitted content, or X credentials belong in the client.
