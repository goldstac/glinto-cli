# Kadro

Keep product screenshots in sync with your code.

Kadro turns a list of pages and components into repeatable screenshots for READMEs, documentation, and component galleries. A developer defines each shot once and reruns the same capture after a UI change.

**Local preview.** Run from this checkout with Node.js 22.14+ and pnpm 10. The package is unpublished.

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

## Screenshot styling

Add `style: {}` alongside `baseUrl` to get this default look. Omit it to keep raw PNGs.

![Default Kadro frame around a sample analytics chart](docs/styling.png)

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
