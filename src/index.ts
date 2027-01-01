import { z } from "zod";

const dimension = z.number().int().positive().max(16384);
const selector = z.string().trim().min(1);
export const templateNames = [
	"showcase",
	"docs",
	"browser",
	"dark",
	"social",
	"minimal",
] as const;
const style = z.strictObject({
	template: z.enum(templateNames).optional(),
	frame: z.enum(["macos", "dark", "browser", "none"]).optional(),
	background: z
		.union([
			z.enum([
				"aurora",
				"sunset",
				"midnight",
				"ocean",
				"ember",
				"forest",
				"dusk",
				"paper",
				"transparent",
			]),
			z.string().regex(/^#[0-9a-f]{6}$/i),
		])
		.optional(),
	padding: z.number().int().min(0).max(1024).optional(),
	radius: z.number().int().min(0).max(512).optional(),
	shadow: z.enum(["none", "soft", "large"]).optional(),
});
export type Style = z.input<typeof style>;
export type ResolvedStyle = Required<Omit<Style, "template">>;
export const templates = {
	showcase: {
		frame: "macos",
		background: "aurora",
		padding: 64,
		radius: 16,
		shadow: "large",
	},
	docs: {
		frame: "macos",
		background: "paper",
		padding: 32,
		radius: 12,
		shadow: "soft",
	},
	browser: {
		frame: "browser",
		background: "paper",
		padding: 40,
		radius: 14,
		shadow: "soft",
	},
	dark: {
		frame: "dark",
		background: "midnight",
		padding: 48,
		radius: 16,
		shadow: "large",
	},
	social: {
		frame: "macos",
		background: "dusk",
		padding: 72,
		radius: 20,
		shadow: "large",
	},
	minimal: {
		frame: "none",
		background: "transparent",
		padding: 0,
		radius: 0,
		shadow: "none",
	},
} as const satisfies Record<(typeof templateNames)[number], ResolvedStyle>;
const appPath = z
	.string()
	.regex(/^\/(?![/\\])/, "Use a path starting with one slash");
const shot = z
	.strictObject({
		style: z.union([style, z.literal(false)]).optional(),
		name: z
			.string()
			.regex(/^[a-zA-Z0-9_-]+$/)
			.refine(
				(n) => !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(n),
				"Reserved filename",
			),
		path: appPath,
		auth: z.boolean().optional(),
		actions: z
			.array(
				z.union([
					z.strictObject({ click: selector }),
					z.strictObject({ fill: selector, value: z.string() }),
					z.strictObject({ waitFor: selector }),
				]),
			)
			.optional(),
		beforeCapture: z
			.custom<(page: import("playwright").Page) => Promise<void>>(
				(value) => typeof value === "function",
			)
			.optional(),
		selector: selector.optional(),
		waitFor: selector.optional(),
		fullPage: z.boolean().optional(),
		viewport: z
			.strictObject({ width: dimension, height: dimension })
			.optional(),
		colorScheme: z.enum(["light", "dark"]).optional(),
	})
	.refine(
		(s) => !(s.selector && s.fullPage),
		"Choose either selector or fullPage",
	);

export const schema = z
	.strictObject({
		style: style.optional(),
		loginPath: appPath.optional(),
		signedInSelector: selector.optional(),
		baseUrl: z.url({ protocol: /^https?$/ }),
		output: z.string().trim().min(1).default("./screenshots"),
		shots: z.array(shot).min(1),
	})
	.superRefine(({ shots, baseUrl, loginPath }, ctx) => {
		if (
			loginPath &&
			URL.parse(loginPath, baseUrl)?.origin !== URL.parse(baseUrl)?.origin
		)
			ctx.addIssue({
				code: "custom",
				path: ["loginPath"],
				message: "Expected same-origin login path",
			});

		const names = new Set<string>();
		for (const [i, s] of shots.entries()) {
			const key = s.name.toLowerCase();
			if (names.has(key))
				ctx.addIssue({
					code: "custom",
					path: ["shots", i, "name"],
					message: "Duplicate shot name",
				});
			names.add(key);
			const url = URL.parse(s.path, baseUrl);
			if (!url || url.origin !== URL.parse(baseUrl)?.origin)
				ctx.addIssue({
					code: "custom",
					path: ["shots", i, "path"],
					message: "Expected a same-origin path",
				});
		}
	});
export type Config = z.input<typeof schema>;
export function defineConfig(config: Config): Config {
	return config;
}
