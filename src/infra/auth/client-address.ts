import type { BetterAuthOptions } from "better-auth";
import { getIP } from "better-auth/api";

/*
 * Where the client's address comes from. One rule for the auth library's
 * login limit and for the app's own limit on public endpoints
 * (`server/public-request-limit.ts`): both call `clientAddressOf` or hand the
 * library the same `ipAddressOptions`.
 *
 * - set (e.g. `cf-connecting-ip`): only that header counts. Use a header that
 *   the proxy in front of the app always sets and that a client cannot forge
 *   through it. Cloudflare *appends* to `X-Forwarded-For` ("what the client
 *   wrote, the real address"); a list is no address for the library, and an
 *   uncounted request passes the public limit, so behind Cloudflare it must be
 *   `cf-connecting-ip`. `x-forwarded-for` is right only behind a proxy that
 *   overwrites that header (nginx with `$remote_addr`, Caddy, Traefik).
 * - unset: refused in production (`NODE_ENV=production`), so a deployment
 *   cannot forget it; elsewhere (development, tests) the library's default,
 *   `X-Forwarded-For` as it arrives. The browser suite runs the production
 *   build and sets `x-forwarded-for` explicitly, to give each test its own
 *   address.
 */

export const CLIENT_IP_HEADER_VARIABLE = "GCOP_CLIENT_IP_HEADER";

/** An HTTP header name: letters, digits and hyphens (no spaces, no colon). */
const HEADER_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The configured header name in lower case; null when the variable is unset
 * or blank. Anything else that is not a header name stops the server at
 * startup.
 *
 * Example: `parseClientIpHeader("CF-Connecting-IP")` → `"cf-connecting-ip"`.
 */
export function parseClientIpHeader(value: string | undefined): string | null {
	const trimmed = value?.trim() ?? "";
	if (trimmed === "") return null;
	const name = trimmed.toLowerCase();
	if (HEADER_NAME.test(name)) return name;
	throw new Error(
		`${CLIENT_IP_HEADER_VARIABLE} must be an HTTP header name such as "cf-connecting-ip" (letters, digits and hyphens), got ${JSON.stringify(value)}.`,
	);
}

/**
 * The header named by `GCOP_CLIENT_IP_HEADER` in the given environment. In
 * production (`NODE_ENV=production`) it is required: without it every limit
 * by address could be bypassed or shared by everybody.
 *
 * Example: `clientIpHeaderFromEnvironment(process.env)`.
 */
export function clientIpHeaderFromEnvironment(
	environment: Record<string, string | undefined>,
): string | null {
	const header = parseClientIpHeader(environment[CLIENT_IP_HEADER_VARIABLE]);
	if (header !== null || environment.NODE_ENV !== "production") return header;
	throw new Error(
		`${CLIENT_IP_HEADER_VARIABLE} is required in production: the header the proxy always sets with the visitor's address, e.g. "cf-connecting-ip" behind Cloudflare, or "x-forwarded-for" only behind a proxy that overwrites it. Got nothing.`,
	);
}

type IpAddressOptions = NonNullable<
	NonNullable<BetterAuthOptions["advanced"]>["ipAddress"]
>;

/**
 * The auth library's `advanced.ipAddress`: only the configured header, or the
 * library's default when there is none.
 *
 * Example: `betterAuth({ advanced: { ipAddress: ipAddressOptions("cf-connecting-ip") } })`.
 */
export function ipAddressOptions(header: string | null): IpAddressOptions | undefined {
	return header === null ? undefined : { ipAddressHeaders: [header] };
}

/**
 * The client's address under the same rule as the login limit (the library's
 * own resolver: one valid address in the header, IPv6 grouped by /64); null
 * when the request does not carry one. Outside production the library answers
 * 127.0.0.1 for a request without the header.
 *
 * Example: `clientAddressOf(request.headers, "cf-connecting-ip")`.
 */
export function clientAddressOf(
	headers: Headers,
	header: string | null,
): string | null {
	return getIP(headers, { advanced: { ipAddress: ipAddressOptions(header) } });
}
