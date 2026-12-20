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
 * may go on. A body sent without `Content-Length` cannot be judged here: it is
 * counted while it arrives (`bodyWithin`).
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
	return tooLargeResponse();
}

/** The 413 of a body larger than the app reads; the connection is not reused. */
export function tooLargeResponse(): Response {
	return new Response("Requisição grande demais.", {
		status: 413,
		headers: { "Content-Type": "text/plain; charset=utf-8", Connection: "close" },
	});
}

function joined(chunks: readonly Uint8Array[], size: number): Uint8Array<ArrayBuffer> {
	const whole = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		whole.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return whole;
}

/**
 * Receives a body piece by piece and gives up as soon as it passes `maxBytes`
 * (null), cancelling the rest: a body sent in chunks declares no size, so
 * counting what arrives is the only way not to hold an unlimited one in memory.
 *
 * Example: `await bodyWithin(request.body, MAX_REQUEST_BYTES)` → the bytes, or
 * `null` for a 64 MB stream.
 */
export async function bodyWithin(
	body: ReadableStream<Uint8Array>,
	maxBytes: number = MAX_REQUEST_BYTES,
): Promise<Uint8Array<ArrayBuffer> | null> {
	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return joined(chunks, size);
		size += value.byteLength;
		if (size > maxBytes) {
			await reader.cancel().catch(() => undefined);
			return null;
		}
		chunks.push(value);
	}
}
