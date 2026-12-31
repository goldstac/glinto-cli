import { access, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadConfig } from "c12";
import { z } from "zod";
import { type Config, schema } from "./index.js";

const file = "kadro.config.ts";
export function validate(input: unknown) {
	const result = schema.safeParse(input);
	if (!result.success) throw new Error(z.prettifyError(result.error));
	return result.data;
}
export async function init(config: Config) {
	const data = validate(config);
	await writeFile(
		file,
		`import { defineConfig } from "kadro"\n\nexport default defineConfig(${JSON.stringify(data, null, 2)})\n`,
		{ flag: "wx" },
	);
}
export async function readConfig() {
	const path = resolve(file);
	await access(path).catch(() => {
		throw new Error(
			"Cannot read kadro.config.ts. Run kadro init in your project first.",
		);
	});
	const { config } = await loadConfig({
		configFile: path,
		rcFile: false,
		globalRc: false,
		packageJson: false,
		extend: false,
	});
	return validate(config);
}
