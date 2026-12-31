# Glinto CLI

Keep product screenshots in sync with your code.

Glinto turns a list of pages and components into repeatable screenshots for READMEs, documentation, and component galleries. A developer defines each shot once and reruns the same capture after a UI change.

**Local preview.** Run from this checkout with Node.js 22.14+ and pnpm 10. The package is unpublished.

```sh
pnpm install --frozen-lockfile
pnpm browser
pnpm build
pnpm glinto init
```

Use `pnpm glinto init --yes` for defaults. Initialization preserves an existing config. Only load trusted configs because they execute TypeScript.

## First capture

Start the target app separately. Edit the generated `glinto.config.ts` to choose the images you need.

```ts
import { defineConfig } from "glinto"

export default defineConfig({
  baseUrl: "http://localhost:3000",
  output: "./docs/images",
  shots: [
    { name: "dashboard", path: "/dashboard" },
    { name: "revenue", path: "/dashboard", selector: "#revenue-chart" },
  ],
})
```

Run `pnpm glinto capture` to write `dashboard.png` and `revenue.png`. Reference those paths in your docs. Future captures update the same files, so you can review the images in Git without editing Markdown.

Use `pnpm glinto capture --only revenue` for one shot. Output defaults to `./screenshots`. A shot defaults to a 1440 × 900 light viewport. Override `viewport: { width, height }` or `colorScheme: "dark"` per shot. Set `fullPage: true` for a scrolling page or `selector` for one visible element. Use `waitFor` to wait for a visible readiness selector.

Glinto skips byte-identical PNGs. Failed shots keep their previous files, and the command exits 1 after processing the remaining shots.

## Sign in and capture an interaction

Install the visible browser once with `pnpm browser:login`. Configure a login page and choose a selector that appears on every signed-in page you capture.

```ts
import { defineConfig } from "glinto"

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

1. Run `pnpm glinto login`, sign in with a demo account, then return to your application and confirm in the terminal.
2. Run `pnpm glinto capture --only invite`. Actions run in order. An optional async `beforeCapture(page)` Playwright hook runs next, followed by the shot's final `waitFor` and screenshot.
3. Run `pnpm glinto logout` to remove the local session. Server-side sessions remain active until revoked by your app.

By default a shot reuses a saved session for the same origin when available. Set `auth: true` to require one or `auth: false` for a clean public view. Login opens the app root unless you set `loginPath`. An access error, detected login redirect, or missing signed-in element fails the shot. Use a reliable selector for apps that show login forms without redirecting.

Treat `.glinto/auth/session.json` as a secret. It contains unencrypted browser data including matching cookies, local storage, and IndexedDB. Glinto creates a local ignore file. Never share this directory. Session storage is not restored. Only run trusted actions against demo data because clicks can change your application.

## Watch a project

Run `pnpm glinto watch` or `pnpm glinto watch --only invite` from the project directory. Start the app separately with live reload. Glinto captures once and repeats after changes to source, markup, styles, or JSON. It skips generated PNGs and common dependency and build directories. Press Ctrl+C to stop. Use read-only workflows because each run repeats all configured actions.

## Screenshot styling

Add `style: {}` alongside `baseUrl` to get this default look. Omit it to keep raw PNGs.

![Default Glinto frame around a sample analytics chart](docs/styling.png)

```ts
export default defineConfig({
  baseUrl: "http://localhost:3000",
  style: {
    frame: "macos",
    background: "aurora",
    padding: 64,
    radius: 16,
    shadow: "soft",
  },
  shots: [
    { name: "dashboard", path: "/dashboard" },
    { name: "billing", path: "/billing", style: { background: "sunset" } },
    { name: "raw", path: "/dashboard", style: false },
  ],
})
```

Each shot inherits the project style and can override individual options. Set a shot's style to `false` to skip all decoration.

| Option | Values |
| --- | --- |
| Frame | `macos`, `dark`, `none`. Frames add 40 px above the capture. |
| Background | `aurora`, `sunset`, `midnight`, `transparent`, or a six-digit hex color such as `#172554` |
| Padding | 0–1024 px on each side |
| Radius | 0–512 px, capped at half the shorter window dimension |
| Shadow | `none`, `soft`, `large`. Shadows use the padding area and disappear at zero padding. |

## Development

Run `pnpm test` for the build and local Chromium integration test, `pnpm typecheck` for source types, and `pnpm check` for Biome.

## Project notes

- [CLI design and implementation plan](docs/plan.md)
- [Contributor and agent instructions](AGENTS.md)

The CLI lives here. The website will have its own repository later.

## License

[MIT](LICENSE)
