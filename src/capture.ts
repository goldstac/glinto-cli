import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { type Browser, chromium } from "playwright";
import { checkLogin, loadSession } from "./auth.js";
import { validate } from "./config.js";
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
	auto: boolean,
) {
	const base = config.baseUrl;
	const storageState =
		shot.auth === false ? undefined : await loadSession(base);
	if (shot.auth && !storageState)
		throw Error("Session required. Run kadro login.");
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
			throw Error("Access denied. Check permissions or run kadro login.");
		if (!response?.ok())
			throw new Error(`Page returned ${response?.status() ?? "no response"}`);
		if (
			storageState &&
			new URL(page.url()).pathname === (config.loginPath ?? "/login") &&
			new URL(shot.path, base).pathname !== new URL(page.url()).pathname
		)
			throw Error("Redirected to login. Run kadro login.");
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
		if (auto) {
			const elements = await page
				.locator("[data-kadro]")
				.filter({ visible: true })
				.all();
			const images = [];
			for (const element of elements) {
				const name = (await element.getAttribute("data-kadro")) ?? "";
				validate({ baseUrl: base, shots: [{ name, path: "/" }] });
				images.push({ name, data: await element.screenshot(options) });
			}
			return images;
		}
		const data = shot.selector
			? await page
					.locator(shot.selector)
					.filter({ visible: true })
					.screenshot(options)
			: await page.screenshot({ ...options, fullPage: shot.fullPage });
		return [{ name: shot.name, data }];
	} finally {
		await context.close();
	}
}

export async function capture(
	config: ReturnType<typeof validate>,
	only?: string,
	auto = false,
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
	const pending = [];
	const names = new Set(config.shots.map((s) => s.name.toLowerCase()));
	try {
		await mkdir(config.output, { recursive: true });
		for (const shot of shots) {
			try {
				const images = await render(browser, config, shot, auto);
				for (const image of images) {
					const key = image.name.toLowerCase();
					if (auto && names.has(key))
						throw Error(`Duplicate or reserved component name: ${image.name}`);
					names.add(key);
					pending.push({ ...image, style: shot.style });
				}
			} catch (error) {
				results.push({
					name: shot.name,
					status: "failed",
					error: String(error),
				});
			}
		}
		if (auto && results.length) return results;
		if (auto && !pending.length)
			throw Error("No visible [data-kadro] components found.");
		for (const { name, data, style } of pending) {
			try {
				let png = data;
				if (style !== false && (config.style || style)) {
					const { decorate, resolveStyle } = await import("./style.js");
					png = await decorate(data, resolveStyle(config.style, style));
				}
				const status = await save(resolve(config.output, `${name}.png`), png);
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
