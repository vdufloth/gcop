/*
 * A limit of requests per client address on the endpoints that answer
 * without a session, so nobody can sweep clinic slugs or logo tokens:
 * `getLoginBranding` (says whether a slug exists) and `/api/logos/<token>`.
 * Each endpoint has its own count. In memory: one process serves the app; a
 * restart forgets the counts.
 *
 * 60 requests a minute per address and endpoint. Real use asks the login's
 * branding once per opening of the login page and each logo once per browser
 * (it is cached for a year), and a clinic's staff behind one router share an
 * address; a sweep needs thousands. The browser suite gives each test its own
 * address and stays far below it.
 *
 * The address follows the login limit's rule (`infra/auth/client-address.ts`).
 * A request without one is let through without counting, and the first one is
 * logged: lumping every such request into one shared count would let one
 * client lock everybody out (the auth library's known problem). In
 * production the proxy always sets the header (`GCOP_CLIENT_IP_HEADER`), so
 * this only happens to a request that did not come through it.
 */
import {
	countRequest,
	isWindowOver,
	type RequestRule,
	type RequestVerdict,
	type RequestWindow,
} from "../core/domain/request-limit.ts";
import {
	clientAddressOf,
	clientIpHeaderFromEnvironment,
} from "../infra/auth/client-address.ts";

export const PUBLIC_REQUEST_LIMIT: RequestRule = { window: 60, max: 60 };

export type PublicEndpoint = "login-branding" | "logo";

export interface RequestLimiter {
	/** Counts one request from `address` (null: unknown, never counted). */
	take(address: string | null): RequestVerdict;
}

export interface RequestLimiterOptions {
	now?: () => number;
	/** Called for each request without an address. */
	onUnknownAddress?: () => void;
}

/** Drops the windows that are over (at most once a window, not per request). */
function createSweeper(rule: RequestRule, windows: Map<string, RequestWindow>) {
	let lastSweep = 0;
	return (at: number): void => {
		if (at - lastSweep < rule.window * 1000) return;
		lastSweep = at;
		for (const [address, window] of windows) {
			if (isWindowOver(window, at, rule)) windows.delete(address);
		}
	};
}

/**
 * A limiter that keeps one window per address in memory.
 *
 * Example: `createRequestLimiter({ window: 60, max: 60 }).take("203.0.113.7")`.
 */
export function createRequestLimiter(
	rule: RequestRule,
	options: RequestLimiterOptions = {},
): RequestLimiter {
	const now = options.now ?? Date.now;
	const windows = new Map<string, RequestWindow>();
	const sweep = createSweeper(rule, windows);
	return {
		take(address) {
			if (address === null) {
				options.onUnknownAddress?.();
				return { allowed: true };
			}
			const at = now();
			sweep(at);
			const counted = countRequest(windows.get(address), at, rule);
			windows.set(address, counted.window);
			return counted.verdict;
		},
	};
}

let unknownAddressLogged = false;

function logUnknownAddressOnce(): void {
	if (unknownAddressLogged) return;
	unknownAddressLogged = true;
	console.warn(
		JSON.stringify({
			level: "warn",
			event: "public-request-limit-without-address",
			message:
				"A public endpoint was asked without a client address; it is not counted. Set GCOP_CLIENT_IP_HEADER to the header the proxy sets.",
		}),
	);
}

const limiters: Record<PublicEndpoint, RequestLimiter> = {
	"login-branding": createRequestLimiter(PUBLIC_REQUEST_LIMIT, {
		onUnknownAddress: logUnknownAddressOnce,
	}),
	logo: createRequestLimiter(PUBLIC_REQUEST_LIMIT, {
		onUnknownAddress: logUnknownAddressOnce,
	}),
};

let clientIpHeader: string | null | undefined;

/**
 * `GCOP_CLIENT_IP_HEADER`, checked once. The server entry calls it when it
 * loads; the container already refused a bad value before starting
 * (`scripts/check-config.ts`).
 *
 * Example: `configuredClientIpHeader()` → `"cf-connecting-ip"` or null.
 */
export function configuredClientIpHeader(): string | null {
	if (clientIpHeader === undefined) {
		clientIpHeader = clientIpHeaderFromEnvironment(process.env);
	}
	return clientIpHeader;
}

/**
 * Counts one request to a public endpoint from the address in `headers`.
 *
 * Example: `takePublicRequest("logo", request.headers)`.
 */
export function takePublicRequest(
	endpoint: PublicEndpoint,
	headers: Headers,
): RequestVerdict {
	const address = clientAddressOf(headers, configuredClientIpHeader());
	return limiters[endpoint].take(address);
}

/**
 * The answer to a request over the limit: 429 with `Retry-After`, no body.
 *
 * Example: `tooManyRequests(42)`.
 */
export function tooManyRequests(retryAfterSeconds: number): Response {
	return new Response(null, {
		status: 429,
		headers: {
			"Retry-After": String(retryAfterSeconds),
			"Cache-Control": "no-store",
		},
	});
}

/**
 * The 429 for a request to a public HTTP route that is over the limit; null
 * when it may go on.
 *
 * Example: `publicRequestRefusal("logo", request) ?? publicLogoResponse(...)`.
 */
export function publicRequestRefusal(
	endpoint: PublicEndpoint,
	request: Request,
): Response | null {
	const verdict = takePublicRequest(endpoint, request.headers);
	return verdict.allowed ? null : tooManyRequests(verdict.retryAfterSeconds);
}
