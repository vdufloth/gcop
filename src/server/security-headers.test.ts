import { describe, expect, it } from "vitest";
import {
	contentSecurityPolicy,
	isHttpsUrl,
	newCspNonce,
	withSecurityHeaders,
} from "./security-headers.ts";

const NONCE = "bm9uY2UtZGUtdGVzdGU=";

function page(headers: Record<string, string> = {}): Response {
	return new Response("<!doctype html>", {
		status: 200,
		headers: { "content-type": "text/html; charset=utf-8", ...headers },
	});
}

describe("withSecurityHeaders", () => {
	it("sends the fixed headers on every answer", () => {
		const json = withSecurityHeaders(
			new Response("{}", { headers: { "content-type": "application/json" } }),
			{ nonce: NONCE, strictTransport: false },
		);
		expect(json.headers.get("x-content-type-options")).toBe("nosniff");
		expect(json.headers.get("referrer-policy")).toBe("same-origin");
		expect(json.headers.get("x-frame-options")).toBe("DENY");
		expect(json.headers.get("permissions-policy")).toBe(
			"camera=(), microphone=(), geolocation=()",
		);
		expect(json.headers.get("cross-origin-opener-policy")).toBe("same-origin");
	});

	it("puts the CSP with this request's nonce on pages only", () => {
		const html = withSecurityHeaders(page(), { nonce: NONCE, strictTransport: false });
		expect(html.headers.get("content-security-policy")).toContain(
			`script-src 'self' 'nonce-${NONCE}'`,
		);
		const script = withSecurityHeaders(
			new Response("", { headers: { "content-type": "text/javascript" } }),
			{ nonce: NONCE, strictTransport: false },
		);
		expect(script.headers.get("content-security-policy")).toBeNull();
	});

	it("sends no CSP without a nonce (development)", () => {
		const html = withSecurityHeaders(page(), { nonce: null, strictTransport: false });
		expect(html.headers.get("content-security-policy")).toBeNull();
		expect(html.headers.get("x-frame-options")).toBe("DENY");
	});

	it("sends HSTS only when the app is served over https", () => {
		const plain = withSecurityHeaders(page(), { nonce: NONCE, strictTransport: false });
		const secure = withSecurityHeaders(page(), { nonce: NONCE, strictTransport: true });
		expect(plain.headers.get("strict-transport-security")).toBeNull();
		expect(secure.headers.get("strict-transport-security")).toBe("max-age=31536000");
	});

	it("keeps a header the answer already set (the logo's sandbox CSP)", () => {
		const logo = withSecurityHeaders(
			new Response("", {
				headers: {
					"content-type": "text/html",
					"content-security-policy": "default-src 'none'; sandbox",
				},
			}),
			{ nonce: NONCE, strictTransport: false },
		);
		expect(logo.headers.get("content-security-policy")).toBe(
			"default-src 'none'; sandbox",
		);
	});

	it("keeps status and body", async () => {
		const answer = withSecurityHeaders(
			new Response("não encontrado", { status: 404, statusText: "Not Found" }),
			{ nonce: NONCE, strictTransport: false },
		);
		expect(answer.status).toBe(404);
		expect(answer.statusText).toBe("Not Found");
		expect(await answer.text()).toBe("não encontrado");
	});
});

describe("contentSecurityPolicy", () => {
	it("never lets inline script or eval run, and nobody frame the app", () => {
		const policy = contentSecurityPolicy(NONCE);
		const scripts = policy.split("; ").find((part) => part.startsWith("script-src"));
		expect(scripts).toBe(`script-src 'self' 'nonce-${NONCE}'`);
		expect(policy).not.toContain("unsafe-eval");
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).toContain("object-src 'none'");
		expect(policy).toContain("base-uri 'none'");
	});

	it("allows the theme's data-URI flowers and the app's own fonts", () => {
		const policy = contentSecurityPolicy(NONCE);
		expect(policy).toContain("img-src 'self' data:");
		expect(policy).toContain("font-src 'self'");
	});
});

describe("newCspNonce", () => {
	it("is 128 random bits in base64, new each time", () => {
		const first = newCspNonce();
		expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/);
		expect(newCspNonce()).not.toBe(first);
	});
});

describe("isHttpsUrl", () => {
	it("is true only for an https address", () => {
		expect(isHttpsUrl("https://gcop.example.test")).toBe(true);
		expect(isHttpsUrl("http://127.0.0.1:3000")).toBe(false);
		expect(isHttpsUrl(undefined)).toBe(false);
		expect(isHttpsUrl("not a url")).toBe(false);
	});
});
