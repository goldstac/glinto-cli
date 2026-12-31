import sharp from "sharp";
import { expect, test } from "vitest";
import { schema } from "../src/index.js";
import { decorate } from "../src/style.js";

const source = await sharp({
	create: { width: 120, height: 50, channels: 3, background: "#ff0000" },
})
	.png()
	.toBuffer();
test("transparent rounded window preserves content and adds a dark toolbar", async () => {
	const { data, info } = await sharp(
		await decorate(source, {
			padding: 10,
			frame: "dark",
			background: "transparent",
			shadow: "none",
		}),
	)
		.raw()
		.toBuffer({ resolveWithObject: true });
	expect([info.width, info.height]).toEqual([140, 110]);
	const pixel = (x: number, y: number) =>
		Array.from(data.subarray((140 * y + x) * 4, (140 * y + x + 1) * 4));
	expect(pixel(10, 10)[3]).toBe(0);
	expect(pixel(100, 30)).toEqual([37, 38, 43, 255]);
	expect(pixel(70, 60)).toEqual([255, 0, 0, 255]);
});
test("solid color with no frame", async () => {
	const image = await decorate(source, {
		frame: "none",
		background: "#112233",
		padding: 4,
		shadow: "none",
		radius: 0,
	});
	expect((await sharp(image).metadata()).height).toBe(58);
	expect([...(await sharp(image).raw().toBuffer()).subarray(0, 3)]).toEqual([
		17, 34, 51,
	]);
});
test("gradient backgrounds have a highlighted top-left and soft shadow", async () => {
	const gradient = await sharp(
		await decorate(source, {
			frame: "none",
			background: "aurora",
			padding: 12,
			radius: 0,
			shadow: "soft",
		}),
	)
		.raw()
		.toBuffer({ resolveWithObject: true });
	const luminance = (x: number, y: number) => {
		const i = (gradient.info.width * y + x) * 4;
		return gradient.data[i] + gradient.data[i + 1] + gradient.data[i + 2];
	};
	expect(luminance(0, 0)).toBeGreaterThan(
		luminance(gradient.info.width - 1, gradient.info.height - 1),
	);
	const shadow = await sharp(
		await decorate(source, {
			frame: "none",
			background: "transparent",
			padding: 30,
			radius: 0,
			shadow: "large",
		}),
	)
		.raw()
		.toBuffer({ resolveWithObject: true });
	const alpha = (x: number, y: number) =>
		shadow.data[(shadow.info.width * y + x) * 4 + 3];
	expect(alpha(60, 84)).toBeGreaterThan(0);
	expect(alpha(60, 84)).toBeGreaterThan(alpha(60, 96));
});
test("browser frame draws a chrome bar and new palettes render", async () => {
	const browser = await sharp(
		await decorate(source, {
			frame: "browser",
			background: "paper",
			padding: 10,
			radius: 8,
			shadow: "none",
		}),
	)
		.raw()
		.toBuffer({ resolveWithObject: true });
	expect(browser.info.height).toBe(50 + 44 + 20);
	const i = (browser.info.width * 14 + 110) * 4;
	expect(Array.from(browser.data.subarray(i, i + 4))).toEqual([
		238, 241, 245, 255,
	]);
	const ocean = await sharp(
		await decorate(source, {
			frame: "none",
			background: "ocean",
			padding: 4,
			radius: 0,
			shadow: "none",
		}),
	)
		.raw()
		.toBuffer();
	expect(ocean[2]).toBeGreaterThan(ocean[0]);
	expect(
		schema.safeParse({
			baseUrl: "http://localhost",
			style: { frame: "browser", background: "ocean" },
			shots: [{ name: "a", path: "/" }],
		}).success,
	).toBe(true);
});
test("invalid style values are rejected", () => {
	expect(
		schema.safeParse({
			baseUrl: "http://localhost",
			style: { padding: -1, background: "bad" },
			shots: [{ name: "a", path: "/" }],
		}).success,
	).toBe(false);
});
