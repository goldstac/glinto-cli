# Kadro

Keep product screenshots in sync with your code.

Kadro turns a list of pages and components into repeatable screenshots for READMEs, documentation, and component galleries. A developer defines each shot once and reruns the same capture after a UI change.

**Local preview.** The npm package is not published yet. Run from this checkout with Node.js 22.14+ and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm browser
pnpm build
pnpm kadro init
```

Use `pnpm kadro init --yes` for defaults. Initialization preserves an existing config. Only load trusted configs because they execute TypeScript.

## First capture

Start the target app separately. Edit the generated `kadro.config.ts` to choose the images you need.

```ts
import { defineConfig } from "kadro"

export default defineConfig({
  baseUrl: "http://localhost:3000",
  output: "./docs/images",
  shots: [
    { name: "dashboard", path: "/dashboard" },
    { name: "revenue", path: "/dashboard", selector: "#revenue-chart" },
  ],
})
```

Run `pnpm kadro capture` to write `dashboard.png` and `revenue.png`. Reference those paths in your docs. Future captures update the same files, so you can review the images in Git without editing Markdown.

Use `pnpm kadro capture --only revenue` for one shot. Output defaults to `./screenshots`. A shot defaults to a 1440 × 900 light viewport. Override `viewport: { width, height }` or `colorScheme: "dark"` per shot. Set `fullPage: true` for a scrolling page or `selector` for one visible element. Use `waitFor` to wait for a visible readiness selector.

Kadro skips byte-identical PNGs. Failed shots keep their previous files, and the command exits 1 after processing the remaining shots.

## Sign in and capture an interaction

Install the visible browser once with `pnpm browser:login`. Configure a login page and choose a selector that appears on every signed-in page you capture.

```ts
import { defineConfig } from "kadro"

export default defineConfig({
  baseUrl: "http://localhost:3000",
  loginPath: "/login",
  signedInSelector: "[data-account-menu]",
  shots: [{
    name: "invite",
    path: "/team",
    auth: true,
    actions: [
      { click: "#invite-member" },
      { waitFor: "dialog" },
      { fill: "dialog input", value: "alex@example.com" },
    ],
    selector: "dialog",
  }],
})
```

1. Run `pnpm kadro login`, sign in with a demo account, then return to your application and confirm in the terminal.
2. Run `pnpm kadro capture --only invite`. Actions run in order. An optional async `beforeCapture(page)` Playwright hook runs next, followed by the shot's final `waitFor` and screenshot.
3. Run `pnpm kadro logout` to remove the local session. Server-side sessions remain active until revoked by your app.

By default a shot reuses a saved session for the same origin when available. Set `auth: true` to require one or `auth: false` for a clean public view. Login opens the app root unless you set `loginPath`. An access error, detected login redirect, or missing signed-in element fails the shot. Use a reliable selector for apps that show login forms without redirecting.

Treat `.kadro/auth/session.json` as a secret. It contains unencrypted browser data including matching cookies, local storage, and IndexedDB. Kadro creates a local ignore file. Never share this directory. Session storage is not restored. Only run trusted actions against demo data because clicks can change your application.

## Watch a project

Run `pnpm kadro watch` or `pnpm kadro watch --only invite` from the project directory. Start the app separately with live reload. Kadro captures once and repeats after changes to source, markup, styles, or JSON. It skips generated PNGs and common dependency and build directories. Press Ctrl+C to stop. Use read-only workflows because each run repeats all configured actions.

## Discover components

Mark visible elements with unique names in your app.

```html
<section data-kadro="revenue-panel">...</section>
<button data-kadro="upgrade-button">Upgrade</button>
```

Run `pnpm kadro capture --auto --only dashboard` to create `revenue-panel.png` and `upgrade-button.png` on the configured dashboard page. Use `pnpm kadro watch --auto --only dashboard` while editing.

Without `--only`, Kadro visits every configured shot, including repeated routes. Use one shot per page or select a single shot when the same elements appear in multiple views. Discovery runs after the configured actions and readiness checks. It uses the page's style and captures marked elements instead of the configured crop. It does not follow links.

Names must use letters, digits, underscores or hyphens. They must be unique across the run, ignoring case, and distinct from configured shot names. Invalid or duplicate names stop discovery before images are written.

## Review visual changes

1. Run `pnpm kadro capture` to save a baseline. Keep these PNGs.
2. Change your app and run `pnpm kadro diff` **before** capturing again. Stop watch mode first because it updates the baseline.
3. Inspect highlighted changes in `.kadro/diffs/`. Run `pnpm kadro capture` again when you want to accept the new images.

Use the same flags for both commands, including `--only dashboard` or `--auto`. Diff renders fresh images in temporary storage and compares final, styled pixels with Pixelmatch. Different image sizes use a transparent top-left aligned canvas and are reported as resized. Matching images clear the previous diff for that name. Only currently discovered components are checked. Removed components are not reported.

| Exit code | Meaning |
| --- | --- |
| 0 | All compared images match |
| 1 | Capture error, missing baseline, or invalid configuration |
| 2 | Visual changes detected |

## Update screenshots with GitHub Actions

The composite action is published on the [GitHub Marketplace](https://github.com/marketplace/actions/kadro-screenshot-updates) as **Kadro Screenshot Updates**. Use it to capture screenshots in CI and open or update a pull request whenever the images change. It works from a checkout without installing the npm package.

Use `@v0` to follow the latest compatible release or pin `@v0.1.1`.

```yaml
name: Screenshots
on:
  push:
    branches: [main]
