/*
 * Security headers sent by the app itself (there is no proxy of ours to add
 * them). Applied by the server entry, `src/server.ts`, to every answer that
 * goes through it (pages, server functions, `/api`, and its own refusals),
 * after the privacy headers (`privacy-headers.ts`). Static files (`/assets/*`,
 * `/sw.js`, `/offline.html` and `/offline.js`, the manifest, the icons) are
 * served by Nitro before the entry and get none of them; none holds data, and
 * `offline.html` has no inline script, so a CSP added there later would not
 * break it.
 *
 * - on every answer of the entry: `X-Content-Type-Options: nosniff`, `Referrer-Policy:
 *   same-origin` (`no-referrer` would make the browser send `Origin: null`
 *   on the app's own POSTs, which the same-origin checks refuse),
 *   `X-Frame-Options: DENY`, `Permissions-Policy` without camera, microphone
 *   and geolocation, `Cross-Origin-Opener-Policy: same-origin`, and
 *   `Strict-Transport-Security` when the app's address (`BETTER_AUTH_URL`) is
 *   https;
 * - on pages (HTML), in production builds: the Content-Security-Policy below,
 *   with a nonce made for that request. The router puts the same nonce on
 *   every script it writes (its own, the app's head scripts, React's), through
 *   the request context (`src/server.ts`) and `ssr.nonce` (`src/router.tsx`).
 *   Inline script without the nonce does not run. Not in development: Vite's
 *   dev client writes inline scripts of its own.
 *
 * A header the answer already has is kept: the logo route sends its own
 * sandbox CSP (`public-logo-response.ts`). Answers that are not pages (server
 * functions, API) get no CSP.
 */

/**
 * Scripts: only the app's files and inline scripts with this request's nonce
 * (no 'unsafe-inline', no 'unsafe-eval'). Styles allow inline: React writes
 * `style` attributes (Radix positions menus with them) and sonner adds a
 * `<style>`. Images: the app, logos included, and `data:` (the theme's
 * flowers are SVG data URIs in CSS). Fonts are the app's own files.
 */
export function contentSecurityPolicy(nonce: string): string {
	return [
		"default-src 'self'",
		`script-src 'self' 'nonce-${nonce}'`,
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data:",
		"font-src 'self'",
		"connect-src 'self'",
		"worker-src 'self'",
		"manifest-src 'self'",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	].join("; ");
}

/** 128 random bits, base64: a new one for every page. */
const NONCE_BYTES = 16;

/**
 * A fresh CSP nonce.
 *
 * Example: `newCspNonce()` → `"q1Xk0wq9c3m7pNn4V0bq0A=="`.
 */
export function newCspNonce(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
	return btoa(String.fromCharCode(...bytes));
}

/**
 * Whether the app's public address is https (HSTS goes only there: over
 * plain http the browser ignores it, and a local http setup must stay usable).
 *
 * Example: `isHttpsUrl(process.env.BETTER_AUTH_URL)`.
 */
export function isHttpsUrl(url: string | undefined): boolean {
	if (url === undefined) return false;
	try {
		return new URL(url).protocol === "https:";
	} catch {
		return false;
	}
}

export interface SecurityHeaderOptions {
	/** This request's nonce; null: no CSP (development). */
	nonce: string | null;
	/** Send `Strict-Transport-Security` (the app is served over https). */
	strictTransport: boolean;
}

const ONE_YEAR_SECONDS = 31_536_000;

const ALWAYS: ReadonlyArray<readonly [string, string]> = [
	["X-Content-Type-Options", "nosniff"],
	["Referrer-Policy", "same-origin"],
	["X-Frame-Options", "DENY"],
	["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
	["Cross-Origin-Opener-Policy", "same-origin"],
];

/** The headers this answer should get, before keeping those it already has. */
export function securityHeadersFor(
	response: Response,
	options: SecurityHeaderOptions,
): Array<readonly [string, string]> {
	const wanted = [...ALWAYS];
	if (options.strictTransport) {
		wanted.push(["Strict-Transport-Security", `max-age=${ONE_YEAR_SECONDS}`]);
	}
	const isPage = (response.headers.get("content-type") ?? "").includes("text/html");
	if (isPage && options.nonce !== null) {
		wanted.push(["Content-Security-Policy", contentSecurityPolicy(options.nonce)]);
	}
	return wanted;
}

/**
 * The answer with the security headers added (a header it already has stays).
 *
 * Example: `withSecurityHeaders(response, { nonce, strictTransport: true })`.
 */
export function withSecurityHeaders(
	response: Response,
	options: SecurityHeaderOptions,
): Response {
	const headers = new Headers(response.headers);
	for (const [name, value] of securityHeadersFor(response, options)) {
		if (!headers.has(name)) headers.set(name, value);
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}
