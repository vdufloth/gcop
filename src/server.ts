/*
 * The server entry: every request (pages, server functions, API routes) comes
 * through here. It is the framework's default entry plus two things, both of
 * which have to happen before anything reads the request body:
 *
 * - a request that declares a body larger than the app ever reads is refused
 *   (413) without reading it, and one that declares no size (sent in chunks)
 *   is refused the same way as soon as what arrived passes that limit
 *   (`server/request-limits.ts`);
 * - a browser that leaves in the middle of a request is not logged as a server
 *   error (`server/client-abort.ts`). The body is received here; if the client
 *   goes away first, or later while the answer is being made (the framework
 *   then fails the request with the reason of its abort signal, outside any
 *   request middleware), the request is answered quietly.
 *
 * Every answer of the app then gets the privacy headers (`no-store` on pages,
 * server functions and `/api`; `Clear-Site-Data` on sign-out), from
 * `server/privacy-headers.ts`, and the security headers, from
 * `server/security-headers.ts`. Each request gets a CSP nonce, handed to the
 * framework as request context (`context.nonce`); `src/router.tsx` reads it
 * back into `ssr.nonce`, so every script of the page carries it.
 *
 * There is no `src/start.ts`: without it the framework adds its same-origin
 * (CSRF) check to server functions by itself.
 */
import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import { createServerEntry } from "@tanstack/react-start/server-entry";
import {
	clientGoneResponse,
	quietOnClientAbort,
	wholeRequest,
} from "./server/client-abort.ts";
import { withPrivacyHeaders } from "./server/privacy-headers.ts";
import { configuredClientIpHeader } from "./server/public-request-limit.ts";
import { refusalForBodySize } from "./server/request-limits.ts";
import {
	isHttpsUrl,
	newCspNonce,
	withSecurityHeaders,
} from "./server/security-headers.ts";

// A GCOP_CLIENT_IP_HEADER that is not a header name (or missing in production)
// fails here, when the entry loads (on the first request): every request then
// answers 500. The container refuses it before starting the server
// (scripts/check-config.ts).
configuredClientIpHeader();

const respond = createStartHandler(defaultStreamHandler);
type RequestOptions = Parameters<typeof respond>[1];

const STRICT_TRANSPORT = isHttpsUrl(process.env.BETTER_AUTH_URL);
/** Vite's dev client writes inline scripts without the nonce: CSP only in builds. */
const WITH_CSP = import.meta.env.PROD;

/** Refuses what is too large, waits for the body, then lets the app answer. */
async function answer(
	request: Request,
	options: RequestOptions,
	nonce: string | null,
): Promise<Response> {
	const refusal = refusalForBodySize(request);
	if (refusal) return refusal;
	const whole = await wholeRequest(request);
	if (whole === null) return clientGoneResponse();
	if (whole instanceof Response) return whole;
	const context = { ...options?.context, ...(nonce === null ? {} : { nonce }) };
	const response = await respond(whole, { ...options, context });
	return withPrivacyHeaders(whole, response);
}

/** Every answer of the entry, refusals included, leaves with the security headers. */
async function securedAnswer(
	request: Request,
	options: RequestOptions,
): Promise<Response> {
	const nonce = WITH_CSP ? newCspNonce() : null;
	const response = await answer(request, options, nonce);
	return withSecurityHeaders(response, { nonce, strictTransport: STRICT_TRANSPORT });
}

export default createServerEntry({
	fetch: (request, options) =>
		quietOnClientAbort(request, () => securedAnswer(request, options)),
});
