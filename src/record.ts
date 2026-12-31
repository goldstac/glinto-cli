import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright";
import { checkLogin, loadSession } from "./auth.js";
import { validate } from "./config.js";
import type { Config } from "./index.js";

type Actions = NonNullable<Config["shots"][number]["actions"]>;
type EventStep = { click: string } | { fill: string; value: string };

export async function listen(page: Page, origin: string, values = false) {
	const actions: Actions = [];
	await page.exposeBinding("__kadroStep", ({ frame }, step: EventStep) => {
		if (frame !== page.mainFrame() || URL.parse(frame.url())?.origin !== origin)
			return;
		if (!step || typeof step !== "object") return;
		if (
			"fill" in step &&
			typeof step.fill === "string" &&
			typeof step.value === "string"
		) {
			const previous = actions.at(-1);
			const value = values ? step.value : "REPLACE_ME";
			if (previous && "fill" in previous && previous.fill === step.fill)
				previous.value = value;
			else actions.push({ fill: step.fill, value });
		} else if ("click" in step && typeof step.click === "string")
			actions.push({ click: step.click });
	});
	await page.addInitScript(
		({ origin, values }) => {
			if (window !== window.top || location.origin !== origin) return;
			const send = (
				window as unknown as { __kadroStep: (step: EventStep) => void }
			).__kadroStep;
			function selector(el: Element): string {
				if (
					el.id &&
					document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1
				)
					return `#${CSS.escape(el.id)}`;
				const parent = el.parentElement;
				if (!parent) return ":root";
				return `${selector(parent)} > :nth-child(${Array.from(parent.children).indexOf(el) + 1})`;
			}
			function skip(el: Element) {
				return el.closest(
					'[data-private],[data-kadro-ignore],input[type=password i],input[type=file i],[autocomplete*="cc-"],[autocomplete*="password"],[autocomplete="one-time-code"]',
				);
			}
			document.addEventListener(
				"click",
				(event) => {
					const el = event.target;
					if (!event.isTrusted || !(el instanceof Element) || skip(el)) return;
					send({
						click: selector(el.closest('button,a,[role="button"]') ?? el),
					});
				},
				true,
			);
			document.addEventListener(
				"input",
				(event) => {
					const el = event.target;
					if (
						!event.isTrusted ||
						!(
							el instanceof HTMLTextAreaElement ||
							el instanceof HTMLInputElement
						) ||
						skip(el)
					)
						return;
					if (
						![
							"textarea",
							"text",
							"email",
							"search",
							"tel",
							"url",
							"number",
						].includes(el.type)
					)
						return;
					send({ fill: selector(el), value: values ? el.value : "REPLACE_ME" });
				},
				true,
			);
		},
		{ origin, values },
	);
	return actions;
}

export async function record(
	config: Config,
	name: string,
	path: string,
	values: boolean,
	done: (page: Page) => Promise<boolean>,
) {
	validate({ baseUrl: config.baseUrl, shots: [{ name, path }] });
	const browser = await chromium.launch({ headless: false });
	try {
		const context = await browser.newContext({
			storageState: await loadSession(config.baseUrl),
			viewport: { width: 1440, height: 900 },
		});
		const page = await context.newPage();
		const actions = await listen(page, new URL(config.baseUrl).origin, values);
		const response = await page.goto(new URL(path, config.baseUrl).href);
		if (!response?.ok()) throw Error("Could not open recording page");
		await checkLogin(page, config.baseUrl);
		if (!(await done(page))) throw Error("Recording cancelled");
		await checkLogin(page, config.baseUrl);
		if (!actions.length) throw Error("No supported actions recorded");
		const shot = { name, path, actions };
		validate({ baseUrl: config.baseUrl, shots: [shot] });
		const file = `.kadro/recordings/${name}.json`;
		await mkdir(".kadro/recordings", { recursive: true, mode: 0o700 });
		await writeFile(".kadro/recordings/.gitignore", "*\n", {
			flag: "wx",
		}).catch((error) => {
			if (error.code !== "EEXIST") throw error;
		});
		await writeFile(file, `${JSON.stringify(shot, null, 2)}\n`, {
			flag: "wx",
			mode: 0o600,
		});
		return file;
	} finally {
		await browser.close();
	}
}
