# Glinto CLI plan

## First milestone

Capture a page and a component from a running local app, then repeat the capture after a UI change. The first release targets Chromium and PNG output. The user starts the app and installs the browser locally.

## Implemented command behavior

| Command | Behavior |
| --- | --- |
| `glinto login` / `logout` | Save or clear local browser state for repeat captures. |
| `glinto watch` | Repeat captures after source changes. Supports `--only`. |
| `glinto init` | Ask for the base URL, output directory, and first page. Write a typed config. Preserve existing configs. |
| `glinto capture` | Validate the full config, launch Chromium once, and capture every shot in an isolated context. |
| `glinto capture --only revenue` | Capture one named shot. Reject unknown names before launching Chromium. |

Capture runs without prompts. Exit 0 when every requested shot succeeds and 1 on failure. Continue after an individual shot fails and summarize failures by name. If Chromium is missing, print the matching Playwright install command.

## Configuration contract

Use the [README example](../README.md#first-capture) as the first integration fixture.

- Load a trusted local `glinto.config.ts` with c12 and validate with Zod. Export `defineConfig` for editor support. Config files execute code.
- Require an HTTP(S) base URL and a nonempty list of shots. Resolve output relative to the config file, defaulting to `./screenshots`.
- Require unique, filename-safe shot names and same-origin paths. Reject traversal and collisions before writing files.
- Default to a 1440 × 900 viewport, 1× scale, and light color scheme. Allow viewport and color scheme overrides per shot.
- Capture the viewport by default. A selector must match exactly one visible element. Allow a full-page option only without a selector.

## Build order

Steps 1–4 are available locally. See the README for styling options.

1. **CLI and config.** Set up strict TypeScript, pnpm, Commander, Clack, c12, Zod, Vitest, and Biome. Test config errors and repeat initialization in a temporary directory.
2. **Capture engine.** Use Playwright against a local fixture. Wait for fonts and an optional readiness selector, disable animations, hide the caret, and bound waits. Close browser resources on failure.
3. **Reliable updates.** Compare PNG bytes before writing. Replace changed files atomically and preserve the last good image on failure. Report new, changed, unchanged, and failed shots.
4. **Presentation.** Add opt-in Sharp rendering for padding, backgrounds, shadows, and browser frames. Keep raw PNG output available.

## Acceptance test

Capture a static dashboard and its revenue chart twice in the same browser environment. Verify the second run leaves both files untouched. Change only the page heading and confirm only the dashboard image changes. Break the chart selector and confirm the command reports the failed shot, exits 1, and preserves the previous chart image.

## Later milestones

- Record interactions visually and export the existing action format.
- Discover visible `data-glinto` elements on configured routes. Decide on the public attribute name before release.
- Use Pixelmatch for visual review and add a GitHub Action that proposes updates through pull requests.
- Build Studio with React and Vite. Keep the marketing website separate.
