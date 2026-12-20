import type { Repositories } from "../core/ports/index.ts";
import { findPublicLogo } from "../core/use-cases/clinic-logo.ts";

/** Nothing but the image may come out of this address, and it runs nothing. */
const LOCKED_DOWN = {
	"X-Content-Type-Options": "nosniff",
	"Content-Security-Policy": "default-src 'none'; sandbox",
	// Only the app's own pages show it.
	"Cross-Origin-Resource-Policy": "same-origin",
};

const A_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** One answer for a malformed, an old and an unknown token. */
function logoNotFound(): Response {
	return new Response(null, {
		status: 404,
		headers: { ...LOCKED_DOWN, "Cache-Control": "no-store" },
	});
}

/**
 * A clinic logo as an HTTP answer, by its token (`/api/logos/<token>`). No
 * session is asked: the logo is the clinic's public branding, never patient
 * data. The current token is not a secret: the login of a clinic shows it to
 * anyone who knows the slug (`getLoginBranding`). What the 256-bit random
 * token, replaced on every upload and removal, protects is the images a
 * clinic replaced or removed: their addresses cannot be guessed and stop
 * answering at once. The content type is the one detected at upload. A token
 * names one image for good, so the browser keeps it for a year; `private`
 * keeps it out of shared caches and CDNs, where a removed logo would linger.
 *
 * Example: `publicLogoResponse(repositories(), "9f86…")`.
 */
export async function publicLogoResponse(
	repos: Pick<Repositories, "clinicLogos">,
	rawToken: unknown,
): Promise<Response> {
	const logo = await findPublicLogo(repos, rawToken);
	if (!logo) return logoNotFound();
	return new Response(logo.bytes as Uint8Array<ArrayBuffer>, {
		headers: {
			...LOCKED_DOWN,
			"Content-Type": logo.contentType,
			"Content-Length": String(logo.bytes.length),
			"Content-Disposition": "inline",
			"Cache-Control": `private, max-age=${A_YEAR_SECONDS}, immutable`,
		},
	});
}
