/*
 * The device a session was opened on, in the words of whoever reads the list in
 * "Minha conta". What the browser says of itself (`User-Agent`) is only matched
 * against the names below and never shown: it is text from outside.
 */

export const UNKNOWN_DEVICE = "Aparelho não identificado";

type Named = readonly [pattern: RegExp, name: string];

/** In this order: most browsers also claim to be Chrome, and Chrome to be Safari. */
const BROWSERS: readonly Named[] = [
	[/\bEdg(?:A|iOS)?\//, "Edge"],
	[/\bOP(?:R|T|iOS)\//, "Opera"],
	[/\bSamsungBrowser\//, "Samsung Internet"],
	[/\b(?:Firefox|FxiOS)\//, "Firefox"],
	[/\b(?:Chrome|CriOS)\//, "Chrome"],
	[/\bVersion\/[\d.]+ .*\bSafari\//, "Safari"],
];

const IPAD_AS_MAC = /\bMacintosh\b.*\b(?:CriOS|FxiOS|EdgiOS|OPT|OPiOS)\//;

/** An iPad says it is a Mac; only the browsers made for iOS give it away. */
const SYSTEMS: readonly Named[] = [
	[/\biPhone\b/, "iPhone"],
	[/\biPad\b/, "iPad"],
	[IPAD_AS_MAC, "iPad"],
	[/\bAndroid\b/, "Android"],
	[/\bCrOS\b/, "Chromebook"],
	[/\bWindows\b/, "Windows"],
	[/\bMacintosh\b.*\bVersion\/[\d.]+ .*\bSafari\//, "Mac ou iPad"],
	[/\bMacintosh\b/, "Mac"],
	[/\bLinux\b/, "Linux"],
];

/** Longer than any real one: the rest is not read. */
const MAX_READ = 512;

function nameIn(names: readonly Named[], text: string): string | undefined {
	return names.find(([pattern]) => pattern.test(text))?.[1];
}

/**
 * The browser and the system of a `User-Agent`, in plain words.
 *
 * Example: `describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) … Chrome/140.0.0.0 Safari/537.36")`
 * → `"Chrome no Windows"`; `describeDevice(null)` → `"Aparelho não identificado"`.
 */
export function describeDevice(userAgent: string | null): string {
	const text = (userAgent ?? "").slice(0, MAX_READ);
	const browser = nameIn(BROWSERS, text);
	const system = nameIn(SYSTEMS, text);
	if (browser && system) return `${browser} no ${system}`;
	return browser ?? system ?? UNKNOWN_DEVICE;
}
