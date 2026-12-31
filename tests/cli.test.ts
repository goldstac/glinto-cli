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
	const cwd = await mkdtemp(join(tmpdir(), "glinto-"));
	onTestFinished(() => rm(cwd, { recursive: true, force: true }));
	await mkdir(join(cwd, "node_modules"));
	await symlink(process.cwd(), join(cwd, "node_modules/glinto"), "junction");
	const run = (...args: string[]) =>
		promisify(execFile)(process.execPath, [resolve("dist/cli.js"), ...args], {
			cwd,
		});
	await run("init", "-y");
	const file = join(cwd, "glinto.config.ts");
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

test("requires local auth, replays interactions, protects previous PNGs and logs out", async ({
	onTestFinished,
}) => {
	const cwd = await mkdtemp(join(tmpdir(), "glinto-auth-"));
	onTestFinished(() => rm(cwd, { recursive: true, force: true }));
	const node = (...args: string[]) =>
		promisify(execFile)(process.execPath, args, { cwd });
	const run = (...args: string[]) => node(resolve("dist/cli.js"), ...args);
	let expired = false;
	const server = createServer((req, res) => {
		if (req.url === "/login") return res.end("Login");
		if (expired || req.headers.cookie !== "demo=ok")
			return res.writeHead(302, { Location: "/login" }).end();
		res.setHeader("Content-Type", "text/html");
		res.end(
			"<button onclick=\"document.querySelector('dialog').showModal()\">Invite</button><dialog><input></dialog>",
		);
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	onTestFinished(() => {
		server.close();
	});
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("Missing port");
	const base = `http://127.0.0.1:${addr.port}`;
	await writeFile(
		join(cwd, "glinto.config.ts"),
		`export default {baseUrl:"${base}",signedInSelector:"button",shots:[{name:"invite",path:"/",auth:true,actions:[{click:"button"},{waitFor:"dialog"},{fill:"input",value:"demo"}],beforeCapture:async page=>{if(await page.locator("input").inputValue()!=="demo")throw Error("missing value")},selector:"dialog"}]}`,
	);
	await expect(run("capture")).rejects.toMatchObject({
		stderr: expect.stringContaining("Session required"),
	});
	await node(
		"--input-type=module",
		"-e",
		`import {saveSession,loadSession} from "${resolve("dist/auth.js")}";await saveSession("${base}",{cookies:[{name:"demo",value:"ok",domain:"127.0.0.1",path:"/",expires:-1,httpOnly:true,secure:false,sameSite:"Lax"}],origins:[]});if(await loadSession("https://example.org"))throw Error("wrong origin")`,
	);
	expect((await run("capture")).stdout).toContain("new invite");
	const image = join(cwd, "screenshots/invite.png");
	const original = await readFile(image);
	expired = true;
	await expect(run("capture")).rejects.toMatchObject({
		stderr: expect.stringContaining("Redirected to login"),
	});
	expect((await readFile(image)).equals(original)).toBe(true);
	await run("logout");
	await expect(
		stat(join(cwd, ".glinto/auth/session.json")),
	).rejects.toMatchObject({ code: "ENOENT" });
}, 90000);
