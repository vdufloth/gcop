import type {
	APIRequestContext,
	APIResponse,
	BrowserContext,
	Page,
	Response,
} from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { brandClinic, DEFAULT_THEME } from "../support/theme-clinics.ts";

/*
 * What the app sends for its own protection (server/security-headers.ts):
 * the fixed headers and the Content-Security-Policy with a nonce per page, and
 * the per-address limit on the endpoints that answer without a session
 * (server/public-request-limit.ts). Every spec already fails on a console
 * error, so a script or style the CSP blocks anywhere in the suite shows up
 * there; this one proves the headers are present and every inline script
 * carries the page's nonce.
 *
 * A violation the browser does not write to the console (zod's eval probe was
 * one) is caught by listening for `securitypolicyviolation` on full loads.
 *
 * Each test has its own client address (`X-Forwarded-For`, fixtures.ts), so
 * spending one address's limit here touches no other test. That the limit
 * counts only the configured header (`cf-connecting-ip` in production) is
 * proven by the CI's container smoke: this suite's server reads
 * `X-Forwarded-For`.
 */

type ViolationWindow = Window & { __cspViolations?: string[] };

/** Records every CSP violation of the context's pages, from before any script runs. */
async function recordViolations(context: BrowserContext): Promise<void> {
	await context.addInitScript(() => {
		const recorded: string[] = [];
		(window as ViolationWindow).__cspViolations = recorded;
		document.addEventListener("securitypolicyviolation", (event) => {
			recorded.push(
				`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`,
			);
		});
	});
}

async function violationsOf(page: Page): Promise<string[]> {
	return page.evaluate(() => (window as ViolationWindow).__cspViolations ?? []);
}

/** The limit of `PUBLIC_REQUEST_LIMIT`, written here on its own. */
const PUBLIC_LIMIT_PER_MINUTE = 60;

/** A token in the right format that no logo has. */
const UNKNOWN_LOGO_TOKEN = "0".repeat(64);

function nonceOf(policy: string | undefined): string {
	const nonce = /script-src 'self' 'nonce-([A-Za-z0-9+/=]+)'/.exec(policy ?? "")?.[1];
	if (!nonce) throw new Error(`no script nonce in the CSP: ${policy}`);
	return nonce;
}

async function expectSecurityHeaders(
	response: APIResponse | Response | null,
): Promise<void> {
	if (!response) throw new Error("the page gave no response");
	const headers = response.headers();
	expect(headers["x-content-type-options"]).toBe("nosniff");
	expect(headers["referrer-policy"]).toBe("same-origin");
	expect(headers["x-frame-options"]).toBe("DENY");
	expect(headers["permissions-policy"]).toBe(
		"camera=(), microphone=(), geolocation=()",
	);
	// The suite runs over plain http: no HSTS.
	expect(headers["strict-transport-security"]).toBeUndefined();
	const policy = headers["content-security-policy"];
	expect(policy).toContain("frame-ancestors 'none'");
	expect(policy).not.toContain("unsafe-eval");
	const nonce = nonceOf(policy);
	const scripts = (await response.text()).match(/<script\b[^>]*>/g) ?? [];
	expect(scripts.length).toBeGreaterThan(0);
	for (const tag of scripts) expect(tag, tag).toContain(`nonce="${nonce}"`);
}

/** Asks `times` times; the statuses that came back. */
async function askRepeatedly(
	request: APIRequestContext,
	path: string,
	times: number,
): Promise<number[]> {
	const statuses: number[] = [];
	for (let i = 0; i < times; i += 1) statuses.push((await request.get(path)).status());
	return statuses;
}

