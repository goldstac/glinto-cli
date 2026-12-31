# Kadro CLI plan

## First milestone

Capture a page and a component from a running local app, then repeat the capture after a UI change. The first release targets Chromium and PNG output. The user starts the app and installs the browser locally.

## Implemented command behavior

| Command | Behavior |
| --- | --- |
| `kadro login` / `logout` | Save or clear local browser state for repeat captures. |
| `kadro watch` | Repeat captures after source changes. Supports `--only`. |
| `kadro capture --auto` | Capture visible named components on configured pages. |
| `kadro diff` | Compare current screens with stored baselines and write difference images. |
| `kadro record [name]` | Save browser interactions as a reviewable JSON shot. |
| `kadro init` | Ask for the base URL, output directory, and first page. Write a typed config. Preserve existing configs. |
| `kadro capture` | Validate the full config, launch Chromium once, and capture every shot in an isolated context. |
| `kadro capture --only revenue` | Capture one named shot. Reject unknown names before launching Chromium. |

Capture runs without prompts. Exit 0 when every requested shot succeeds and 1 on failure. Continue after an individual shot fails and summarize failures by name. If Chromium is missing, print the matching Playwright install command.

## GitHub Action

The root `action.yml` is a composite action published on the GitHub Marketplace as **Kadro Screenshot Updates** (`v0.1.1`, with a floating `v0` tag). It has `update` and `check` modes. Update mode starts the optional app command, waits for `baseUrl`, captures screenshots, commits only the configured output directory to a stable branch, and opens or updates a pull request with the changed file list. It exits successfully without touching Git when nothing changed. Check mode runs `kadro diff` and preserves exit code 2 on visual changes. The orchestrator lives in `src/action.ts` and links the action checkout into `node_modules/kadro` when the consumer has not installed the package.

## Configuration contract

Use the [README example](../README.md#first-capture) as the first integration fixture.

- Load a trusted local `kadro.config.ts` with c12 and validate with Zod. Export `defineConfig` for editor support. Config files execute code.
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

- Publish the package to npm.
- Build Studio with React and Vite. Keep the marketing website separate.
