#!/usr/bin/env node
import { confirm, isCancel, text } from "@clack/prompts";
import { Command } from "commander";
import { login, logout } from "./auth.js";
import { capture } from "./capture.js";
import { init, readConfig } from "./config.js";
import { diff } from "./diff.js";
import { record } from "./record.js";
import { watchProject } from "./watch.js";

const cli = new Command()
	.name("kadro")
	.description("Keep product screenshots in sync with your code");
cli
	.command("init")
	.description("Create kadro.config.ts")
	.option("-y, --yes", "Use defaults")
	.action(async ({ yes }) => {
		async function ask(message: string, value: string) {
			if (yes) return value;
			if (!process.stdin.isTTY)
				throw new Error("Use --yes to accept defaults without a terminal.");
			const answer = await text({ message, initialValue: value });
			if (isCancel(answer)) throw new Error("Cancelled");
			return answer;
		}
		const baseUrl = await ask("App URL", "http://localhost:3000");
		const output = await ask("Output directory", "./screenshots");
		const path = await ask("First page", "/");
		await init({ baseUrl, output, shots: [{ name: "home", path }] });
		console.log(
			"Created kadro.config.ts. Start your app and run kadro capture.",
		);
	});
cli
	.command("capture")
	.description("Save configured screenshots as PNGs")
	.option("--only <name>", "Capture one shot")
	.option("--auto", "Capture visible data-kadro components on selected pages")
	.action(async ({ only, auto }) => {
		const results = await capture(await readConfig(), only, auto);
		for (const result of results) {
			if (result.error) {
				console.error("failed", result.name, result.error);
				process.exitCode = 1;
			} else console.log(result.status, result.name);
		}
		console.log(
			["new", "changed", "unchanged", "failed"]
				.map(
					(status) =>
						`${results.filter((r) => r.status === status).length} ${status}`,
				)
				.join(", "),
		);
	});
cli
	.command("login")
	.description("Sign in using a visible Chromium window")
	.action(async () => {
		if (!process.stdin.isTTY)
			throw Error("Login needs an interactive terminal.");
		await login(
			await readConfig(),
			async () =>
				(await confirm({
					message:
						"After signing in and returning to your app, save this session?",
					initialValue: false,
				})) === true,
		);
		console.log("Saved a local session in .kadro.");
	});
cli
	.command("logout")
	.description("Remove the saved local session")
	.action(async () => {
		await logout();
		console.log("Local session cleared.");
	});
cli
	.command("watch")
	.description("Capture now and after source changes")
	.option("--only <name>", "Watch one shot")
	.option("--auto", "Watch discovered components")
	.action(({ only, auto }) => watchProject(only, auto));
cli
	.command("diff")
	.description("Compare new captures with saved PNGs")
	.option("--only <name>", "Compare one configured shot")
	.option("--auto", "Compare discovered components")
	.action(async ({ only, auto }) => {
		process.exitCode = await diff(await readConfig(), only, auto);
	});
cli
	.command("record [name]")
	.description("Record browser actions into a reusable shot")
	.option("--path <path>", "Starting route", "/")
	.option("--include-values", "Save demo input text in plain text")
	.action(async (name = "recording", { path, includeValues }) => {
		if (!process.stdin.isTTY)
			throw Error("Recording requires an interactive terminal.");
		const file = await record(
			await readConfig(),
			name,
			path,
			Boolean(includeValues),
			async () =>
				(await confirm({
					message: "Interact with the browser, then save the recording?",
					initialValue: true,
				})) === true,
		);
		console.log(
			"Review",
			file,
			"and copy the shot into kadro.config.ts. Replace any REPLACE_ME values.",
		);
	});
cli.parseAsync().catch((error) => {
	console.error(
		error.code === "EEXIST"
			? "Path already exists. No files overwritten."
			: error.message,
	);
	process.exitCode = 1;
});
