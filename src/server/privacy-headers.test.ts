import { describe, expect, it } from "vitest";
import { withPrivacyHeaders } from "./privacy-headers.ts";

const ORIGIN = "http://127.0.0.1:3000";

function answer(
	path: string,
	headers: Record<string, string>,
	init: { status?: number; method?: string } = {},
): Response {
	const request = new Request(`${ORIGIN}${path}`, { method: init.method ?? "GET" });
	const response = new Response("corpo", { status: init.status ?? 200, headers });
	return withPrivacyHeaders(request, response);
}

describe("withPrivacyHeaders", () => {
	it("keeps pages out of every cache", () => {
		const page = answer("/exemplo/pacientes", {
			"content-type": "text/html; charset=utf-8",
		});
		expect(page.headers.get("cache-control")).toBe("no-store");
	});

	it("keeps server functions and API answers out of every cache", () => {
		const fn = answer("/_serverFn/abc", {
			"content-type": "application/json",
			"cache-control": "max-age=60",
		});
		expect(fn.headers.get("cache-control")).toBe("no-store");
		const session = answer("/api/auth/get-session", {
			"content-type": "application/json",
		});
		expect(session.headers.get("cache-control")).toBe("no-store");
	});

	it("leaves the public logo's own caching alone, and nothing else under /api", () => {
		const logo = answer(`/api/logos/${"a".repeat(64)}`, {
			"content-type": "image/png",
			"cache-control": "public, max-age=31536000, immutable",
		});
		expect(logo.headers.get("cache-control")).toBe(
			"public, max-age=31536000, immutable",
		);
		for (const path of ["/api/logos/a/b", "/api/clinics/exemplo/logo", "/api/logos"]) {
			const other = answer(path, { "cache-control": "public, max-age=60" });
			expect(other.headers.get("cache-control"), path).toBe("no-store");
		}
	});

	it("leaves static files alone", () => {
		const script = answer("/assets/index-abc.js", {
			"content-type": "text/javascript",
			"cache-control": "public, max-age=31536000, immutable",
		});
		expect(script.headers.get("cache-control")).toBe(
			"public, max-age=31536000, immutable",
		);
	});

	it("empties the browser's HTTP cache when signing out succeeds", () => {
		const out = answer(
			"/api/auth/sign-out",
			{ "content-type": "application/json" },
			{ method: "POST" },
		);
		expect(out.headers.get("clear-site-data")).toBe('"cache"');
		const refused = answer(
			"/api/auth/sign-out",
			{ "content-type": "application/json" },
			{ method: "POST", status: 403 },
		);
		expect(refused.headers.get("clear-site-data")).toBeNull();
	});

	it("keeps the status and the body", async () => {
		const page = answer("/login", { "content-type": "text/html" }, { status: 404 });
		expect(page.status).toBe(404);
		expect(await page.text()).toBe("corpo");
	});
});
