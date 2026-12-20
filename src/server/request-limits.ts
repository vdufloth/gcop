import { MAX_LOGO_BYTES } from "../core/domain/logo.ts";

/**
 * The largest request body the app reads: the biggest thing it accepts is the
 * clinic's logo (`MAX_LOGO_BYTES`), sent as a form, so that plus room for the
 * form's own framing. Everything else is small JSON.
 */
export const MAX_REQUEST_BYTES = MAX_LOGO_BYTES + 64 * 1024;

/**
 * The size a request declares for its body, or null when it declares none
 * (no body, or a chunked one) or something that is not a size.
 *
 * Example: `declaredBodyBytes(new Headers({ "content-length": "120" }))` → `120`.
 */
export function declaredBodyBytes(headers: Headers): number | null {
	const declared = headers.get("content-length");
	if (declared === null || !/^\d+$/.test(declared.trim())) return null;
	return Number(declared.trim());
}

/**
 * The answer to a request whose declared body is larger than the app reads
 * (413, before a single byte of the body is read), or null when the request
 * may go on. A body sent without `Content-Length` cannot be judged here: the
 * proxy in front of the app must cap it (see README).
 *
 * Example: `refusalForBodySize(request)` → `null` for a login, a 413 for a
 * 5 MB upload.
 */
export function refusalForBodySize(
	request: Pick<Request, "headers">,
	maxBytes: number = MAX_REQUEST_BYTES,
): Response | null {
	const declared = declaredBodyBytes(request.headers);
	if (declared === null || declared <= maxBytes) return null;
	return new Response("Requisição grande demais.", {
		status: 413,
		headers: { "Content-Type": "text/plain; charset=utf-8", Connection: "close" },
	});
}
