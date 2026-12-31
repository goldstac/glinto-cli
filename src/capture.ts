import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { type Browser, chromium } from "playwright";
import { checkLogin, loadSession } from "./auth.js";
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
	config: Config,
	shot: Config["shots"][number],
) {
	const base = config.baseUrl;
	const storageState =
		shot.auth === false ? undefined : await loadSession(base);
	if (shot.auth && !storageState)
		throw Error("Session required. Run glinto login.");
	const context = await browser.newContext({
		storageState,
		viewport: shot.viewport ?? { width: 1440, height: 900 },
		colorScheme: shot.colorScheme ?? "light",
		deviceScaleFactor: 1,
	});
	try {
		context.setDefaultTimeout(10000);
		const page = await context.newPage();
		const response = await page.goto(new URL(shot.path, base).href);
		if (response && [401, 403].includes(response.status()))
			throw Error("Access denied. Check permissions or run glinto login.");
		if (!response?.ok())
			throw new Error(`Page returned ${response?.status() ?? "no response"}`);
		if (
			storageState &&
			new URL(page.url()).pathname === (config.loginPath ?? "/login") &&
			new URL(shot.path, base).pathname !== new URL(page.url()).pathname
		)
			throw Error("Redirected to login. Run glinto login.");
		await checkLogin(
			page,
			base,
			storageState ? config.signedInSelector : undefined,
		);
		for (const [i, action] of (shot.actions ?? []).entries()) {
			try {
				await checkLogin(page, base);
				if ("click" in action) await page.locator(action.click).click();
				else if ("fill" in action)
					await page.locator(action.fill).fill(action.value);
				else await page.locator(action.waitFor).waitFor();
			} catch {
				throw Error(
					`Step ${i + 1} failed at ${"click" in action ? action.click : "fill" in action ? action.fill : action.waitFor}`,
				);
			}
		}
		await shot.beforeCapture?.(page);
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
				"Chromium missing. Run pnpm exec playwright install chromium --only-shell in the Glinto checkout.",
			);
		throw error;
	});
	const results = [];
	try {
		await mkdir(config.output, { recursive: true });
		for (const shot of shots) {
			const name = shot.name;
			try {
				let data = await render(browser, config, shot);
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