test("pages carry the security headers, and every script the page's nonce @phone", async ({
	page,
}) => {
	const response = await page.goto("/exemplo");
	await expectSecurityHeaders(response);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("full page loads break no rule of the CSP, not even silently", async ({
	page,
	context,
}) => {
	await recordViolations(context);
	for (const path of [`/${CLINIC.slug}`, `/${CLINIC.slug}/atendimentos`]) {
		await page.goto(path);
		await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
		expect(await violationsOf(page), path).toEqual([]);
	}
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Recebimentos" })
		.click();
	await expect(
		page.getByRole("heading", { name: "Recebimentos", level: 1 }),
	).toBeVisible();
	expect(await violationsOf(page)).toEqual([]);
});

test("static files refuse to be read as another type, and keep their own caching", async ({
	request,
}) => {
	const login = await (await request.get("/login")).text();
	const script = /\/assets\/[^"' ]+\.js/.exec(login)?.[0];
	const style = /\/assets\/[^"' ]+\.css/.exec(login)?.[0];
	if (!script || !style) throw new Error("the login names no script or style");
	const FOREVER = "public, max-age=31536000, immutable";
	const caching: [path: string, cacheControl: string | undefined][] = [
		[script, FOREVER],
		[style, FOREVER],
		["/sw.js", "no-cache"],
		["/manifest.webmanifest", "no-cache"],
		["/offline.html", "no-cache"],
		["/offline.js", "no-cache"],
		["/icons/icon.svg", undefined],
	];
	for (const [path, cacheControl] of caching) {
		const response = await request.get(path);
		expect(response.status(), path).toBe(200);
		expect(response.headers()["x-content-type-options"], path).toBe("nosniff");
		expect(response.headers()["cache-control"], path).toBe(cacheControl);
	}
});

test("a new nonce on every page", async ({ request }) => {
	const first = nonceOf(
		(await request.get("/exemplo")).headers()["content-security-policy"],
	);
	const second = nonceOf(
		(await request.get("/exemplo")).headers()["content-security-policy"],
	);
	expect(second).not.toBe(first);
});

test.describe("signed out", () => {
	test.use({ storageState: SIGNED_OUT });

	test("the login carries the same headers", async ({ page }) => {
		const response = await page.goto("/login");
		await expectSecurityHeaders(response);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
	});

	test("over the branding limit, the login asked for inside the app is the neutral one", async ({
		page,
		request,
		expectProblem,
	}) => {
		// The 429 of the branding call is the point of the test.
		expectProblem(/HTTP 429: POST .*\/_serverFn\//);
		const clinic = brandClinic(DEFAULT_THEME);
		await page.goto("/login");
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("GCOP");
		// The rest of this address's quota (the page above spent one).
		await askRepeatedly(request, "/login", PUBLIC_LIMIT_PER_MINUTE - 1);
		// The branding call answers 429 (loginLanding, also a POST, answers 200).
		const refused = page.waitForResponse(
			(response) => response.url().includes("/_serverFn/") && response.status() === 429,
		);
		// A move inside the app (the router's own history), not a page load.
		await page.evaluate((path) => {
			history.pushState(history.state, "", path);
			dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
		}, `/login?redirect=/${clinic.slug}`);
		await refused;
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("GCOP");
		await expect(page.getByText(clinic.name)).toHaveCount(0);
	});

	test("a logo address is answered at most 60 times a minute per address", async ({
		request,
	}) => {
		const path = `/api/logos/${UNKNOWN_LOGO_TOKEN}`;
		const statuses = await askRepeatedly(request, path, PUBLIC_LIMIT_PER_MINUTE);
		expect(new Set(statuses)).toEqual(new Set([404]));
		const refused = await request.get(path);
		expect(refused.status()).toBe(429);
		expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
		// Another address is counted on its own.
		const other = await request.get(path, {
			headers: { "x-forwarded-for": "192.0.2.77" },
		});
		expect(other.status()).toBe(404);
	});

	test("the login's branding is answered at most 60 times a minute per address", async ({
		request,
	}) => {
		const clinic = brandClinic(DEFAULT_THEME);
		const path = `/login?redirect=/${clinic.slug}`;
		const first = await request.get(path);
		expect(await first.text()).toContain(clinic.name);
		const statuses = await askRepeatedly(request, path, PUBLIC_LIMIT_PER_MINUTE - 1);
		expect(new Set(statuses)).toEqual(new Set([200]));
		// Over the limit: 429 and the neutral login, which says nothing about the slug.
		const refused = await request.get(path);
		expect(refused.status()).toBe(429);
		expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
		expect(await refused.text()).not.toContain(clinic.name);
	});
});
