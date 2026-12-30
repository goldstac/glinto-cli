import sharp, { type OverlayOptions } from "sharp";
import type { Style } from "./index.js";

const gradients = {
	aurora: ["#90f4dc", "#82a5ff", "#ae76ea"],
	sunset: ["#ffd78e", "#ff8265", "#bd4074"],
	midnight: ["#334675", "#212440", "#100f20"],
};
function svg(w: number, h: number, body: string) {
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`,
	);
}

export async function decorate(
	input: Buffer,
	{
		frame = "macos",
		background = "aurora",
		padding = 64,
		radius = 16,
		shadow = "soft",
	}: Style,
) {
	const { width: w, height } = await sharp(input).metadata();
	const bar = frame === "none" ? 0 : 40;
	const h = height + bar;
	const W = w + 2 * padding,
		H = h + 2 * padding;
	const r = Math.min(w / 2, h / 2, radius);
	const rect = `width="${w}" height="${h}" rx="${r}"`;
	const layers: OverlayOptions[] = [];
	if (shadow !== "none" && padding) {
		const sigma = Math.min(shadow === "large" ? 28 : 14, padding / 3);
		const mask = svg(
			W,
			H,
			`<rect x="${padding}" y="${padding + sigma * 0.65}" ${rect} fill="#070820" opacity="${shadow === "large" ? 0.48 : 0.32}"/>`,
		);
		layers.push({ input: await sharp(mask).blur(sigma).png().toBuffer() });
	}
	const windowLayers: OverlayOptions[] = [{ input, top: bar, left: 0 }];
	if (bar) {
		const dots = ["#ff6059", "#ffbd44", "#28c840"]
			.map(
				(color, i) =>
					`<circle cx="${20 + 18 * i}" cy="20" r="5.5" fill="${color}"/>`,
			)
			.join("");
		windowLayers.push({
			input: svg(
				w,
				bar,
				`<rect width="100%" height="100%" fill="${frame === "dark" ? "#25262b" : "#f5f5f7"}"/><g transform="scale(${Math.min(1, w / 80)} 1)">${dots}</g>`,
			),
			top: 0,
			left: 0,
		});
	}
	if (r)
		windowLayers.push({
			input: svg(w, h, `<rect ${rect}/>`),
			blend: "dest-in",
		});
	const card = await sharp({
		create: { width: w, height: h, channels: 4, background: "transparent" },
	})
		.composite(windowLayers)
		.png()
		.toBuffer();
	layers.push({ input: card, top: padding, left: padding });
	const canvas =
		background === "transparent" || background.startsWith("#")
			? sharp({ create: { width: W, height: H, channels: 4, background } })
			: sharp(
					svg(
						W,
						H,
						`<linearGradient id="g" x2="100%" y2="100%">${gradients[background as keyof typeof gradients].map((color, i) => `<stop offset="${i * 50}%" stop-color="${color}"/>`).join("")}</linearGradient><rect width="100%" height="100%" fill="url(#g)"/>`,
					),
				);
	return canvas.composite(layers).png().toBuffer();
}
