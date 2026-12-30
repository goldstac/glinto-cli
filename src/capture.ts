import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { type Browser, chromium } from "playwright";
import type { validate } from "./config.js";
import type { Config } from "./index.js";

async function save(file: string, data: Buffer) {
	const old = await readFile(file).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== "ENOENT") throw error;
	});
	if (old?.equals(data)) return "unchanged";
	const temp = `${file}.${randomUUID()}.tmp`;
	try {
		await writeFile(temp, data, { flag: "wx" });
		await rename(temp, file);
	} finally {
		await rm(temp, { force: true });
	}
	return old ? "changed" : "new";
}

async function render(
	browser: Browser,
	base: string,
	shot: Config["shots"][number],
) {
	const context = await browser.newContext({
		viewport: shot.viewport ?? { width: 1440, height: 900 },
		colorScheme: shot.colorScheme ?? "light",
		deviceScaleFactor: 1,
	});
	try {
		context.setDefaultTimeout(10000);
		const page = await context.newPage();
		const response = await page.goto(new URL(shot.path, base).href);
		if (!response?.ok())
			throw new Error(`Page returned ${response?.status() ?? "no response"}`);
		if (shot.waitFor) await page.locator(shot.waitFor).waitFor();
		const options = {
			animations: "disabled",
			caret: "hide",
			timeout: 10000,
		} as const;
		// Playwright waits for fonts before taking screenshots.
		if (shot.selector)
			return await page
				.locator(shot.selector)
				.filter({ visible: true })
				.screenshot(options);
		return await page.screenshot({ ...options, fullPage: shot.fullPage });
	} finally {
		await context.close();
	}
}

export async function capture(
	config: ReturnType<typeof validate>,
	only?: string,
) {
	const shots = config.shots.filter(
		(s) => only === undefined || s.name === only,
	);
	if (!shots.length) throw new Error(`Unknown shot: ${only}`);
	const browser = await chromium.launch().catch((error) => {
		if (String(error).includes("Executable doesn't exist"))
			throw new Error(
				"Chromium missing. Run pnpm exec playwright install chromium --only-shell in the Kadro checkout.",
			);
		throw error;
	});
	const results = [];
	try {
		await mkdir(config.output, { recursive: true });
		for (const shot of shots) {
			const name = shot.name;
			try {
				let data = await render(browser, config.baseUrl, shot);
				if (shot.style !== false && (config.style || shot.style)) {
					const { decorate } = await import("./style.js");
					data = await decorate(data, { ...config.style, ...shot.style });
				}
				const status = await save(resolve(config.output, `${name}.png`), data);
				results.push({ name, status });
			} catch (error) {
				results.push({ name, status: "failed", error: String(error) });
			}
		}
		return results;
	} finally {
		await browser.close();
	}
}
