# Kadro

Keep product screenshots in sync with your code.

Kadro will turn a list of pages and components into repeatable screenshots for READMEs, documentation, and component galleries. A developer defines each shot once and reruns the same capture after a UI change.

**Status — Planning.** The CLI is not implemented yet. The examples below describe the proposed interface.

## First capture

With your app running locally, run `kadro init` to create a configuration file. Edit the generated `kadro.config.ts` to choose the images you need.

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

Run `kadro capture` to write `dashboard.png` and `revenue.png`. Reference those paths in your docs. Future captures update the same files, so you can review the images in Git without editing Markdown.

## Project notes

- [CLI design and implementation plan](docs/plan.md)
- [Contributor and agent instructions](AGENTS.md)

The CLI lives here. The website will have its own repository later.
