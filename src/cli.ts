#!/usr/bin/env node
import { isCancel, text } from "@clack/prompts";
import { Command } from "commander";
import { capture } from "./capture.js";
import { init, readConfig } from "./config.js";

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
	.action(async ({ only }) => {
		const results = await capture(await readConfig(), only);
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
cli.parseAsync().catch((error) => {
	console.error(
		error.code === "EEXIST"
			? "Path already exists. No files overwritten."
			: error.message,
	);
	process.exitCode = 1;
});
