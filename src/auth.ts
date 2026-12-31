import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { type BrowserContext, chromium, type Page } from "playwright";
import type { Config } from "./index.js";

type State = Awaited<ReturnType<BrowserContext["storageState"]>>;
const file = ".glinto/auth/session.json";
export const logout = () => rm(file, { force: true });
export async function loadSession(base: string) {
	let raw: string;
	try {
		raw = await readFile(file, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
	try {
		const { origin, state } = JSON.parse(raw);
		if (origin !== new URL(base).origin) return;
		if (!Array.isArray(state.cookies) || !Array.isArray(state.origins))
			throw Error();
		return state as State;
	} catch {
		throw Error("Invalid local session. Run glinto logout and glinto login.");
	}
}
export async function saveSession(base: string, state: State) {
	const url = new URL(base);
	const cookies = state.cookies.filter(
		(c) =>
			c.domain === url.hostname ||
			(c.domain.startsWith(".") &&
				(url.hostname === c.domain.slice(1) ||
					url.hostname.endsWith(c.domain))),
	);
	const origins = state.origins.filter((o) => o.origin === url.origin);
	await mkdir(".glinto/auth", { recursive: true, mode: 0o700 });
	await writeFile(".glinto/auth/.gitignore", "*\n");
	const temp = `${file}.${randomUUID()}`;
	try {
		await writeFile(
			temp,
			JSON.stringify({ origin: url.origin, state: { cookies, origins } }),
			{ mode: 0o600, flag: "wx" },
		);
		await rename(temp, file);
	} finally {
		await rm(temp, { force: true });
	}
}

export async function checkLogin(page: Page, base: string, marker?: string) {
	if (new URL(page.url()).origin !== new URL(base).origin)
		throw Error("Return to the configured app and run glinto login.");
	if (marker)
		await page
			.locator(marker)
			.waitFor({ timeout: 5000 })
			.catch(() => {
				throw Error(
					"Signed-in element missing. Session may have expired. Run glinto login.",
				);
			});
}

export async function login(config: Config, confirm: () => Promise<boolean>) {
	const browser = await chromium.launch({ headless: false }).catch((error) => {
		if (String(error).includes("Executable doesn't exist"))
			throw Error(
				"Run pnpm exec playwright install chromium for interactive login.",
			);
		throw error;
	});
	try {
		const context = await browser.newContext();
		const page = await context.newPage();
		const response = await page.goto(
			new URL(config.loginPath ?? "/", config.baseUrl).href,
		);
		if (!response?.ok())
			throw Error("Could not open login page. Check loginPath.");
		if (!(await confirm()))
			throw Error("Login cancelled. Previous session preserved.");
		await checkLogin(page, config.baseUrl, config.signedInSelector);
		await saveSession(
			config.baseUrl,
			await context.storageState({ indexedDB: true }),
		);
	} finally {
		await browser.close();
	}
}
