import { execFile } from "node:child_process";
import {
	mkdir,
	mkdtemp,
	readFile,
	rm,
	stat,
	symlink,
	writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { schema } from "../src/index.js";

test.each([
	[{ name: "../bad", path: "/" }],
	[{ name: "a", path: "//other.test" }],
	[{ name: "a", path: "/", selector: "div", fullPage: true }],
	[
		{ name: "a", path: "/" },
		{ name: "A", path: "/" },
	],
])("rejects invalid shots %j", (...shots) => {
	expect(schema.safeParse({ baseUrl: "http://localhost", shots }).success).toBe(
		false,
	);
});

test("init, repeat captures, selective updates and failure recovery", async ({
	onTestFinished,
}) => {
	const cwd = await mkdtemp(join(tmpdir(), "kadro-"));
	onTestFinished(() => rm(cwd, { recursive: true, force: true }));
	await mkdir(join(cwd, "node_modules"));
	await symlink(process.cwd(), join(cwd, "node_modules/kadro"), "junction");
	const run = (...args: string[]) =>
		promisify(execFile)(process.execPath, [resolve("dist/cli.js"), ...args], {
			cwd,
		});
	await run("init", "-y");
	const file = join(cwd, "kadro.config.ts");
	const original = await readFile(file, "utf8");
	await expect(run("init", "-y")).rejects.toMatchObject({ code: 1 });
	expect(await readFile(file, "utf8")).toBe(original);
	await expect(run("capture", "--only", "missing")).rejects.toMatchObject({
		stderr: expect.stringContaining("Unknown shot"),
	});
	let title = "Dashboard";
	const server = createServer((_, res) => {
		res.setHeader("Content-Type", "text/html");
		res.end(
			`<h1>${title}</h1><div id="revenue-chart" style="background:red;width:100px;height:50px"></div>`,
		);
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	onTestFinished(() => {
		server.close();
	});
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("Missing port");
	const shots = [
		{ name: "revenue", path: "/dashboard", selector: "#revenue-chart" },
		{ name: "dashboard", path: "/dashboard", style: false },
	];
	const configure = () =>
		writeFile(
			file,
			`export default ${JSON.stringify({ baseUrl: `http://127.0.0.1:${addr.port}`, style: { padding: 12 }, output: "./docs/images", shots })}`,
		);
	await configure();
	expect((await run("capture")).stdout).toContain("2 new");
	const chart = join(cwd, "docs/images/revenue.png");
	const before = await stat(chart);
	expect((await readFile(chart)).readUInt32BE(16)).toBe(124);
	expect((await run("capture")).stdout).toContain("2 unchanged");
	title = "New heading";
	expect((await run("capture")).stdout).toContain("1 changed, 1 unchanged");
	shots[0].selector = "h1, div";
	await configure();
	await expect(run("capture")).rejects.toMatchObject({
		code: 1,
		stderr: expect.stringContaining("failed revenue"),
		stdout: expect.stringContaining("unchanged dashboard"),
	});
	expect((await stat(chart)).mtimeMs).toBe(before.mtimeMs);
	expect((await run("capture", "--only", "dashboard")).stdout).toContain(
		"1 unchanged, 0 failed",
	);
}, 60000);
