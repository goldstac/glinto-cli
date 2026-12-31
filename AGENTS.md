# Working on Kadro

Read README.md and docs/plan.md before changing the CLI. Keep proposed behavior distinct from shipped features.

## Commits

Always credit the OpenCode bot on every commit that includes OpenCode-assisted work, including documentation, planning, and squash commits. Keep the human author and include this exact trailer once, separated from the commit body by a blank line.

```text
Co-authored-by: opencode-agent[bot] <opencode-agent[bot]@users.noreply.github.com>
```

Do not add this trailer to work that did not involve OpenCode. Check the final message with `git log -1 --format=%B`.

## Development

- Use strict TypeScript, Node.js, and pnpm. Keep one package until there is a concrete reason to split it.
- Keep Commander and Clack output separate from config loading, browser automation, and image processing.
- Preserve stable output filenames. Document changes to flags, config fields, and defaults alongside the implementation.
- Use local fixtures and synthetic data for tests. Never commit credentials, browser sessions, or private screenshots.
- Once scripts exist, run the relevant Vitest tests, type checks, and Biome checks. Report any checks you could not run.
- Keep changes focused and preserve unrelated work. Review the staged diff before committing.
