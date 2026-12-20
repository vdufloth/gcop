/**
 * Colour arithmetic for the contrast tests: CSS `oklch()` and `#rrggbb` to
 * sRGB, WCAG relative luminance and contrast ratio, and alpha compositing.
 * Formulas from CSS Color 4 (OKLab ↔ linear sRGB) and WCAG 2.2 (relative
 * luminance). Colours outside the sRGB gamut are clipped per channel, which
 * at the chromas the themes use changes nothing measurable.
 */

/** Linear-light sRGB, each channel from 0 to 1. */
export interface LinearRgb {
	r: number;
	g: number;
	b: number;
}

function clip(value: number): number {
	return Math.min(1, Math.max(0, value));
}

/** OKLCH (lightness 0–1, chroma, hue in degrees) to linear sRGB. */
export function oklchToLinear(l: number, c: number, h: number): LinearRgb {
	const radians = (h * Math.PI) / 180;
	const a = c * Math.cos(radians);
	const b = c * Math.sin(radians);
	const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return {
		r: clip(4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1),
		g: clip(-1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1),
		b: clip(-0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1),
	};
}

function toLinear(channel: number): number {
	return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function toGamma(channel: number): number {
	return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

/**
 * A CSS colour as linear sRGB: `oklch(L C H)` (L as 0–1 or a percentage) or
 * `#rrggbb`. Throws on anything else, so a token the test cannot read fails
 * the test instead of passing it.
 *
 * Example: `parseColor("oklch(1 0 0)")` → `{ r: 1, g: 1, b: 1 }`.
 */
export function parseColor(css: string): LinearRgb {
	const text = css.trim();
	const oklch = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(text);
	if (oklch) {
		const lightness = Number(oklch[1]) / (oklch[2] === "%" ? 100 : 1);
		return oklchToLinear(lightness, Number(oklch[3]), Number(oklch[4]));
	}
	const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
	if (hex) {
		const [r, g, b] = [hex[1], hex[2], hex[3]].map((part) =>
			toLinear(Number.parseInt(part as string, 16) / 255),
		) as [number, number, number];
		return { r, g, b };
	}
	throw new Error(`colour not understood: ${css}`);
}

/** A point in OKLab (lightness 0–1, a, b): where perceived distance is plain distance. */
export interface Oklab {
	l: number;
	a: number;
	b: number;
}

/**
 * A CSS `oklch(L C H)` as OKLab; throws on anything else.
 *
 * Example: `oklabOf("oklch(0.9 0 0)")` → `{ l: 0.9, a: 0, b: 0 }`.
 */
export function oklabOf(css: string): Oklab {
	const oklch = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(css.trim());
	if (!oklch) throw new Error(`not an oklch() colour: ${css}`);
	const [lightness, chroma, hue] = [oklch[1], oklch[2], oklch[3]].map(Number) as [
		number,
		number,
		number,
	];
	const radians = (hue * Math.PI) / 180;
	return { l: lightness, a: chroma * Math.cos(radians), b: chroma * Math.sin(radians) };
}

/**
 * How far apart two colours look (ΔE in OKLab, where about 0.02 is a
 * difference people notice side by side).
 */
export function oklabDistance(first: Oklab, second: Oklab): number {
	return Math.hypot(first.l - second.l, first.a - second.a, first.b - second.b);
}

/** WCAG relative luminance. */
export function luminance({ r, g, b }: LinearRgb): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG contrast ratio between two colours, from 1 to 21.
 *
 * Example: `contrast(parseColor("#000000"), parseColor("#ffffff"))` → `21`.
 */
export function contrast(first: LinearRgb, second: LinearRgb): number {
	const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x) as [
		number,
		number,
	];
	return (light + 0.05) / (dark + 0.05);
}

/** `top` at `alpha` over `bottom`, mixed as a browser does (in gamma-encoded sRGB). */
export function over(top: LinearRgb, alpha: number, bottom: LinearRgb): LinearRgb {
	const mix = (upper: number, lower: number) =>
		toLinear(alpha * toGamma(upper) + (1 - alpha) * toGamma(lower));
	return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

/** A linear colour as `#rrggbb` (for `theme-color` and reports). */
export function toHex({ r, g, b }: LinearRgb): string {
	return `#${[r, g, b]
		.map((channel) =>
			Math.round(toGamma(channel) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}
