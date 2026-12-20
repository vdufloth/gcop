/*
 * A browser that leaves in the middle of a request (a navigation, a closed
 * tab, a cancelled upload) makes Node fail the read of the request body with
 * `Error: aborted` (`ECONNRESET`). Nobody is there to answer and nothing went
 * wrong on this side, so it must not be logged as a server error. Only that
 * exact failure (or the framework giving up with the reason of the request's
 * abort) is treated this way: every other error still surfaces. Used by the
 * server entry, `src/server.ts`.
 */

import { bodyWithin, MAX_REQUEST_BYTES, tooLargeResponse } from "./request-limits.ts";

/** Nginx's "client closed request"; no client ever sees it. */
const CLIENT_CLOSED_REQUEST = 499;

/**
 * Whether an error only says the client went away mid-request.
 *
 * Example: `isClientAbort(Object.assign(new Error("aborted"), { code: "ECONNRESET" }))` → `true`.
 */
export function isClientAbort(error: unknown): boolean {
	if (!(error instanceof Error)) return false;
	const code = (error as { code?: unknown }).code;
	return error.message === "aborted" && code === "ECONNRESET";
}

/** The answer to a request whose client is gone: empty, and never delivered. */
export function clientGoneResponse(): Response {
	return new Response(null, { status: CLIENT_CLOSED_REQUEST });
}

/**
 * Whether a failure of this request only says its client is gone: the read of
 * the body failed that way, or the framework gave up with the reason of the
 * request's own abort signal.
 *
 * Example: `clientLeft(request, error)` → `true` after the tab was closed.
 */
export function clientLeft(request: Request, error: unknown): boolean {
	if (isClientAbort(error)) return true;
	return request.signal.aborted && error === request.signal.reason;
}

/**
 * Answers a request; a client that left mid-request is answered quietly
 * instead of raising an error for the framework to log.
 *
 * Example: `quietOnClientAbort(request, () => respond(request))`.
 */
export async function quietOnClientAbort(
	request: Request,
	respond: () => Response | Promise<Response>,
): Promise<Response> {
	try {
		return await respond();
	} catch (error) {
		if (clientLeft(request, error)) return clientGoneResponse();
		throw error;
	}
}

/** Methods that carry no body: a `Request` cannot even be built with one. */
const BODILESS_METHODS = new Set(["GET", "HEAD"]);

/**
 * The same request with its body already received, so that nothing further
 * down fails (and logs) a read cut short: the framework logs such a failure of
 * a server function by itself, and so does the auth library. Null when the
 * client left before the body arrived; the 413 answer when the body, counted
 * as it arrives, passes `maxBytes` (a chunked body declares no size, so the
 * check on `Content-Length` cannot stop it). The copy still follows the
 * client's abort signal. A GET or HEAD is handed back untouched: whatever body
 * came with it is never read.
 *
 * Example: `const whole = await wholeRequest(request); if (!whole) return clientGoneResponse();`.
 */
export async function wholeRequest(
	request: Request,
	maxBytes: number = MAX_REQUEST_BYTES,
): Promise<Request | Response | null> {
	if (request.body === null || BODILESS_METHODS.has(request.method)) return request;
	try {
		const body = await bodyWithin(request.body, maxBytes);
		if (body === null) return tooLargeResponse();
		const { method, headers, signal } = request;
		return new Request(request.url, { method, headers, body, signal });
	} catch (error) {
		if (clientLeft(request, error)) return null;
		throw error;
	}
}
