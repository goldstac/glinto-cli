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
		const ambientSigma = Math.min(shadow === "large" ? 26 : 16, padding / 3);
		const keySigma = Math.min(shadow === "large" ? 12 : 8, padding / 4);
		const shadows = [
			{
				sigma: ambientSigma,
				offset: ambientSigma * 0.5,
				opacity: shadow === "large" ? 0.24 : 0.16,
			},
			{
				sigma: keySigma,
				offset: keySigma * 0.8,
				opacity: shadow === "large" ? 0.42 : 0.3,
			},
		];
		for (const { sigma, offset, opacity } of shadows) {
			const mask = svg(
				W,
				H,
				`<rect x="${padding}" y="${padding + offset}" ${rect} fill="#070820" opacity="${opacity}"/>`,
			);
			layers.push({
				input: await sharp(mask).blur(sigma).png().toBuffer(),
			});
		}
	}
	const windowLayers: OverlayOptions[] = [{ input, top: bar, left: 0 }];
	if (bar) {
		const light = frame !== "dark";
		const dots = ["#ff5f57", "#febc2e", "#28c840"]
			.map(
				(color, i) =>
					`<circle cx="${20 + 18 * i}" cy="${bar / 2}" r="5.5" fill="${color}"/>`,
			)
			.join("");
		windowLayers.push({
			input: svg(
				w,
				bar,
				`<rect width="100%" height="100%" fill="${light ? "#f5f5f7" : "#25262b"}"/><rect y="${bar - 1}" width="100%" height="1" fill="${light ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.08)"}"/><g transform="scale(${Math.min(1, w / 80)} 1)">${dots}</g>`,
			),
			top: 0,
			left: 0,
		});
	}
	if (r || w > 1)
		windowLayers.push({
			input: svg(
				w,
				h,
				`<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${Math.max(0, r - 0.5)}" fill="none" stroke="${frame === "dark" ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)"}" stroke-width="1"/>`,
			),
		});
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
						`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${gradients[background as keyof typeof gradients].map((color, i) => `<stop offset="${i * 50}%" stop-color="${color}"/>`).join("")}</linearGradient><radialGradient id="glow" cx="16%" cy="0%" r="92%"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.38"/><stop offset="58%" stop-color="#ffffff" stop-opacity="0"/></radialGradient><radialGradient id="vignette" cx="100%" cy="100%" r="85%"><stop offset="0%" stop-color="#05060f" stop-opacity="0.26"/><stop offset="62%" stop-color="#05060f" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#vignette)"/><rect width="100%" height="100%" fill="url(#glow)"/>`,
					),
				);
	return canvas.composite(layers).png().toBuffer();
}
