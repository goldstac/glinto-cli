import sharp, { type OverlayOptions } from "sharp";
import { type ResolvedStyle, type Style, templates } from "./index.js";

const defaults: ResolvedStyle = {
	frame: "macos",
	background: "aurora",
	padding: 64,
	radius: 16,
	shadow: "soft",
};
function explicit(style?: Style): Partial<ResolvedStyle> {
	if (!style) return {};
	return {
		...(style.frame !== undefined ? { frame: style.frame } : {}),
		...(style.background !== undefined ? { background: style.background } : {}),
		...(style.padding !== undefined ? { padding: style.padding } : {}),
		...(style.radius !== undefined ? { radius: style.radius } : {}),
		...(style.shadow !== undefined ? { shadow: style.shadow } : {}),
	};
}
export function resolveStyle(base?: Style, override?: Style): ResolvedStyle {
	const baseResolved: Partial<ResolvedStyle> = {
		...(base?.template ? templates[base.template] : {}),
		...explicit(base),
	};
	const resolved: Partial<ResolvedStyle> = override
		? {
				...(override.template ? templates[override.template] : baseResolved),
				...explicit(override),
			}
		: baseResolved;
	return { ...defaults, ...resolved };
}

const gradients = {
	aurora: ["#90f4dc", "#82a5ff", "#ae76ea"],
	sunset: ["#ffd78e", "#ff8265", "#bd4074"],
	midnight: ["#334675", "#212440", "#100f20"],
	ocean: ["#0b1f3a", "#1d4ed8", "#38bdf8"],
	ember: ["#2b0b12", "#c2410c", "#fdba74"],
	forest: ["#052e16", "#15803d", "#86efac"],
	dusk: ["#1e1b4b", "#7c3aed", "#f0abfc"],
	paper: ["#ffffff", "#f1f5f9", "#dbe3ef"],
};
function svg(w: number, h: number, body: string) {
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`,
	);
}

export async function decorate(input: Buffer, style: Style) {
	const { frame, background, padding, radius, shadow } = resolveStyle(
		undefined,
		style,
	);
	const { width: w, height } = await sharp(input).metadata();
	const bar = frame === "none" ? 0 : frame === "browser" ? 44 : 40;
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
		const browser = frame === "browser";
		const fill = browser ? "#eef1f5" : light ? "#f5f5f7" : "#25262b";
		const dots = ["#ff5f57", "#febc2e", "#28c840"]
			.map(
				(color, i) =>
					`<circle cx="${20 + 18 * i}" cy="${bar / 2}" r="5.5" fill="${color}"/>`,
			)
			.join("");
		const pillWidth = browser ? Math.max(0, Math.min(360, w - 150)) : 0;
		const pill =
			pillWidth > 40
				? `<rect x="${(w - pillWidth) / 2}" y="10" width="${pillWidth}" height="24" rx="12" fill="#ffffff" stroke="rgba(0,0,0,0.08)"/><g transform="translate(${(w - pillWidth) / 2 + 12} 18)" fill="none" stroke="#6b7280" stroke-width="1.3"><rect x="0.5" y="4.5" width="7" height="6" rx="1.5"/><path d="M2 4.5V3a2 2 0 0 1 4 0v1.5"/></g>${pillWidth >= 120 ? `<text x="${(w - pillWidth) / 2 + 26}" y="22.5" font-family="Arial, sans-serif" font-size="12" fill="#6b7280">localhost</text>` : ""}`
				: "";
		windowLayers.push({
			input: svg(
				w,
				bar,
				`<rect width="100%" height="100%" fill="${fill}"/>${pill}<rect y="${bar - 1}" width="100%" height="1" fill="${browser ? "rgba(0,0,0,0.1)" : light ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.08)"}"/><g transform="scale(${Math.min(1, w / 80)} 1)">${dots}</g>`,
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
						`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${gradients[background as keyof typeof gradients].map((color, i) => `<stop offset="${i * 50}%" stop-color="${color}"/>`).join("")}</linearGradient><radialGradient id="glow" cx="16%" cy="0%" r="92%"><stop offset="0%" stop-color="#ffffff" stop-opacity="${background === "paper" ? "0.5" : "0.38"}"/><stop offset="58%" stop-color="#ffffff" stop-opacity="0"/></radialGradient><radialGradient id="vignette" cx="100%" cy="100%" r="85%"><stop offset="0%" stop-color="#05060f" stop-opacity="${background === "paper" ? "0.1" : "0.26"}"/><stop offset="62%" stop-color="#05060f" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#vignette)"/><rect width="100%" height="100%" fill="url(#glow)"/>`,
					),
				);
	return canvas.composite(layers).png().toBuffer();
}
