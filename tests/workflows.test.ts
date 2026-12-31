import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { expect, test } from "vitest";
import { listen } from "../dist/record.js";

test("record, replay, discover and compare without changing baselines", async ({
	onTestFinished,
}) => {
	const cwd = await mkdtemp(join(tmpdir(), "kadro-flow-"));
	onTestFinished(() => rm(cwd, { recursive: true, force: true }));
	const run = (...args: string[]) =>
		promisify(execFile)(process.execPath, [resolve("dist/cli.js"), ...args], {
			cwd,
		});
	let color = "red",
		extra = "";
	const server = createServer((_, res) => {
		res.setHeader("Content-Type", "text/html");
		res.end(
			`<button id="go" onclick="document.querySelector('dialog').showModal()">Open</button><dialog style="position:fixed;inset:10px auto auto 10px;margin:0;padding:0;border:0"><input id="email"><input id="pass" type="password"><div data-kadro="card" style="position:fixed;left:20px;top:100px;width:80px;height:60px;background:${color}"></div></dialog><div hidden data-kadro="skip">hidden</div>${extra}`,
		);
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	onTestFinished(() => {
		server.close();
	});
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("Missing port");
	const baseUrl = `http://127.0.0.1:${addr.port}`;
	const browser = await chromium.launch();
	onTestFinished(() => browser.close());
	const page = await browser.newPage();
	const actions = await listen(page, baseUrl);
	await page.goto(baseUrl);
	await page.click("#go");
	await page.fill("#email", "demo@example.org");
	await page.fill("#pass", "dummy");
	await page.evaluate(() => document.title);
	expect(actions).toEqual([
		{ click: "#go" },
		{ fill: "#email", value: "REPLACE_ME" },
	]);
	await writeFile(
		join(cwd, "kadro.config.ts"),
		`export default ${JSON.stringify({ baseUrl, shots: [{ name: "home", path: "/", actions }] })}`,
	);
	expect((await run("capture", "--auto")).stdout).toContain("new card");
	const images = join(cwd, "screenshots");
	expect(await readdir(images)).toEqual(["card.png"]);
	const file = join(images, "card.png");
	const original = await readFile(file);
	expect((await run("diff", "--auto")).stdout).toContain("unchanged card");
	color = "blue";
	await expect(run("diff", "--auto")).rejects.toMatchObject({
		code: 2,
		stdout: expect.stringContaining("100.00% changed"),
	});
	expect((await readFile(file)).equals(original)).toBe(true);
	expect(
		(await readFile(join(cwd, ".kadro/diffs/card.png"))).readUInt32BE(16),
	).toBe(80);
	extra = '<div data-kadro="Card">Duplicate</div>';
	await expect(run("capture", "--auto")).rejects.toMatchObject({
		code: 1,
		stderr: expect.stringContaining("Duplicate"),
	});
	expect((await readFile(file)).equals(original)).toBe(true);
	extra = '<div data-kadro="../bad">Invalid</div>';
	await expect(run("capture", "--auto")).rejects.toMatchObject({ code: 1 });
	expect(await readdir(images)).toEqual(["card.png"]);
}, 120000);

test("pixel comparison reports exact color changes and canvas resizing", async () => {
	const { compare } = await import("../src/diff.js");
	const sharp = (await import("sharp")).default;
	const png = (width: number, background: string) =>
		sharp({ create: { width, height: 4, channels: 4, background } })
			.png()
			.toBuffer();
	const red = await png(4, "red");
	expect(await compare(red, red)).toBeUndefined();
	expect((await compare(red, await png(4, "blue")))?.percent).toBe("100.00");
	expect((await compare(red, await png(6, "red")))?.resized).toBe(true);
});
