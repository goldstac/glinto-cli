import { spawn } from "node:child_process";
import { watch } from "chokidar";

export function watchProject(only?: string, auto = false) {
	let running = false,
		pending = false;
	let timer: NodeJS.Timeout | undefined;
	function capture() {
		if (running) {
			pending = true;
			return;
		}
		running = true;
		const child = spawn(
			process.execPath,
			[
				process.argv[1],
				"capture",
				...(auto ? ["--auto"] : []),
				...(only ? ["--only", only] : []),
			],
			{ stdio: "inherit" },
		);
		child.on("error", console.error);
		child.once("close", () => {
			running = false;
			if (pending) {
				pending = false;
				capture();
			}
		});
	}
	const watcher = watch(".", {
		ignoreInitial: true,
		followSymlinks: false,
		ignored: (path, stats) =>
			/(^|[/\\])(node_modules|dist|coverage|build|\.git|\.kadro|\.next)([/\\]|$)/.test(
				path,
			) ||
			(!!stats?.isFile() &&
				!/\.(?:[cm]?[jt]sx?|html?|css|scss|vue|svelte|mdx?|json)$/i.test(path)),
	});
	watcher.on("ready", () => {
		console.log("Watching project sources. Press Ctrl+C to stop.");
		capture();
	});
	watcher.on("all", () => {
		clearTimeout(timer);
		timer = setTimeout(capture, 400);
	});
	watcher.on("error", console.error);
}
