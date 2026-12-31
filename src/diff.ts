import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pixelmatch from "pixelmatch";
import sharp from "sharp";
import { capture } from "./capture.js";
import type { validate } from "./config.js";

export async function compare(previous: Buffer, current: Buffer) {
	const decode = (png: Buffer) =>
		sharp(png)
			.toColourspace("srgb")
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
	const [a, b] = await Promise.all([decode(previous), decode(current)]);
	const width = Math.max(a.info.width, b.info.width),
		height = Math.max(a.info.height, b.info.height);
	const pad = (img: typeof a) => {
		const data = Buffer.alloc(width * height * 4);
		for (let y = 0; y < img.info.height; y++)
			img.data.copy(
				data,
				y * width * 4,
				y * img.info.width * 4,
				(y + 1) * img.info.width * 4,
			);
		return data;
	};
	const output = Buffer.alloc(width * height * 4);
	const pixels = pixelmatch(pad(a), pad(b), output, width, height, {
		threshold: 0,
		includeAA: true,
	});
	const resized =
		a.info.width !== b.info.width || a.info.height !== b.info.height;
	if (!pixels && !resized) return;
	return {
		percent: ((100 * pixels) / (width * height)).toFixed(2),
		resized,
		image: sharp(output, { raw: { width, height, channels: 4 } }).png(),
	};
}

export async function diff(
	config: ReturnType<typeof validate>,
	only?: string,
	auto = false,
) {
	const temp = await mkdtemp(join(tmpdir(), "kadro-diff-"));
	let code = 0;
	try {
		const results = await capture({ ...config, output: temp }, only, auto);
		for (const { name, error } of results) {
			if (error) {
				console.error("failed", name, error);
				code = 1;
				continue;
			}
			const file = `${name}.png`;
			const target = join(".kadro", "diffs", file);
			const baseline = join(config.output, file);
			if (resolve(target) === resolve(baseline))
				throw Error("Use a baseline directory outside .kadro/diffs");
			const previous = await readFile(baseline).catch((e) => {
				if (e.code !== "ENOENT") throw e;
			});
			if (!previous) {
				console.error("Missing baseline", baseline);
				code = 1;
				continue;
			}
			const change = await compare(previous, await readFile(join(temp, file)));
			if (!change) {
				await rm(target, { force: true });
				console.log("unchanged", name);
				continue;
			}
			await mkdir(".kadro/diffs", { recursive: true });
			await change.image.toFile(target);
			console.log(
				name,
				`${change.percent}% changed`,
				change.resized ? "resized" : "",
				"→",
				target,
			);
			if (!code) code = 2;
		}
		return code;
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
}