permissions:
  contents: write
  pull-requests: write
jobs:
  screenshots:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pnpm install --frozen-lockfile
      - uses: goldstac/kadro@v0.1.1
        with:
          start-command: pnpm start
```

The action installs Kadro and Chromium, starts `start-command` when provided, waits for `baseUrl` in `kadro.config.ts`, runs `kadro capture`, and commits only the configured output directory to the `kadro/update-screenshots` branch. If files changed it opens or updates a pull request and stops the app afterwards. If nothing changed it exits successfully without touching Git. Install app dependencies before the action when `start-command` needs them.

Inputs:

| Input | Default | Behavior |
| --- | --- | --- |
| `mode` | `update` | `update` captures and opens a pull request. `check` runs `kadro diff` and fails on visual changes. |
| `start-command` | | Shell command that starts the app before capture. |
| `only` | | Capture or compare one named shot. |
| `auto` | `false` | Capture or compare discovered `data-kadro` components. |
| `branch` | `kadro/update-screenshots` | Branch used for the screenshot pull request. |
| `base` | pushed branch or repository default | Base branch for the pull request. |
| `pr-title` | `Update screenshots` | Pull request title. |
| `commit-message` | `chore: update screenshots` | Commit message for the update. |
| `wait-timeout` | `60` | Seconds to wait for the app URL. |
| `token` | `github.token` | Token used to push the branch and manage the pull request. |

In `check` mode the diff images stay in `.kadro/diffs` for a later artifact upload step. Update mode pushes with the workflow token and needs `contents: write` and `pull-requests: write`. It is intended for pushes to a branch in the same repository, not pull requests from forks. Before the package is published, the action links itself into `node_modules/kadro` so configs that import `defineConfig` from `kadro` keep working.

## Record interactions

Install the visible browser with `pnpm browser:login` and start the application. Use a demo account and sign in with `pnpm kadro login` first if needed.

```sh
pnpm kadro record invite --path /team
```

Interact with the Chromium window, then confirm in the terminal while the window is open. Review `.kadro/recordings/invite.json`, replace any `REPLACE_ME` placeholders, and copy the object into your config's `shots` array. Run `pnpm kadro capture --only invite` to replay. Existing recordings are preserved, so use a different name for another take.

The recorder handles main-page clicks and text fills on the app origin. Give elements unique IDs for stable selectors. Otherwise, the recorder uses their positions in the DOM. Add readiness waits or custom Playwright hooks by hand for complex interactions. Keyboard shortcuts, drag gestures, and embedded frames are outside the recorder's scope.

Input values are omitted by default. Use `--include-values` only with synthetic data. It writes supported field values as plain text. Password inputs and elements inside `[data-private]` or `[data-kadro-ignore]` are skipped. Always review selectors and paths for sensitive information before sharing.

## Screenshot styling

Set `style` to add a decorated frame. Omit it, or set a shot's `style` to `false`, to keep raw PNGs.

![Default Kadro frame around a sample analytics chart](docs/styling.png)

### Templates

Use a named template as a starting point:

```ts
export default defineConfig({
  baseUrl: "http://localhost:3000",
  style: { template: "docs" },
  shots: [
    { name: "dashboard", path: "/dashboard" },
    { name: "billing", path: "/billing", style: { template: "showcase", background: "ocean" } },
    { name: "raw", path: "/dashboard", style: false },
  ],
})
```

| Template | Frame | Background | Padding | Radius | Shadow |
| --- | --- | --- | --- | --- | --- |
| `showcase` | `macos` | `aurora` | 64 | 16 | `large` |
| `docs` | `macos` | `paper` | 32 | 12 | `soft` |
| `browser` | `browser` | `paper` | 40 | 14 | `soft` |
| `dark` | `dark` | `midnight` | 48 | 16 | `large` |
| `social` | `macos` | `dusk` | 72 | 20 | `large` |
| `minimal` | `none` | `transparent` | 0 | 0 | `none` |

A shot inherits the project style and can override individual options. A shot that sets `template` starts from that template's defaults instead of the project style; its other fields still override the template. Without a template, the default is `frame: "macos"`, `background: "aurora"`, `padding: 64`, `radius: 16`, and `shadow: "soft"`.

### Options

| Option | Values |
| --- | --- |
| Template | `showcase`, `docs`, `browser`, `dark`, `social`, `minimal` |
| Frame | `macos`, `dark`, `browser`, `none`. Frames add 40 px above the capture; `browser` adds 44 px. |
| Background | `aurora`, `sunset`, `midnight`, `ocean`, `ember`, `forest`, `dusk`, `paper`, `transparent`, or a six-digit hex color such as `#172554` |
| Padding | 0–1024 px on each side |
| Radius | 0–512 px, capped at half the shorter window dimension |
| Shadow | `none`, `soft`, `large`. Shadows use the padding area and disappear at zero padding. |

The `browser` frame draws an address bar with a URL pill. Windows have a hairline border and layered shadow, and gradient backgrounds include a soft corner glow.

## Development

Run `pnpm test` for the build and local Chromium integration test, `pnpm typecheck` for source types, and `pnpm check` for Biome.

## Project notes

- [CLI design and implementation plan](docs/plan.md)
- [Contributor and agent instructions](AGENTS.md)

The CLI lives here. The website will have its own repository later.

## License

[MIT](LICENSE)
